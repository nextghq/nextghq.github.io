---
topic: ai-infra
title: "GPU slicing, continued: memory overcommit and RDMA for each tenant"
description: "Tenants that share a GPU can now commit more memory than the card has, and one tenant cannot push the pages of a different tenant out of VRAM. Tenants can also use RDMA and GPUDirect RDMA from a gVisor sandbox, and a tenant can connect only to its own endpoints."
author: Dan Mihai Dumitriu
date: 2026-12-14
tags: [gVisor, GPU, NVIDIA, RDMA, GPUDirect, Kubernetes, multi-tenancy]
draft: true
---

In [the first post](/blog/nvidia-gpu-slicing/), we divided one NVIDIA GPU between tenants that do not trust each other. Each tenant had a hard memory quota and a weighted share of compute. The rule was this: no limit can depend on code in the container.

This post adds two capabilities with the same rule:

- **Memory overcommit.** The total of the tenants' memory can be larger than the VRAM on the card. The driver moves cold pages to host RAM. But it moves the pages of the tenant that is over its cap, not the pages of a different tenant.
- **RDMA.** A tenant can use RDMA verbs and GPUDirect RDMA from its gVisor sandbox. The hardware moves the data without the CPU. Thus, we isolate tenants when they set up a connection. A tenant can connect only to its own endpoints.

