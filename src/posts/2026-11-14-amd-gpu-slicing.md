---
topic: ai-infra
title: "Slicing an AMD GPU: space or time, from the sandbox, on a stock driver"
description: "On AMD, the controls that divide a GPU between tenants are ioctls gVisor already sees. Memory quotas, compute-unit partitions and weighted time slicing all run in the Sentry, with no driver patch."
author: Dan Mihai Dumitriu
date: 2026-11-14
tags: [gVisor, GPU, AMD, ROCm, Kubernetes, multi-tenancy]
draft: true
---

The [previous post](/blog/nvidia-gpu-slicing/) divided an NVIDIA GPU between untrusting tenants. Memory was easy, because every allocation is an ioctl that gVisor's Sentry can count. Compute was hard: work is submitted by ringing a doorbell, with no syscall at all, so we had to modify NVIDIA's open kernel modules to let a host scheduler control the GPU's own firmware scheduler.

AMD needs none of that. The same doorbell problem exists, but the controls that divide an AMD GPU are ioctls on `/dev/kfd` that gVisor's `amdproxy` already sees. So on AMD, everything runs in the Sentry, on the stock `amdgpu` driver:

- **Memory** is capped per sandbox, as on NVIDIA.
- **Space:** each sandbox's queues can be pinned to a disjoint set of compute units (CUs), so tenants run side by side without touching each other.
- **Time:** the Sentry suspends and resumes its sandbox's queues on a weighted duty cycle, so tenants take turns on the whole GPU.

