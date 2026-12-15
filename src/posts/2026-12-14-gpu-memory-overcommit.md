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
<svg role="img" viewBox="0 0 1664 500" xmlns="http://www.w3.org/2000/svg" font-family="Inter, Arial, sans-serif" aria-label="GPU memory limits. Left: pinned memory is a hard wall. The Sentry gate admits an allocation that is inside the cap and refuses one that is over it, before the driver sees it. Right: managed memory can exceed the GPU. Caps add up to more than the GPU. Under pressure the lowest tier is paged to host memory first."><defs><marker id="mA" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="14" refY="8" orient="auto"><path d="M0,0 L16,8 L0,16 z" fill="#0F7A66"/></marker><marker id="mO" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="14" refY="8" orient="auto"><path d="M0,0 L16,8 L0,16 z" fill="#A85A12"/></marker><marker id="mR" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="14" refY="8" orient="auto"><path d="M0,0 L16,8 L0,16 z" fill="#B4401E"/></marker><pattern id="hat" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#FBEBDD"/><rect width="5" height="12" fill="#E5C4A3"/></pattern></defs>
<text x="0" y="32" font-size="32" font-weight="600" fill="#0F7A66">Pinned memory: a hard wall</text>
<text x="0" y="68" font-size="24" fill="#4A5866">Counted at every allocation</text>
<text x="0" y="112" font-size="24" fill="#4A5866">GPU memory: 48 GB (example)</text>
<rect x="0" y="124" width="267" height="64" fill="#E8F3F0" stroke="#0F7A66" stroke-width="3"/>
<rect x="267" y="124" width="200" height="64" fill="#E8F3F0" stroke="#0F7A66" stroke-width="3"/>
<rect x="467" y="124" width="333" height="64" fill="#FBFAF7" stroke="#9FB0BF" stroke-width="2" stroke-dasharray="8 6"/>
<g font-size="24" font-weight="600" text-anchor="middle"><text x="133" y="165" fill="#0F7A66">A: 16 GB</text><text x="367" y="165" fill="#0F7A66">B: 12 GB</text><text x="633" y="165" fill="#4A5866" font-weight="400">Free: 20 GB</text></g>
<rect x="0" y="236" width="180" height="120" rx="14" fill="#FBFAF7" stroke="#D9D4C8" stroke-width="2"/>
<text x="90" y="290" font-size="28" font-weight="600" fill="#0F7A66" text-anchor="middle">Tenant</text>
<text x="90" y="324" font-size="24" fill="#14202B" text-anchor="middle">allocates</text>
<rect x="340" y="236" width="240" height="120" rx="14" fill="#FBEBDD" stroke="#E5C4A3" stroke-width="2"/>
<text x="460" y="290" font-size="28" font-weight="600" fill="#A85A12" text-anchor="middle">Sentry gate</text>
<text x="460" y="324" font-size="24" fill="#14202B" text-anchor="middle">checks the cap</text>
<rect x="660" y="236" width="140" height="120" rx="14" fill="#E4EAF0" stroke="#9FB0BF" stroke-width="2"/>
<text x="730" y="306" font-size="28" font-weight="600" fill="#33495F" text-anchor="middle">Driver</text>
<path d="M184,270 H334" stroke="#0F7A66" stroke-width="3" fill="none" marker-end="url(#mA)"/>
<text x="260" y="258" font-size="24" font-weight="600" fill="#0F7A66" text-anchor="middle">in cap</text>
<path d="M584,270 H654" stroke="#0F7A66" stroke-width="3" fill="none" marker-end="url(#mA)"/>
<path d="M184,326 H300" stroke="#B4401E" stroke-width="3" stroke-dasharray="8 6" fill="none"/>
<circle cx="300" cy="326" r="18" fill="#B4401E"/><path d="M292,318 L308,334 M308,318 L292,334" stroke="#fff" stroke-width="4"/>
<text x="260" y="360" font-size="24" font-weight="600" fill="#B4401E" text-anchor="middle">over cap</text>
<rect x="0" y="396" width="800" height="76" rx="14" fill="#FBFAF7" stroke="#D9D4C8" stroke-width="2"/>
<text x="400" y="443" font-size="26" fill="#14202B" text-anchor="middle">nvidia-smi shows the cap as the whole GPU</text>
<path d="M832,0 V490" stroke="#D9D4C8" stroke-width="2" stroke-dasharray="8 8"/>
<text x="864" y="32" font-size="32" font-weight="600" fill="#A85A12">Managed memory: can exceed the GPU</text>
<text x="864" y="68" font-size="24" fill="#4A5866">Caps add up to 90 GB on a 48 GB GPU</text>
<g fill="#FBFAF7" stroke="#A85A12" stroke-width="2" stroke-dasharray="8 6"><rect x="864" y="84" width="250" height="40" rx="10"/><rect x="1138" y="84" width="250" height="40" rx="10"/><rect x="1412" y="84" width="250" height="40" rx="10"/></g>
<g font-size="24" font-weight="600" fill="#A85A12" text-anchor="middle"><text x="989" y="112">A cap 30 GB</text><text x="1263" y="112">B cap 30 GB</text><text x="1537" y="112">C cap 30 GB</text></g>
<text x="864" y="170" font-size="24" fill="#4A5866">GPU memory: 48 GB, full</text>
<rect x="864" y="182" width="333" height="64" fill="#E8F3F0" stroke="#0F7A66" stroke-width="3"/>
<rect x="1197" y="182" width="267" height="64" fill="#E4EAF0" stroke="#9FB0BF" stroke-width="3"/>
<rect x="1464" y="182" width="200" height="64" fill="#FBEBDD" stroke="#E5C4A3" stroke-width="3"/>
<rect x="864" y="234" width="333" height="12" fill="#0F7A66"/><rect x="1197" y="234" width="130" height="12" fill="#4C6A86"/>
<g font-size="22" font-weight="600" text-anchor="middle"><text x="1030" y="222" fill="#0F7A66">High tier 20 GB</text><text x="1330" y="222" fill="#33495F">Mid tier 16 GB</text><text x="1564" y="222" fill="#A85A12">Low tier 12 GB</text></g>
<text x="864" y="276" font-size="22" fill="#4A5866">Dark strip: the floor, which is protected</text>
<path d="M1559,252 V330" stroke="#A85A12" stroke-width="3" fill="none" marker-end="url(#mO)"/>
<text x="1539" y="300" font-size="24" font-weight="600" fill="#A85A12" text-anchor="end">evicted first</text>
<text x="864" y="352" font-size="24" fill="#4A5866">Host memory</text>
<rect x="864" y="364" width="800" height="56" fill="#FBFAF7" stroke="#9FB0BF" stroke-width="2" stroke-dasharray="8 6"/>
<rect x="1384" y="364" width="280" height="56" fill="url(#hat)" stroke="#A85A12" stroke-width="2"/>
<text x="1524" y="400" font-size="24" font-weight="600" fill="#A85A12" text-anchor="middle">Low tier pages</text>
<g font-size="24" font-weight="600" text-anchor="middle">
<rect x="864" y="440" width="250" height="44" rx="22" fill="#FBFAF7" stroke="#D9D4C8" stroke-width="2"/><text x="989" y="470" fill="#14202B">1 Over its cap</text>
<rect x="1138" y="440" width="250" height="44" rx="22" fill="#FBFAF7" stroke="#D9D4C8" stroke-width="2"/><text x="1263" y="470" fill="#14202B">2 Lowest tier</text>
<rect x="1412" y="440" width="250" height="44" rx="22" fill="#FBFAF7" stroke="#D9D4C8" stroke-width="2"/><text x="1537" y="470" fill="#14202B">3 At floor: last</text>
</g>
</svg>
<figcaption style="color:#4A5866">Two classes of GPU memory. Left: pinned memory is a hard wall. The Sentry checks each allocation before the driver sees it, and refuses an allocation over the cap. Right: managed memory can exceed the GPU. The caps can add up to more than the GPU, and each tenant has a tier and a protected floor. Under pressure, pages go to host memory in this order: a tenant over its own cap, then the lowest tier, then a tenant at its floor last.</figcaption>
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
