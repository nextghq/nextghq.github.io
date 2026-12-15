---
topic: ai-infra
title: "GPU slicing, continued: memory overcommit for each tenant"
description: "Tenants that share a GPU can now commit more memory than the card has. The driver moves cold pages to host RAM, but it takes them from the tenant that is over its cap, not from its neighbours."
author: Dan Mihai Dumitriu
date: 2026-12-14
tags: [gVisor, GPU, NVIDIA, UVM, Kubernetes, multi-tenancy]
---

In [the first post](/blog/nvidia-gpu-slicing/), we divided one NVIDIA GPU between tenants that do not trust each other. Each tenant had a hard memory quota and a weighted share of compute. The rule was this: no limit can depend on code in the container.

The hard memory quota has a cost. A tenant must keep all its memory in VRAM, also the memory that it does not use frequently. Thus, the total of the tenants' memory cannot be larger than the VRAM on the card. An idle model holds its share of VRAM, and no other tenant can use it.

This post adds **memory overcommit** with the same rule. The total of the tenants' memory can now be larger than the VRAM. The driver moves cold pages to host RAM. But it moves the pages of the tenant that is over its cap, not the pages of a different tenant.

The code is on the `gpuslicing` branches of our forks of [gVisor](https://github.com/pvnis/gvisor/tree/gpuslicing) and [open-gpu-kernel-modules](https://github.com/pvnis/open-gpu-kernel-modules/tree/gpuslicing).

<div class="stats">
  <div class="stat"><b>10×</b><span>more bandwidth for a tenant next to a neighbour that overcommits: 131 GB/s, not 13.5 GB/s</span></div>
  <div class="stat"><b>20 GiB</b><span>of managed memory on a 12 GB card, at full bandwidth, when the hot data fits in VRAM</span></div>
  <div class="stat"><b>1 cap</b><span>for each sandbox, also when the tenant starts more processes to get more caps</span></div>
</div>

## Two classes of GPU memory

CUDA gives an application two types of GPU memory:

- **Pinned memory** (`cudaMalloc`) stays in VRAM. The driver cannot move it to host RAM.
- **Managed memory** (`cudaMallocManaged`, also called unified memory) moves between VRAM and host RAM. When the GPU touches a page that is not in VRAM, the GPU stops on a page fault and the driver moves the page back.

These two classes get different rules. Pinned memory keeps the hard quota from the first post: the Sentry refuses an allocation that is more than the quota. Managed memory can overcommit. The Sentry lets a tenant reserve more managed memory than its share. The driver keeps the part of that memory that is in VRAM below a cap for each tenant.

An operator can also set a sandbox to "managed only". Then the Sentry refuses all pinned allocations from that sandbox, and `cudaMalloc` returns an out-of-memory error. All the GPU memory of that tenant is then under the cap that the driver controls.

## The problem: the stock driver evicts by global LRU

The stock NVIDIA UVM driver already moves managed pages to host RAM when VRAM is full. But it selects the pages with one LRU list for all processes. It does not know which tenant owns a page. Thus, a tenant that uses too much memory pushes out the pages of its neighbours.

We measured this on a 12 GB RTX 5070. One tenant had a 4 GiB working set that it used continuously. A second tenant used 16 GiB. The first tenant went from 281 GB/s to **13.5 GB/s**, because the driver evicted its pages.

## The fix: eviction for each tenant, in the driver

We changed the UVM driver in NVIDIA's open kernel modules. The changes are:

1. **The driver counts residency for each tenant.** All processes in one sandbox share one **gmem group**. The driver counts the VRAM that each group uses, its cap, the bytes that it evicted, and the bytes that are now in host RAM.
2. **The driver evicts from the tenant that is over its cap first.** If no tenant is over its cap, the driver uses the stock global LRU.
3. **The cap is a hard ceiling.** If a tenant that is over its cap asks for a new page, the driver first evicts one of that tenant's own pages. A background thread also moves pages out of any group that is over its cap, each 4 ms.
4. **Each tenant can have a protected floor.** The driver evicts pages below a tenant's floor only when no other page can go.

The Sentry sets the cap and the floor for its sandbox with a new UVM ioctl. It reads the counters back with the same ioctl, and it sends them to the host scheduler. The host scheduler is **gpucpd**, a daemon on each GPU node, outside gVisor. It can also set caps and read counters directly, through a new control device, `/dev/nvidia-uvm-gmemctl`. Only a process with `CAP_SYS_ADMIN` can open this device.

<figure class="diagram" style="background:#FBFAF7">
<svg role="img" viewBox="0 0 1664 640" xmlns="http://www.w3.org/2000/svg" font-family="Inter, Arial, sans-serif" aria-label="Components of GPU slicing: cluster control plane layers, then on the GPU node the gVisor Sentry, the gpucpd daemon with scheduler, compute and swapping modules, and the NVIDIA driver, above the GPU">
<defs>
<marker id="cmpA" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="14" refY="8" orient="auto"><path d="M0,0 L16,8 L0,16 z" fill="#0F7A66"/></marker>
<marker id="cmpO" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="14" refY="8" orient="auto"><path d="M0,0 L16,8 L0,16 z" fill="#A85A12"/></marker>
</defs>

<rect x="0" y="0" width="1664" height="210" rx="16" fill="none" stroke="#D9D4C8" stroke-width="2"/>
<text x="28" y="32" font-size="24" font-weight="600" fill="#4A5866">Cluster control plane · we trust these layers</text>
<g fill="#FBFAF7" stroke="#D9D4C8" stroke-width="2">
<rect x="24" y="44" width="360" height="154" rx="14"/>
<rect x="442" y="44" width="360" height="154" rx="14"/>
<rect x="860" y="44" width="360" height="154" rx="14"/>
<rect x="1278" y="44" width="360" height="154" rx="14"/>
</g>
<g font-size="30" font-weight="600" fill="#0F7A66">
<text x="44" y="86">vCluster</text>
<text x="462" y="86">Syncer</text>
<text x="880" y="86">gVisor webhook</text>
<text x="1298" y="86">HAMi scheduler</text>
</g>
<g font-size="24" fill="#14202B">
<text x="44" y="122">Tenant API on gVisor</text>
<text x="44" y="150">Tenant is cluster-admin</text>
<text x="44" y="178">Cilium floor and quota</text>
<text x="462" y="122">Copies pod definition</text>
<text x="462" y="150">to the host cluster,</text>
<text x="462" y="178">which makes the pod</text>
<text x="880" y="122">Writes the quota as</text>
<text x="880" y="150">sandbox flags</text>
<text x="880" y="178">Fails closed</text>
<text x="1298" y="122">Upstream HAMi 2.9.0</text>
<text x="1298" y="150">Picks a node and a GPU</text>
<text x="1298" y="178">with free memory</text>
</g>
<g stroke="#0F7A66" stroke-width="3" fill="none">
<path d="M388,121 H436" marker-end="url(#cmpA)"/>
<path d="M806,121 H854" marker-end="url(#cmpA)"/>
<path d="M1224,121 H1272" marker-end="url(#cmpA)"/>
</g>

<path d="M1458,198 V246 H204 V306" stroke="#0F7A66" stroke-width="3" fill="none" marker-end="url(#cmpA)"/>
<text x="831" y="234" font-size="24" fill="#4A5866" text-anchor="middle">The pod runs on the GPU node</text>

<rect x="0" y="262" width="1664" height="318" rx="16" fill="none" stroke="#D9D4C8" stroke-width="2"/>
<text x="1636" y="292" font-size="24" font-weight="600" fill="#A85A12" text-anchor="end">GPU node · the orange layers defend against a hostile tenant</text>

<rect x="24" y="312" width="360" height="176" rx="14" fill="#FBEBDD" stroke="#E5C4A3" stroke-width="2"/>
<text x="44" y="352" font-size="30" font-weight="600" fill="#A85A12">gVisor Sentry</text>
<g font-size="24" fill="#14202B">
<text x="44" y="388">nvproxy and amdproxy</text>
<text x="44" y="416">Admits pinned memory</text>
<text x="44" y="444">Enrolls the sandbox,</text>
<text x="44" y="472">then says Hello</text>
</g>

<rect x="442" y="312" width="778" height="176" rx="14" fill="#FBFAF7" stroke="#0F7A66" stroke-width="3"/>
<text x="462" y="352" font-size="30" font-weight="600" fill="#0F7A66">gpucpd · node daemon, outside gVisor</text>
<g fill="#E8F3F0" stroke="#9CCBC1" stroke-width="2">
<rect x="462" y="372" width="236" height="98" rx="12"/>
<rect x="718" y="372" width="236" height="98" rx="12"/>
<rect x="974" y="372" width="236" height="98" rx="12"/>
</g>
<g font-size="26" font-weight="600" fill="#0F7A66">
<text x="478" y="404">Scheduler</text>
<text x="734" y="404">Compute</text>
<text x="990" y="404">Swapping</text>
</g>
<g font-size="24" fill="#14202B">
<text x="478" y="436">Eviction and tiers</text>
<text x="478" y="462">Written in Rust</text>
<text x="734" y="436">Credit time shares</text>
<text x="734" y="462">100 ms period</text>
<text x="990" y="436">Caps and paging</text>
<text x="990" y="462">By group id</text>
</g>

<rect x="1278" y="312" width="360" height="176" rx="14" fill="#FBEBDD" stroke="#E5C4A3" stroke-width="2"/>
<text x="1298" y="352" font-size="30" font-weight="600" fill="#A85A12">NVIDIA driver</text>
<g font-size="24" fill="#14202B">
<text x="1298" y="388">Open driver fork</text>
<text x="1298" y="416">gpusched: time shares</text>
<text x="1298" y="444">gmemctl: caps, paging</text>
<text x="1298" y="472">Root only, no sandbox</text>
</g>
<g stroke="#A85A12" stroke-width="3" fill="none">
<path d="M388,400 H436" marker-end="url(#cmpO)"/>
<path d="M1224,400 H1272" marker-end="url(#cmpO)"/>
<path d="M1458,490 V504" marker-end="url(#cmpO)"/>
</g>

<rect x="24" y="508" width="1614" height="56" rx="14" fill="#E4EAF0" stroke="#9FB0BF" stroke-width="2"/>
<text x="831" y="545" font-size="26" font-weight="600" fill="#33495F" text-anchor="middle">GPU · NVIDIA, or AMD with CU masks or queue suspend</text>

<g font-size="24" fill="#14202B">
<rect x="0" y="600" width="28" height="28" rx="6" fill="#FBEBDD" stroke="#E5C4A3" stroke-width="2"/>
<text x="42" y="622">Defends against a hostile tenant</text>
<rect x="520" y="600" width="28" height="28" rx="6" fill="#FBFAF7" stroke="#D9D4C8" stroke-width="2"/>
<text x="562" y="622">Trusted layer</text>
<rect x="800" y="600" width="28" height="28" rx="6" fill="#E4EAF0" stroke="#9FB0BF" stroke-width="2"/>
<text x="842" y="622">Hardware</text>
</g>
</svg>
<figcaption style="color:#4A5866">The components of GPU slicing. The control-plane layers place the pod and write its limits. On the GPU node, the Sentry admits pinned memory and enrolls the sandbox in its memory group. gpucpd, a daemon on the node outside gVisor, controls compute and memory together through the driver. Only the orange layers must defend against a hostile tenant.</figcaption>
</figure>

Then we set a 4 GiB cap and did the test again. The first tenant kept **131 GB/s** next to the 16 GiB neighbour. That is 10× better than with the stock LRU. The driver now evicts the pages of the tenant that is over its cap.

<div class="table-wrap">

| RTX 5070, tenant with a 4 GiB working set | Bandwidth |
|---|---:|
| Alone on the GPU | 281 GB/s |
| Next to a 16 GiB tenant, stock global LRU | 13.5 GB/s |
| Next to a 16 GiB tenant, eviction for each tenant | **131 GB/s** |

</div>

The tenant does not get all of its 281 GB/s back. The neighbour moves pages between VRAM and host RAM continuously, and these copies use the same memory bus. Residency control does not isolate memory bandwidth. AMD compute-unit masks have the same limit.

## Fork attacks on memory

In the first post, a tenant tried to get more compute when it started more processes. The same attack is possible on memory. Each process in a sandbox opens its own UVM address space. When we put the cap on each address space, a tenant with three processes got three caps. Its neighbour went down to about 63 GB/s.

The gmem group closes this attack. The driver adds the residency of all the processes in a sandbox and compares the total with one cap. The Sentry makes the group ID from a hash of the container ID. A tenant cannot change it.

We found one more problem with the group ID. Our first version used the process ID of the Sentry. But a Sentry is always process 1 in its own PID namespace. Thus, all sandboxes got group 1, and the driver merged all tenants into one group. Now the ID is a hash of the container ID, and each sandbox has a different group.

## Memory and compute move together

A page fault on the GPU blocks the GPU from changing to a different context. Thus, if a tenant's working set is in host RAM, its page faults slow down all the tenants on the GPU, also with fair time slices.

The host scheduler thus controls memory and compute together, as in the GVM paper ("OS-Level GPU Virtualization", Liu et al., ASPLOS '27). A tenant has one of three states:

- **Unlimited.** The tenant is below its cap and it runs normally.
- **Memory-limited.** The scheduler evicts cold pages above the tenant's floor. The tenant keeps its compute share, because its working set is still in VRAM.
- **Preempted.** The working set of the tenant is in host RAM. The scheduler removes the tenant from the GPU until its pages are back above its floor. Thus, its page faults do not stop the other tenants.

The scheduler also does admission control. The total of all pinned caps and all managed floors must not be more than the physical VRAM. The managed caps can be more than the VRAM.

## When overcommit works

Overcommit works when the hot data fits in VRAM. The total allocation is not important. On a 12 GB card, a tenant committed 20 GiB of managed memory and kept its full bandwidth of 275 GB/s, because the part that it used fit in VRAM. When the hot part became larger than VRAM, the throughput fell by approximately 46×, to the speed of PCIe.

Thus, overcommit is good for memory that a tenant keeps but does not use frequently. Examples are the weights of an idle model and old KV cache. It is not good for a working set that is larger than VRAM.

## Limits

- **Memory bandwidth.** Eviction for each tenant protects residency, not bandwidth. A neighbour that pages continuously still slows down the tenants near it.
- **Small pages.** The hard ceiling looks only at 2 MiB chunks. A workload with many small allocations can go above its cap.
- **Overcommit needs our driver.** Without the gmem changes, there is no residency cap for each tenant. Managed memory then uses the stock global LRU.
- **Eviction speed.** The driver moves evicted pages through PCIe. When a tenant faults pages in at the same speed that the evictor moves them out, the tenant can stay above its cap for some time.

## Next steps

The next step is to tell the application before an eviction. A notification channel can ask vLLM to free its KV cache or to sleep, before the driver moves its pages. vLLM can then select what to remove, because it knows which data it will use next.

We also have a simulated prototype of whole-model paging. The weights of an idle model are a clean copy of the weights in host RAM. Thus, the scheduler can remove them from VRAM with no copy, and copy them back when a request comes.

RDMA from gVisor sandboxes, with isolation between tenants, is the topic of the next post.

The design documents are in the gVisor fork: [`GPU-ISOLATION.md`](https://github.com/pvnis/gvisor/blob/gpuslicing/GPU-ISOLATION.md) and [`nvproxy/OVERCOMMIT.md`](https://github.com/pvnis/gvisor/blob/gpuslicing/pkg/sentry/devices/nvproxy/OVERCOMMIT.md). The driver changes are in [`DRIVER-CHANGES.md`](https://github.com/pvnis/open-gpu-kernel-modules/blob/gpuslicing/DRIVER-CHANGES.md).