On RDNA3 you pick space or time per GPU, not both. Time slicing also runs on unmodified upstream HAMi in Kubernetes. Everything here was measured on a Navi 32 (RDNA3) card, and the code is in [`pkg/sentry/devices/amdproxy`](https://github.com/pvnis/gvisor/tree/gpuslicing/pkg/sentry/devices/amdproxy) on the `gpuslicing` branch of our gVisor fork.

<div class="stats">
  <div class="stat"><b>−0.61 %</b><span>change in a tenant's rate when a neighbour starts on the other half of the CUs</span></div>
  <div class="stat"><b>3.05 : 1</b><span>time-sliced split for a 3 : 1 weighting, enforced by the Sentry</span></div>
  <div class="stat"><b>9.6 %</b><span>of the GPU taken by a hostile tenant entitled to 10 %, through the full Kubernetes stack</span></div>
  <div class="stat"><b>0</b><span>driver patches: everything runs on the stock amdgpu driver</span></div>
</div>

## Why AMD is different

AMD submits compute work the same way NVIDIA does: commands go into a ring buffer the application has mapped, and it rings a doorbell through a mapped register. Neither vendor's submission path can be metered at the syscall boundary.

The difference is what the Sentry can reach *around* submission. On NVIDIA, the controls that actually divide the GPU are privileged calls to the GSP firmware that only the kernel driver can make. On AMD, the equivalents sit in the ioctl path `amdproxy` already interprets and allowlists:

- the **CU mask**, an argument to the queue-creation ioctl, and
- **queue suspend and resume**, through the KFD debug interface.

That is the whole story of this post. Both controls are already inside the boundary the Sentry enforces, so the Sentry can use them without reaching past its own privilege.

<figure class="diagram">
<svg viewBox="0 0 720 360" role="img" aria-labelledby="amd-title">
  <title id="amd-title">A ROCm application in a gVisor sandbox makes ioctls on /dev/kfd. The Sentry's amdproxy charges memory allocations against a quota, narrows the CU mask on every queue it creates, and suspends and resumes the sandbox's queues on the windows a host process, runsc gpu-scheduler, assigns. Everything reaches the GPU through the stock amdgpu driver. Doorbell writes go straight to the GPU.</title>
  <defs><marker id="ah-amd" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-arrow"/></marker></defs>
  <rect class="dg-zone" x="50" y="20" width="420" height="236" rx="8"/>
  <text class="dg-z" x="66" y="40">gvisor sandbox · one tenant</text>
  <rect class="dg-box" x="66" y="52" width="388" height="46" rx="6"/>
  <text class="dg-t" x="260" y="72" text-anchor="middle">ROCm application</text>
  <text class="dg-s" x="260" y="90" text-anchor="middle">unmodified · nothing preloaded</text>
  <line class="dg-line" x1="260" y1="98" x2="260" y2="140" marker-end="url(#ah-amd)"/>
  <text class="dg-s" x="270" y="124">ioctls on /dev/kfd</text>
  <rect class="dg-box key" x="66" y="142" width="388" height="100" rx="6"/>
  <text class="dg-t" x="260" y="164" text-anchor="middle">Sentry · amdproxy</text>
  <text class="dg-s" x="260" y="184" text-anchor="middle">memory: charge ALLOC_MEMORY_OF_GPU against the quota</text>
  <text class="dg-s" x="260" y="202" text-anchor="middle">space: narrow the CU mask on CREATE_QUEUE</text>
  <text class="dg-s" x="260" y="220" text-anchor="middle">time: DBG_TRAP suspend / resume its own queues</text>
  <polyline class="dg-line" points="66,75 36,75 36,318" style="stroke-dasharray:5 4" marker-end="url(#ah-amd)"/>
  <text class="dg-s" transform="translate(26,200) rotate(-90)" text-anchor="middle">doorbell write · never a syscall</text>
  <rect class="dg-box" x="500" y="142" width="200" height="66" rx="6"/>
  <text class="dg-t" x="600" y="164" text-anchor="middle">runsc gpu-scheduler</text>
  <text class="dg-s" x="600" y="182" text-anchor="middle">host · weights → windows</text>
  <text class="dg-s" x="600" y="198" text-anchor="middle">time slicing only</text>
  <line class="dg-line" x1="500" y1="190" x2="458" y2="190" marker-end="url(#ah-amd)"/>
  <line class="dg-line" x1="260" y1="242" x2="260" y2="268" marker-end="url(#ah-amd)"/>
  <rect class="dg-box" x="66" y="270" width="634" height="38" rx="6"/>
  <text class="dg-t" x="383" y="294" text-anchor="middle">stock amdgpu / KFD driver · no patches</text>
  <line class="dg-line" x1="383" y1="308" x2="383" y2="318" marker-end="url(#ah-amd)"/>
  <rect class="dg-box" x="20" y="320" width="680" height="34" rx="6"/>
  <text class="dg-t" x="360" y="342" text-anchor="middle">GPU · compute units · CWSR preemption · VRAM</text>
</svg>
<figcaption>All three controls live in the Sentry, on ioctls it already proxies. The host scheduler only hands out time windows; it never touches the driver.</figcaption>
</figure>

## Memory

Memory works as it does on NVIDIA. `amdproxy` charges each `ALLOC_MEMORY_OF_GPU` against the sandbox's quota (`--amdproxy-gpu-memory-limit`) and refuses, before the ioctl reaches the driver, any allocation that would cross it.

The Sentry also synthesizes the KFD topology the sandbox reads and reports the quota as the GPU's VRAM size. So `torch.cuda.mem_get_info()` in a sandbox with 2 GiB reads 2 GiB total, not the card's 12, and frameworks size themselves to their slice. A side benefit showed up with vLLM: its `--gpu-memory-utilization` is a fraction of the *whole* device, measured at startup, so two native vLLM servers started together on one GPU can both claim the same memory. Under the Sentry, each one sees only its own quota.

## Space: compute-unit masks

AMD lets each queue be created with a **CU mask**: a bitmap of which compute units may run its work. It's an argument to the queue-creation ioctl, so `amdproxy` just narrows it. `--amdproxy-cu-mask` sets the sandbox's ceiling. A queue asking for every CU is clamped to the mask, and a queue asking for a CU outside it gets `EINVAL`. From then on, the GPU's command processor enforces the mask with no further help from the Sentry.

This is a hard partition, and tenants on disjoint masks run **at the same time**, each on its own compute units. On the Navi 32, a tenant on half the CUs changed speed by **−0.61 %** when a neighbour started on the other half, and by **+0.39 %** when the neighbour left. That is the cleanest isolation result we have on either vendor. NVIDIA's partitioning controls only cap how much of the GPU a tenant uses during its turn; tenants still take turns.

It has limits:

- **Granularity is two CUs.** RDNA pairs its compute units, and the driver refuses a mask that enables half a pair. Such a mask makes every queue creation fail, and ROCm's runtime didn't handle that failure gracefully, so the container just hung. `amdproxy` now rejects a bad mask at startup and suggests the nearest valid one.
- **It's fair up to three tenants.** Equal disjoint shares divide exactly (Jain fairness index 1.0000) up to three tenants. Beyond that the GPU degrades unevenly, and native processes using `HSA_CU_MASK` degrade identically, so that's the hardware, not gVisor.
- **It divides compute, not memory bandwidth.** LLM decode is bound by memory bandwidth, so three vLLM tenants on disjoint CUs still slow each other down by competing for VRAM bandwidth.
- **It isn't work-conserving.** A tenant's CUs sit idle when the tenant does; no one else can use them.
- **Placing masks needs a cluster scheduler.** Handing out *disjoint* masks requires knowing what every other tenant on the node holds, so the spatial path needs our HAMi fork in Kubernetes.

## Time: suspending the sandbox's own queues

The time-slicing lever is the KFD debug interface: `KFD_IOC_DBG_TRAP` with `SUSPEND_QUEUES` and `RESUME_QUEUES`. A debugger normally has to `ptrace`-attach to its target first, but the kernel skips that check when the target is the caller itself. Under gVisor, the Sentry is the process that owns the sandbox's KFD context, so it opens a debug session on itself, with no ptrace and no separate debugger. It then suspends and resumes the sandbox's queues on a weighted duty cycle.

The hardware makes this clean. When a queue is suspended, AMD's compute wave save/restore (CWSR) checkpoints the waves in flight and restores them on resume, so the GPU stops mid-kernel and picks up where it left off. A `vecadd` kernel sliced to 25 % still produces correct results.

A Sentry sees only its own sandbox, so it can't decide on its own how to share the GPU with others. That's the job of the same host process the NVIDIA side uses, `runsc gpu-scheduler`, which turns each sandbox's weight into time windows and gives an idle tenant's time to busy ones. Measured on the Navi 32 under gVisor:

<div class="table-wrap">

| Configuration | Result |
|---|---|
| two tenants, equal weights | Jain index 1.0000 |
| weights 300 : 100 | **3.05 : 1** |
| weights 500 : 100 | 5.13 : 1 |
| neighbour leaves | survivor reclaims the whole GPU |
| `vecadd`, sliced to 25 % | correct results |
| two vLLM tenants, weights 300 : 100 | 2.38 : 1, aggregate 102 % of one tenant alone |

</div>

vLLM divides less precisely than a synthetic burner. A 0.5B-parameter model doesn't keep the GPU busy every moment, and a tenant that isn't asking for more than its share can't be held to it.

### What time slicing costs

Keeping the debug session open costs **occupancy**: fewer waves can be resident on the GPU at once. How much that matters depends on the workload, so we measured both extremes within a single run, switching the session on partway through:

<div class="table-wrap">

| Workload | Session off | Session on | Cost |
|---|---:|---:|---:|
| compute-bound, register-heavy (`gpuburn`) | ~12,000 iters/s | ~6,900 iters/s | **−43 %** |
| memory-bandwidth-bound (`memburn`) | 337.3 GB/s | 337.3 GB/s | **−0.003 %** |

</div>

Kernels that need many resident waves to hide latency pay; bandwidth-bound kernels don't notice. LLM decode is bandwidth-bound, so the cost lands mostly where it matters least. For two tenants that both saturate memory bandwidth, slicing even beats free-for-all sharing: two sliced `memburn` tenants got 329 GB/s together, split evenly, against 245 to 307 GB/s and large swings for two unsliced ones.

The other cost is the same one we saw on NVIDIA's A6000. When neither tenant can saturate the GPU alone, unsliced tenants fill each other's gaps and together beat one tenant alone. Slicing makes them take turns and gives that bonus up. Two small vLLM servers lost about 27 % of their combined throughput compared with sharing the GPU unenforced. That buys a split you can set and enforce, which unenforced sharing can't give you.

## Space or time, not both

On RDNA3, a queue can have a CU mask or be time-sliced, but not both. The `amdgpu` driver refuses the debug session's CWSR workaround on any queue that carries a user CU mask (`kfd_dbg_set_queue_workaround()` returns `-EBUSY` for GC versions 11.0.0 to 11.0.3, which is every RDNA3 part), and time slicing runs through exactly that session. So `runsc` refuses a sandbox configured with both, at startup. Memory quotas work with either.

<div class="table-wrap">

| | Space (CU mask) | Time (suspend/resume) |
|---|---|---|
| tenants run | at the same time, on separate CUs | in turns, on the whole GPU |
| divides memory bandwidth | no | yes |
| idle tenant's share | wasted | given to others |
| cost | none measured | occupancy; overlap bonus lost |
| Kubernetes | needs our HAMi fork | stock upstream HAMi |

</div>

Pick space for steady, compute-heavy tenants that need predictable speed. Pick time for bandwidth-bound or bursty tenants, like most LLM serving, and whenever you want weights rather than fixed partitions.

## A hostile tenant

We attacked the time slicer from inside a sandbox, with an attacker built to grab the GPU. Because the lever is the queue lifecycle rather than the submission path, how the attacker submits work doesn't matter:

<div class="table-wrap">

| Attack | Result |
|---|---|
| open its own debug session (`DBG_TRAP` enable) | refused: `amdproxy` doesn't forward `DBG_TRAP` |
| resume its queues by guessing their ids | refused |
| create a second KFD context | refused |
| `UPDATE_QUEUE` with `queue_percentage = 100` | allowed, but doesn't lift the suspension |
| disable its runtime to tear down the session | allowed, but stops its own GPU work |

</div>

With two honest tenants at weight 300 and the attacker at 100, the split came out exactly **3.00 : 1**, and the attacker got 14.3 % of the GPU against 14.3 % entitled. An honest tenant in the attacker's place got within 0.6 % of the same throughput. Attacking bought nothing.

## In Kubernetes, on stock HAMi

Time slicing needs no coordination between tenants: weight 6 beside weight 2 is a 3 : 1 split, without anyone allocating anything. So it doesn't need a modified scheduler. Unmodified upstream HAMi (v2.9.0) places the pods, and our admission webhook turns each pod's request into Sentry flags: the requested GPU memory becomes the memory quota, and the requested number of GPU slices becomes the weight. Both can only narrow: a pod can lower its own quota or weight by annotation but never raise them.

We ran three honest tenants and one attacker this way, with weights 6 / 6 / 6 / 2 and no CU masks. The attacker requested two slices, then annotated itself the whole card and weight 100:

- **It got what it requested:** 1 GiB of memory and weight 2. The webhook overwrote both annotations.
- **The split was 3.15 : 1** for a 3 : 1 request, and the attacker took **9.6 %** of the GPU against 10 % entitled.
- **The memory quota held:** an allocation probe in a pod with 4 GiB stopped at exactly 4096 MiB.

## Limitations

- **Tested on RDNA3 only.** Everything here ran on a Navi 32. The space-or-time exclusion is a gfx11 driver rule, so CDNA (MI-series) and RDNA4 should allow both, but we refuse the combination everywhere until we can test it.
- **A lone tenant still pays the occupancy cost.** The debug session stays open even when there's no one to share with. Opening it only under contention is the obvious next step.
- **Precision depends on load.** A tenant that doesn't want more than its share can't be held to it, so lightly loaded servers divide less precisely than saturating ones (2.38 : 1 for vLLM against 3.05 : 1 for a burner).
- **Untested:** LLM prefill, which is compute-bound and may pay more of the occupancy cost, and more than two time-sliced tenants on real models.

## The takeaway

NVIDIA and AMD put the same obstacle in the same place: submission never enters the kernel. What differs is everything around it. On NVIDIA, the controls that divide the GPU sit behind the firmware, so dividing compute meant modifying the driver to expose them to the host. On AMD, both a true spatial partition and a weighted time slicer are ioctls the sandbox's own kernel already handles, so the limits live in the Sentry, out of the workload's reach, on a stock driver.

AMD is stricter in one place: on RDNA3 you choose space or time. It's more generous where it counts: you get a real choice, and both options work without touching the driver.

The design overview, including both vendors, is in [`GPU-ISOLATION.md`](https://github.com/pvnis/gvisor/blob/gpuslicing/GPU-ISOLATION.md).