The code is on the `gpuslicing` branches of our forks of [gVisor](https://github.com/pvnis/gvisor/tree/gpuslicing) and [open-gpu-kernel-modules](https://github.com/pvnis/open-gpu-kernel-modules/tree/gpuslicing).

<div class="stats">
  <div class="stat"><b>10×</b><span>more bandwidth for a tenant next to a neighbour that overcommits: 131 GB/s, not 13.5 GB/s</span></div>
  <div class="stat"><b>3.07 : 1</b><span>vLLM throughput for a 3 : 1 compute weight on a full A6000</span></div>
  <div class="stat"><b>EPERM</b><span>for each RDMA connection from one tenant to a different tenant, on the same node and between nodes</span></div>
  <div class="stat"><b>1 MiB</b><span>RDMA write into GPU memory in a sandbox, with all bytes correct</span></div>
</div>

## Memory overcommit

### Two classes of GPU memory

CUDA gives an application two types of GPU memory:

- **Pinned memory** (`cudaMalloc`) stays in VRAM. The driver cannot move it to host RAM.
- **Managed memory** (`cudaMallocManaged`, also called unified memory) moves between VRAM and host RAM. When the GPU touches a page that is not in VRAM, the GPU stops on a page fault and the driver moves the page back.

These two classes get different rules. Pinned memory keeps the hard quota from the first post: the Sentry refuses an allocation that is more than the quota. Managed memory can overcommit. The Sentry lets a tenant reserve more managed memory than its share. The driver keeps the part of that memory that is in VRAM below a cap for each tenant.

An operator can also set a sandbox to "managed only". Then the Sentry refuses all pinned allocations from that sandbox, and `cudaMalloc` returns an out-of-memory error. All the GPU memory of that tenant is then under the cap that the driver controls.

### The problem: the stock driver evicts by global LRU

The stock NVIDIA UVM driver already moves managed pages to host RAM when VRAM is full. But it selects the pages with one LRU list for all processes. It does not know which tenant owns a page. Thus, a tenant that uses too much memory pushes out the pages of its neighbours.

We measured this on a 12 GB RTX 5070. One tenant had a 4 GiB working set that it used continuously. A second tenant used 16 GiB. The first tenant went from 281 GB/s to **13.5 GB/s**, because the driver evicted its pages.

### The fix: eviction for each tenant, in the driver

We changed the UVM driver in NVIDIA's open kernel modules. The changes are:

1. **The driver counts residency for each tenant.** All processes in one sandbox share one **gmem group**. The driver counts the VRAM that each group uses, its cap, the bytes that it evicted, and the bytes that are now in host RAM.
2. **The driver evicts from the tenant that is over its cap first.** If no tenant is over its cap, the driver uses the stock global LRU.
3. **The cap is a hard ceiling.** If a tenant that is over its cap asks for a new page, the driver first evicts one of that tenant's own pages. A background thread also moves pages out of any group that is over its cap, each 4 ms.
4. **Each tenant can have a protected floor.** The driver evicts pages below a tenant's floor only when no other page can go.

The Sentry sets the cap and the floor for its sandbox with a new UVM ioctl. It reads the counters back with the same ioctl, and it sends them to the host scheduler.

Then we set a 4 GiB cap and did the test again. The first tenant kept **131 GB/s** next to the 16 GiB neighbour. That is 10× better than with the stock LRU. The driver now evicts the pages of the tenant that is over its cap.

<div class="table-wrap">

| RTX 5070, tenant with a 4 GiB working set | Bandwidth |
|---|---:|
| Alone on the GPU | 281 GB/s |
| Next to a 16 GiB tenant, stock global LRU | 13.5 GB/s |
| Next to a 16 GiB tenant, eviction for each tenant | **131 GB/s** |

</div>

The tenant does not get all of its 281 GB/s back. The neighbour moves pages between VRAM and host RAM continuously, and these copies use the same memory bus. Residency control does not isolate memory bandwidth. AMD compute-unit masks have the same limit.

### Fork attacks on memory

In the first post, a tenant tried to get more compute when it started more processes. The same attack is possible on memory. Each process in a sandbox opens its own UVM address space. When we put the cap on each address space, a tenant with three processes got three caps. Its neighbour went down to about 63 GB/s.

The gmem group closes this attack. The driver adds the residency of all the processes in a sandbox and compares the total with one cap. The Sentry makes the group ID from a hash of the container ID. A tenant cannot change it.

We found one more problem with the group ID. Our first version used the process ID of the Sentry. But a Sentry is always process 1 in its own PID namespace. Thus, all sandboxes got group 1, and the driver merged all tenants into one group. Now the ID is a hash of the container ID, and each sandbox has a different group.

### Memory and compute move together

A page fault on the GPU blocks the GPU from changing to a different context. Thus, if a tenant's working set is in host RAM, its page faults slow down all the tenants on the GPU, also with fair time slices.

The host scheduler thus controls memory and compute together, as in the GVM paper ("OS-Level GPU Virtualization", Liu et al., ASPLOS '27). A tenant has one of three states:

- **Unlimited.** The tenant is below its cap and it runs normally.
- **Memory-limited.** The scheduler evicts cold pages above the tenant's floor. The tenant keeps its compute share, because its working set is still in VRAM.
- **Preempted.** The working set of the tenant is in host RAM. The scheduler removes the tenant from the GPU until its pages are back above its floor. Thus, its page faults do not stop the other tenants.

The scheduler also does admission control. The total of all pinned caps and all managed floors must not be more than the physical VRAM. The managed caps can be more than the VRAM.

### When overcommit works

Overcommit works when the hot data fits in VRAM. The total allocation is not important. On a 12 GB card, a tenant committed 20 GiB of managed memory and kept its full bandwidth of 275 GB/s, because the part that it used fit in VRAM. When the hot part became larger than VRAM, the throughput fell by approximately 46×, to the speed of PCIe.

Thus, overcommit is good for memory that a tenant keeps but does not use frequently. Examples are the weights of an idle model and old KV cache. It is not good for a working set that is larger than VRAM.

## Compute: a host daemon and real vLLM results

The credit scheduler from the first post now also operates in **gpucpd**, a daemon on the host. gpucpd uses the same runlist controls in the driver. It also sets the gmem caps through a new control device, `/dev/nvidia-uvm-gmemctl`. Only a process with `CAP_SYS_ADMIN` can open this device.

We measured gpucpd on an RTX A6000 with two tenants and a 3 : 1 weight:

<div class="table-wrap">

| Workload, A6000, weights 3 : 1 | Result |
|---|---:|
| Matmul loop that keeps the GPU full | 2.39 : 1 |
| vLLM (Qwen2.5-1.5B), prefill flood, GPU at 100 % | **3.07 : 1** throughput, 3.07 : 1 time to first token |
| vLLM, light load, GPU at 73 % maximum | 1.3–1.5 : 1 |

</div>

The light-load result is correct behaviour, not a failure. The scheduler divides only the GPU time that the tenants both ask for. With a light load, the two servers use time that the other server does not use, and there is little to divide. Thus, before you measure a weight ratio, make sure that the GPU is at 100 % for both tenants.

The in-Sentry scheduler from the first post stays in the code. AMD time slicing uses it, and it operates on a stock NVIDIA driver.

## RDMA from a sandbox

### Why RDMA is different

Distributed training and disaggregated inference move large data between GPUs on different nodes. RDMA does this at line rate. But RDMA goes around the operating system. The network card (HCA) reads and writes registered memory directly, and the CPU does not see the data. Thus, gVisor cannot inspect the RDMA data path. Kubernetes network policy does not see it either.

Our nodes have one ConnectX-6 virtual function (VF) each, with RoCEv2. All the tenants on a node share this VF. Thus, the hardware does not separate the tenants.

### rdmaproxy: the verbs interface in the Sentry

Before this work, gVisor showed the RDMA device in `/sys`, but each verbs ioctl failed with `ENOSYS`. We added **rdmaproxy**, a proxy for `/dev/infiniband/uverbs*` in the Sentry. It has the same pattern as `nvproxy`:

- **The control path goes through the Sentry.** Device open, protection domains, memory registration, completion queues, queue pairs (QPs) and QP state changes are ioctls. The Sentry checks each one and then sends it to the host driver.
- **The data path does not go through the Sentry.** The application maps the doorbell pages of the HCA and posts work requests directly. This is necessary for RDMA performance.

Most verbs use one ioctl with attributes that give their own sizes. Thus, one generic translator in the Sentry can forward most verbs. For memory registration, the Sentry pins the sandbox memory and gives the host kernel a host address. The HCA continues to use the address that the application sees.

### Isolation at connection setup

The Sentry cannot check each RDMA read or write. But it does not have to. On a reliable-connected (RC) QP, a work request does not contain a destination. The HCA sends only to the peer that was set when the QP went to the ready-to-receive (RTR) state. Also, the remote HCA checks each remote key against the protection domain of the QP that is connected to it. Thus, if a tenant can connect only to its own QPs, the hardware keeps all of its RDMA operations in its own tenant.

rdmaproxy does this check:

1. When a sandbox creates a QP, the Sentry records the QP number and the tenant with an agent on the node.
2. When a QP goes to RTR, the Sentry finds the tenant of the remote QP. The agent looks in its own table, or it asks the agent on the remote node.
3. If the remote tenant is different, or if the agent cannot answer, the Sentry refuses the change with `EPERM`.

The platform gives the tenant ID to the sandbox in a pod annotation.

We tested this on two nodes. The two tenants used the same VF, the same GID and the same server QPs. Only the tenant of the client changed:

<div class="table-wrap">

| Client | Server | QP to RTR |
|---|---|---|
| tenant B | tenant B, same node | admitted |
| tenant A | tenant B, same node | **refused (EPERM)** |
| tenant B | tenant B, other node | admitted |
| tenant A | tenant B, other node | **refused (EPERM)** |

</div>

rdmaproxy also refuses all QP types and objects that can go around this check. It refuses raw-packet QPs and flow steering. It also refuses all of the mlx5 **DEVX** interface, because DEVX can create QPs directly in the firmware. A DEVX QP does not go through the RTR check.

### GPUDirect RDMA

GPUDirect RDMA lets the HCA write directly into GPU memory. The application exports GPU memory as a dma-buf file descriptor, and it registers that descriptor as RDMA memory. Both steps now operate across the Sentry: `nvproxy` exports the GPU memory, and `rdmaproxy` changes the sandbox file descriptor to the host file descriptor before it calls the host kernel.

In a sandbox with a fraction of a GPU, an RDMA write of 1 MiB from host memory into GPU memory completed. We read it back with `cuMemcpyDtoH`, and all bytes were correct. RDMA also operates between sandboxes on different nodes.

## Limits

- **Memory bandwidth.** Eviction for each tenant protects residency, not bandwidth. A neighbour that pages continuously still slows down the tenants near it.
- **Small pages.** The hard ceiling looks only at 2 MiB chunks. A workload with many small allocations can go above its cap.
- **Overcommit needs our driver.** Without the gmem changes, there is no residency cap for each tenant. Managed memory then uses the stock global LRU.
- **Eviction speed.** The driver moves evicted pages through PCIe. When a tenant faults pages in at the same speed that the evictor moves them out, the tenant can stay above its cap for some time.
- **No RDMA performance isolation.** One tenant can use more than its share of the bandwidth of the shared VF. We have not yet measured RDMA bandwidth from a sandbox.
- **No GPU-initiated RDMA.** NVSHMEM IBGDA lets the GPU post RDMA work requests itself. IBGDA needs DEVX, and rdmaproxy refuses DEVX now. To enable it safely, we must first put DEVX objects under the same tenant checks.
- **Only RDMA in a tenant.** The design lets a tenant's pods connect to each other. RDMA between tenants that do not trust each other is out of scope.

## Next steps

The next step for memory is to tell the application before an eviction. A notification channel can ask vLLM to free its KV cache or to sleep, before the driver moves pages. We also have a simulated prototype of whole-model paging. The weights of an idle model are a clean copy of the weights in host RAM. Thus, the scheduler can remove them from VRAM, and copy them back when a request comes. For RDMA, the next steps are bandwidth measurements from a sandbox, and DEVX under tenant checks for GPU-initiated RDMA.

The design documents are in the gVisor fork: [`GPU-ISOLATION.md`](https://github.com/pvnis/gvisor/blob/gpuslicing/GPU-ISOLATION.md), [`nvproxy/OVERCOMMIT.md`](https://github.com/pvnis/gvisor/blob/gpuslicing/pkg/sentry/devices/nvproxy/OVERCOMMIT.md) and [`rdmaproxy/README.md`](https://github.com/pvnis/gvisor/blob/gpuslicing/pkg/sentry/devices/rdmaproxy/README.md). The driver changes are in [`DRIVER-CHANGES.md`](https://github.com/pvnis/open-gpu-kernel-modules/blob/gpuslicing/DRIVER-CHANGES.md).
