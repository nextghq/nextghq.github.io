---
topic: ai-infra
title: "Slicing an NVIDIA GPU between tenants who don't trust each other"
description: "How we divide one NVIDIA GPU's memory and compute between gVisor sandboxes: quotas in the Sentry, host control of the GPU's own scheduler through the open kernel driver, and a credit scheduler that a tenant can't game by forking."
author: Dan Mihai Dumitriu
date: 2026-10-14
tags: [gVisor, GPU, NVIDIA, Kubernetes, multi-tenancy]
---

Sharing a GPU between teams only works if each team gets the slice it was promised and none of them can take more by misbehaving. Most tools handle the first half and not the second: they need datacenter hardware with fixed partitions, give up isolation, or put the limiter inside the container it is meant to limit.

We split NVIDIA GPUs between mutually untrusting containers like this:

- **Memory** is capped in [gVisor](https://gvisor.dev)'s userspace kernel, the Sentry, which sees every allocation.
- **Compute** is divided by controlling the GPU's own runlist scheduler from the host, through a control path to the GSP firmware that we exposed in NVIDIA's open kernel modules.
- **The policy** is a per-tenant credit scheduler, so a tenant can't win a bigger share by forking more processes.

It runs on consumer and datacenter parts alike: RTX 5070, RTX A6000, A100 and an 8× B300 node. The code is on the `gpuslicing` branches of our forks of [gVisor](https://github.com/pvnis/gvisor/tree/gpuslicing) and [open-gpu-kernel-modules](https://github.com/pvnis/open-gpu-kernel-modules/tree/gpuslicing).

<div class="stats">
  <div class="stat"><b>31 → 27</b><span>matmul/s for an adversary that forked 4× beside three vLLM tenants: forking buys nothing</span></div>
  <div class="stat"><b>99.9 %</b><span>of solo throughput for a lone tenant with the scheduler running</span></div>
  <div class="stat"><b>696 GB/s</b><span>NCCL all-reduce bus bandwidth across 8 B300s, inside a gVisor sandbox</span></div>
  <div class="stat"><b>0</b><span>syscalls in 13,000 CUDA kernel launches, so compute needs the GPU's own scheduler</span></div>
</div>

## The rule: nothing inside the container

On a shared GPU the workload is the adversary, and a limit it can reach is a limit it can lift. So no limit may depend on anything inside the container.

[HAMi](https://project-hami.io) shows why. Its scheduler is good: it understands requests like `nvidia.com/gpumem` and `nvidia.com/gpucores` and places pods so they fit. But it enforces them with `libvgpu.so`, a library preloaded into the container, which turns itself off if the pod sets `CUDA_DISABLE_CONTROL`. The same pod three ways, on a live cluster:

<div class="table-wrap">

| HAMi limiter | Sentry limit | Device size the pod sees | Outcome |
|---|---|---|---|
| loaded | none | 512 / 512 MiB | refused at 512 MiB |
| not loaded | none | 11347 / 11790 MiB | **allocated all 768 MiB it asked for** |
| not loaded | 512 MiB | 350 / 512 MiB | refused at 320 MiB |

</div>

Row two is one environment variable. Row three is the limit enforced where the tenant can't reach it. We kept HAMi's placement and moved enforcement out of the container.

## Architecture

Under gVisor, every syscall a container makes, including every ioctl on `/dev/nvidiactl`, `/dev/nvidia0` and `/dev/nvidia-uvm`, lands first in the Sentry, a kernel written in Go that runs in userspace. Upstream gVisor already proxies these (`nvproxy`) and checks each one against an allowlist. That controls the *shape* of each call. We added limits on *quantity*, in three pieces:

1. **`nvproxy` in the Sentry** enforces memory quotas, because every allocation passes through it.
2. **`runsc gpu-scheduler`**, one process per node on the host, holds the compute policy: each tenant's weight on each GPU.
3. **A new control path in the open kernel modules** gives privileged host processes access to the GSP firmware's scheduler controls, which otherwise only the driver itself can use.

The Sentry runs outside the container but executes on that tenant's behalf, so we trust it no more than the tenant. Anything that affects *other* tenants, like taking their work off the GPU, lives in the host scheduler and the driver.

<figure class="diagram">
<svg viewBox="0 0 720 430" role="img" aria-labelledby="nv-title">
  <title id="nv-title">A CUDA application in a gVisor sandbox makes ioctls that the Sentry's nvproxy checks and charges against a memory quota before forwarding them to the NVIDIA kernel driver. The application submits compute work by writing to mapped memory and ringing a doorbell, which goes straight to the GPU without any syscall. A host process, runsc gpu-scheduler, reads each tenant's activity and channel-group count from the driver's new control interface and writes timeslices and detach or attach commands, each committed with a runlist restart, to the GPU's firmware scheduler.</title>
  <defs><marker id="ah-nv" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-arrow"/></marker></defs>
  <rect class="dg-zone" x="50" y="20" width="310" height="212" rx="8"/>
  <text class="dg-z" x="66" y="40">gvisor sandbox · one tenant</text>
  <rect class="dg-box" x="66" y="52" width="278" height="46" rx="6"/>
  <text class="dg-t" x="205" y="72" text-anchor="middle">CUDA application</text>
  <text class="dg-s" x="205" y="90" text-anchor="middle">unmodified · nothing preloaded</text>
  <line class="dg-line" x1="205" y1="98" x2="205" y2="150" marker-end="url(#ah-nv)"/>
  <text class="dg-s" x="215" y="128">ioctls</text>
  <rect class="dg-box key" x="66" y="152" width="278" height="66" rx="6"/>
  <text class="dg-t" x="205" y="172" text-anchor="middle">Sentry · nvproxy</text>
  <text class="dg-s" x="205" y="190" text-anchor="middle">memory quota, charged before forwarding</text>
  <text class="dg-s" x="205" y="206" text-anchor="middle">device sizes reported as the quota</text>
  <polyline class="dg-line" points="66,75 40,75 40,370" style="stroke-dasharray:5 4" marker-end="url(#ah-nv)"/>
  <text class="dg-s" transform="translate(30,225) rotate(-90)" text-anchor="middle">doorbell write · never a syscall</text>
  <rect class="dg-box key" x="420" y="52" width="280" height="66" rx="6"/>
  <text class="dg-t" x="560" y="74" text-anchor="middle">runsc gpu-scheduler (host)</text>
  <text class="dg-s" x="560" y="92" text-anchor="middle">weights · one credit planner per GPU</text>
  <text class="dg-s" x="560" y="108" text-anchor="middle">pid announced by runsc at start</text>
  <line class="dg-line" x1="205" y1="218" x2="205" y2="270" marker-end="url(#ah-nv)"/>
  <text class="dg-s" x="215" y="250">forwarded if within quota</text>
  <line class="dg-line" x1="530" y1="118" x2="530" y2="270" marker-end="url(#ah-nv)"/>
  <text class="dg-s" x="522" y="178" text-anchor="end">ts · detach · attach</text>
  <text class="dg-s" x="522" y="194" text-anchor="end">+ RESTART_RUNLIST</text>
  <line class="dg-line" x1="620" y1="270" x2="620" y2="120" marker-end="url(#ah-nv)"/>
  <text class="dg-s" x="630" y="178">poll</text>
  <text class="dg-s" x="630" y="194">active, tsgs</text>
  <rect class="dg-box" x="66" y="272" width="634" height="58" rx="6"/>
  <text class="dg-t" x="383" y="294" text-anchor="middle">NVIDIA open kernel modules + GSP control path</text>
  <text class="dg-s" x="383" y="314" text-anchor="middle">/proc/driver/nvidia/gpusched · root only · not visible in any sandbox</text>
  <line class="dg-line" x1="383" y1="330" x2="383" y2="370" marker-end="url(#ah-nv)"/>
  <rect class="dg-box" x="20" y="372" width="680" height="44" rx="6"/>
  <text class="dg-t" x="360" y="398" text-anchor="middle">GPU · GSP runlist scheduler · channel groups (TSGs) · VRAM</text>
</svg>
<figcaption>Memory goes through the Sentry. Compute submission doesn't, so compute is divided below it, by the GPU's own runlist scheduler, under the control of a host process the tenant can't reach.</figcaption>
</figure>

## Memory: quotas in the Sentry

GPU memory is allocated through ioctls, so the Sentry can count it. It charges each allocation against the sandbox's quota and refuses the one that would cross it. Four details make that sound:

- **Charge before forwarding.** The charge is taken before the ioctl reaches the driver and returned if the driver refuses, so concurrent allocations can't both spend the same headroom. Four processes racing allocations behind a barrier never overshot.
- **Count aliases once.** `NV_ESC_RM_DUP_OBJECT` makes a second handle to existing memory, so charges are reference counted.
- **Charge unified memory at reservation.** Unified memory is populated by GPU page faults the Sentry never sees, so it charges the address-space reservation instead. That's a safe upper bound, but a workload that deliberately oversubscribes pays for everything it reserved.
- **No uncharged allocation classes.** Adding an allocation class to the allowlist without an accounting rule fails a test.

The Sentry also rewrites the memory sizes the driver reports, so `cuMemGetInfo()`, NVML and `nvidia-smi` inside the sandbox show the quota rather than the whole card. Frameworks size their memory pools from those calls, so unmodified PyTorch or vLLM fits itself into its slice. An over-quota allocation fails with `CUDA_ERROR_OUT_OF_MEMORY`, as it would on a full GPU.

Quotas are per device as well as in total: a pod with two GPUs at 50000 MiB each can't stack 100000 MiB on one of them and eat into memory promised to another tenant. In red-team runs, every buffer allocated next to a victim holding a secret came back zeroed, and out-of-bounds accesses faulted at the GPU's MMU.

## Compute: let the GPU divide its own time

Compute can't be metered in the Sentry. Once a CUDA channel is set up, the application submits work by writing commands into memory it has already mapped and then writing to a device register, the doorbell. No syscall happens: we counted **13,000 kernel launches and zero ioctls**.

The obvious workaround is to unmap the command buffer when a tenant's share runs out and catch the page fault on the next write (the approach of [Krypton, USENIX ATC '25](https://www.usenix.org/conference/atc25)). That holds for a simple kernel-launch loop, but cuBLAS and CUDA graph replay, which is where an inference server like vLLM spends most of its time, reuse commands written once and only ring the doorbell. The fault never comes. Two cuBLAS tenants weighted 3 : 1 ran at **706 and 706** matmul/s.

What works is controlling the GPU's own scheduler. Work runs in channel groups (TSGs), and the GSP firmware rotates between them on a **runlist**, giving each a timeslice. That rotation happens below the submission path, so a doorbell can't bypass it. The firmware has controls to set a channel group's timeslice and to take it off the runlist or put it back, but only the kernel driver can issue them. We changed NVIDIA's open kernel modules to expose those controls to privileged processes on the host, so the host scheduler can divide the GPU by driving the firmware directly. A container can't reach them.

Two things make the controls take effect. They have to be issued after the channel group is registered with the firmware, from the driver's deferred scheduling path (issued from the group's constructor, they fail with `NV_ERR_OBJECT_NOT_FOUND`). And each change has to be committed with `NVA06F_CTRL_CMD_RESTART_RUNLIST`; without it, the firmware ignores the change. With both, on an A100, detaching one of two running tenants gave the other the whole GPU (710 → 1551 matmul/s), and a 16 : 1 timeslice ratio shifted throughput 14 : 1.

## The control path to the GSP

The driver change is a few hooks in the open kernel modules that expose the firmware's scheduler controls through one root-only file:

```text
# echo poll > /proc/driver/nvidia/gpusched     # refresh activity
# cat /proc/driver/nvidia/gpusched
pid 41822 active 1 tsgs 3
dev 0000:07:00.0 pid 41822 active 1 tsgs 3
pid 41907 active 1 tsgs 12
dev 0000:07:00.0 pid 41907 active 1 tsgs 12
stats cmds_ok 1840 cmds_failed 0 restarts_ok 1840 restarts_teardown 2 restarts_failed 0 table_full 0

# echo "ts 41822 4000 0000:07:00.0"     > /proc/driver/nvidia/gpusched
# echo "detach 41907 0000:07:00.0"      > /proc/driver/nvidia/gpusched
# echo "attach 41907 0000:07:00.0"      > /proc/driver/nvidia/gpusched
```

Reading the file reports, per tenant and per GPU, whether its work advanced since the last poll (an activity signal the tenant can't fake) and how many channel groups it holds. `ts` sets a tenant's timeslice; `detach` and `attach` take its channel groups off the runlist or put them back. The driver commits each command with a runlist restart. The interface only carries out commands; all policy lives in the host scheduler.

Tenants are identified by host pid, and gVisor makes that clean: the driver attributes channel groups to the process that opened the device, which for a sandbox is always its Sentry. However many processes a tenant forks, it shows up as **one pid**.

Tenants can't reach this interface. It's root-only in the host's `/proc`, and gVisor's synthetic `/proc` doesn't expose it. We checked that from inside a sandbox, since sandboxed processes often run as root.

## The policy: credit, not timeslices

`runsc gpu-scheduler` runs once per node, with one planner per GPU. When `runsc` starts a GPU sandbox, it registers the sandbox's weight and host pid with the scheduler. The scheduler re-applies its plan every ~2 s, so channel groups a tenant creates later are covered.

### The hole: forking multiplies a timeslice

The simple policy, a timeslice proportional to weight, fails against forking. A timeslice applies per *channel group*, and a tenant can create as many as it likes by forking processes. On an A6000, a tenant granted a quarter of the GPU forked four processes and out-ran a neighbour weighted three times higher: **0.78 : 1** against a requested 1 : 3. Splitting each tenant's timeslice across its groups fixes the ratio but costs **42 %** of throughput in extra context switches.

### The fix: charge the tenant, not the channel group

The credit scheduler closes this. It uses per-tenant credit accounting, the scheme from the GVM paper ("OS-Level GPU Virtualization", Berkeley/UCLA), in [`pkg/gpusched/credit.go`](https://github.com/pvnis/gvisor/blob/gpuslicing/pkg/gpusched/credit.go):

- **Every channel group gets the same 4 ms quantum.** The quantum only sets how often the GPU switches, not who gets what.
- **Weight sets how fast a tenant earns credit**, and the time it uses is charged back each tick.
- **The charge scales with channel-group share.** A tenant holding *n* of *N* attached groups is charged for *n/N* of the device, so forking drains its credit faster rather than buying it more.
- **A tenant that runs out is detached, all its groups at once**, and reattached when its credit recovers. A dead band stops tenants that are exactly at their share from flapping on and off.

Forking no longer pays. On both GPUs, the weight-25 tenant forked four processes, multiplying its channel groups. It stayed well behind its weight-75 neighbour, and the neighbour kept nearly all of its throughput:

<div class="table-wrap">

| cuBLAS SGEMM, matmul/s | Weight 75 tenant | Weight 25 tenant | Ratio (3 : 1 requested) |
|---|---:|---:|---:|
| RTX 5070, both honest | 131.4 | 40.0 | 3.29 : 1 |
| RTX 5070, weight-25 tenant forks 4 (3 → 12 channel groups) | 125.7 | 45.7 | 2.75 : 1 |
| RTX A6000, both honest | 100.9 | 35.3 | 2.86 : 1 |
| RTX A6000, weight-25 tenant forks 4 (6 → 15 channel groups) | 93.9 | 41.4 | 2.27 : 1 |
| *For comparison: A6000, per-group timeslices, tenant forks 4* | *70.5* | *90.9* | *0.78 : 1* |

</div>

The forking tenant does end up slightly above its 25 % (27 % on the 5070, 31 % on the A6000), but that small difference isn't coming from the forking. If the attacker were being under-charged, more channel groups would buy a bigger edge, but it's the other way round: a 4-to-1 channel-group advantage over its neighbour on the 5070 gained less than a 2.5-to-1 advantage on the A6000. It tracks how much idle capacity the GPU has instead: one cuBLAS stream saturates the 5070 but not the A6000, and capacity freed while a tenant is detached can't always be absorbed by the other.

With real workloads, forking gained the attacker nothing. We ran four tenants on one RTX 5070, each in its own vCluster. Three served vLLM (Qwen2.5-0.5B) under load at weights 100 / 50 / 25, and the fourth was the adversary. With no adversary, the three split the GPU 4.25 : 2.12 : 1 against a nominal 4 : 2 : 1. When the adversary went from one process to four (3 → 12 channel groups), its throughput fell from 31 to 27 matmul/s, and the honest tenants' combined throughput stayed within noise (6466 → 6272 tokens/s).

## What enforcement costs

<div class="table-wrap">

| | RTX 5070 | RTX A6000 |
|---|---:|---:|
| one tenant, no scheduler | 171.4 | 139.4 |
| one tenant, credit scheduler | 173.3 (no measurable cost) | 139.3 (99.9 %) |
| two tenants, no enforcement | — | 167.5 (120 % of solo) |
| two tenants, credit scheduler | 171.4 (= solo) | 136.2 (98 % of solo) |

</div>

A lone tenant pays nothing. On the 5070, one cuBLAS stream saturates the card, so two enforced tenants together get exactly what one gets alone. On the A6000, one stream leaves gaps, so two *unenforced* tenants fill each other's gaps and beat a lone tenant by 20 %. Enforcing shares takes turns instead and gives up that bonus. There's no fixed overhead; the only cost is the overlap you lose when the GPU has slack.

## In Kubernetes

HAMi's scheduler, device plugin and webhook still place pods and keep the books, but its limiter is no longer preloaded. Our mutating webhook turns each pod's admitted request into Sentry settings: `nvidia.com/gpumem` becomes a memory limit (per device for multi-GPU pods) and `nvidia.com/gpucores` becomes a scheduler weight. Because tenants write their own pod specs, two properties matter:

- **Limits can only narrow.** The runtime's configured value is a ceiling that a pod annotation can lower but never raise, and the webhook overwrites any annotation above what the pod requested. A tenant that requested 1024 MiB and annotated itself 40 GiB got 1024 MiB.
- **Failures close.** The webhook runs with `failurePolicy: Fail`, and a GPU sandbox that can't reach the scheduler doesn't start. Failing open would let a pod run at the whole-device ceiling.

Each tenant runs in its own vCluster, with the runtime class forced to gVisor whatever the pod asks for. That layer is a separate post.

## Eight B300s

Multi-GPU needed per-GPU everything: the driver routes each command to the GPU that owns the channel group, the scheduler keeps a separate planner per GPU, and slots in the driver's channel-group table are freed when a channel group is torn down. The table is also a target: a tenant could fill it with idle contexts so new work goes untracked, which let a weight-25 tenant take **814 TFLOPS** against its weight-75 neighbour's 371. Now a group is recorded before the firmware enables it, a group that can't be recorded is refused, and one tenant can hold at most a quarter of the table. gVisor also gives sandboxes a read-only snapshot of the GPUs' PCI topology, so NVML and NCCL see the NVLink fabric.

From inside a gVisor sandbox:

<div class="table-wrap">

| Test | Result |
|---|---|
| 8-GPU pod | 10.86 PFLOPS, ~718 GiB/s to every peer, NCCL all-reduce 696 GB/s bus bandwidth |
| 4-GPU pod, from a tenant | all-pairs P2P, ~715 GiB/s NVLink copy, NCCL 624 GB/s |
| 75 / 25 on one GPU, cuBLAS, from a tenant | 2.80 : 1 |
| weight-25 pod alone on its GPU, beside a 75 / 25 pair | 1332 TFLOPS |
| weight-25 pod on two GPUs, one shared with a weight-75 pod | 1313 TFLOPS on its own GPU, 329 : 1022 on the shared one |

</div>

## Limitations

- **Compute shares need our patched driver.** Memory quotas work on a stock driver.
- **The scheduler is a single point of failure**, by design: if it's down, GPU pods don't start.
- **Long kernels overshoot.** A GPU can't abandon work already submitted, so a kernel longer than its turn runs to completion and the time is charged back afterwards.
- **Shares are approximate when the GPU has idle capacity.** On the A6000, a 3 : 1 weighting landed at 2.86 : 1 between honest tenants.
- **Memory gaps:** unified memory is charged at reservation, and fabric memory and EGM aren't accounted yet.
- **Power telemetry leaks:** a sandbox can read the GPU's live power draw, a weak signal of a neighbour's activity.
- **No checkpoint/restore** of CUDA sandboxes yet.
- **Each new GPU needs checking.** The runlist path is confirmed on GB205 (RTX 5070), GA102 (RTX A6000), GA100 (A100) and B300.

## The takeaway

You can't intercept work submitted to a GPU, but you don't need to: the GPU will divide its own time between tenants if trusted code asks it to. Every serious hole we found, from graph replay to forking to a full channel-group table, was invisible to well-behaved benchmarks and showed up only when someone tried to cheat, so test as if the tenant is lying to you.

Details are in [`GPU-ISOLATION.md`](https://github.com/pvnis/gvisor/blob/gpuslicing/GPU-ISOLATION.md) (design), [`DRIVER-CHANGES.md`](https://github.com/pvnis/open-gpu-kernel-modules/blob/gpuslicing/DRIVER-CHANGES.md) (driver) and [`SECURITY-FINDINGS.md`](https://github.com/pvnis/gvisor/blob/gpuslicing/SECURITY-FINDINGS.md) (red team). On AMD, both memory and compute can be divided from the Sentry on a stock driver; that's another post.
