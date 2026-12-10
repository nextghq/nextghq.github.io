---
topic: wireless
title: "Ferrite: a 5G UE in Rust, written from the specs"
description: "Ferrite is a clean-room 5G NR standalone UE in Rust. It attaches to an OCUDU gNB on eleven cell configurations, survives a fading channel, and was the UE in our ISAC experiments, where it carried four MIMO layers and doubled as a bistatic sensing receiver."
author: Dan Mihai Dumitriu
date: 2026-12-10
tags: [Ferrite, 5G NR, UE, Rust, OCUDU, ISAC]
draft: true
---

Most of our wireless work is on the network side: the [OCUDU gNB on an M.2 SDR](/blog/m2sdr-ocudu/), and integrated sensing and communication (ISAC) on top of it. Testing a gNB needs a UE. Phones are closed, and existing software UEs come from the same few code bases as the gNBs they test against, so they tend to share those gNBs' assumptions.

So we wrote our own. **Ferrite** is a 5G NR standalone UE in Rust, written from the 3GPP specifications (TS 38.211–214, 38.321–323, 38.331 and 24.501). It borrows no code from srsRAN, OpenAirInterface or OCUDU. We used those only to check behaviour, and as the gNB to test against. Ferrite does the full attach: cell search, random access, RRC setup, 5G-AKA, NAS and AS security, registration, a PDU session, and then IP traffic through the core in real time.

Ferrite was the UE in our ISAC experiments. In the ray-traced twin it received four-layer downlink MIMO from a two-site cell, and it can also record the reference signals it receives, so a connected UE doubles as a bistatic radar receiver. The code is Apache-2.0 at [pvnis/ferrite-ue](https://github.com/pvnis/ferrite-ue).

<div class="stats">
  <div class="stat"><b>11</b><span>cell configurations that attach and pass ping: TDD n78 and n48 (CBRS), FDD n3, 10 and 20 MHz</span></div>
  <div class="stat"><b>806 / 820</b><span>pings answered across an 88-run matrix of cells × fading channels</span></div>
  <div class="stat"><b>186 Mbit/s</b><span>four-layer downlink in the ISAC twin, at 3–8 % BLER</span></div>
  <div class="stat"><b>5 months</b><span>from the first commit to four layers end to end: 77k lines of Rust, 545 passing tests</span></div>
</div>

## The cell is learned, not configured

The rule we set ourselves: nothing about the cell is typed into the UE. Give Ferrite a radio endpoint, a sample rate and a carrier frequency, and it works everything else out over the air:

- the band and duplex mode, from the ARFCN;
- the TDD pattern (including a second pattern) and the timing tables, from SIB1;
- everything dedicated, from the RRC messages: k1/k2 lists, DCI field sizes, PUCCH, SR and CSI resources, CSI-RS, CORESET#1, DRX, bandwidth parts, power control and UCI-on-PUSCH offsets.

This matters more than it sounds. A UE that reads its configuration from a file passes on the configuration it was written for. A UE that decodes it from the cell is exercised by every new gNB setting, and that is how we found most of the bugs below. Lab cells that differ in one setting found bugs the baseline cell hid. For example, the uplink-heavy and downlink-heavy TDD patterns broke how HARQ acknowledgements are multiplexed onto PUSCH, and an SRS configuration changed a DCI size enough that registration failed.

## How it is built

Ferrite is a workspace of small crates, layered the way the specifications are, and dependencies only point down. The PHY and MAC talk only through FAPI-style messages, so the MAC and RRC never link the DSP code. Nothing above the radio crate knows whether samples arrive over ZeroMQ, from a file or from an SDR.

<figure class="diagram">
<svg viewBox="0 0 720 470" role="img" aria-labelledby="fe-title">
  <title id="fe-title">The Ferrite UE stack, from NAS, RRC, PDCP and RLC at the top, through MAC, the FAPI message interface, the L1 slot engine and the DSP crate, down to the radio transport. The radio connects either directly to an OCUDU gNB over ZeroMQ, through the ferrite-chanem fading emulator, or through the ray-traced ISAC twin over Open Fronthaul. The gNB connects to the 5G core. A sensing tap in L1 publishes reference-signal records to the ISAC sensing processor.</title>
  <defs><marker id="ah-fe" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-arrow"/></marker></defs>
  <rect class="dg-zone" x="20" y="20" width="390" height="430" rx="8"/>
  <text class="dg-z" x="36" y="40">ferrite-ue · one process</text>
  <rect class="dg-box" x="36" y="52" width="84" height="54" rx="6"/>
  <text class="dg-t" x="78" y="75" text-anchor="middle">NAS</text>
  <text class="dg-s" x="78" y="93" text-anchor="middle">5GMM/5GSM</text>
  <rect class="dg-box" x="128" y="52" width="84" height="54" rx="6"/>
  <text class="dg-t" x="170" y="75" text-anchor="middle">RRC</text>
  <text class="dg-s" x="170" y="93" text-anchor="middle">ASN.1 UPER</text>
  <rect class="dg-box" x="220" y="52" width="84" height="54" rx="6"/>
  <text class="dg-t" x="262" y="75" text-anchor="middle">PDCP</text>
  <text class="dg-s" x="262" y="93" text-anchor="middle">NEA/NIA</text>
  <rect class="dg-box" x="312" y="52" width="82" height="54" rx="6"/>
  <text class="dg-t" x="353" y="75" text-anchor="middle">RLC</text>
  <text class="dg-s" x="353" y="93" text-anchor="middle">TM/UM/AM</text>
  <rect class="dg-box" x="36" y="116" width="358" height="46" rx="6"/>
  <text class="dg-t" x="215" y="136" text-anchor="middle">MAC</text>
  <text class="dg-s" x="215" y="153" text-anchor="middle">RA · HARQ · BSR/SR · LCP · TA · DRX · BWP</text>
  <rect class="dg-box" x="36" y="172" width="358" height="30" rx="6" style="stroke-dasharray:4 3"/>
  <text class="dg-s" x="215" y="191" text-anchor="middle">ferrite-fapi · plain messages, no DSP</text>
  <rect class="dg-box key" x="36" y="212" width="358" height="80" rx="6"/>
  <text class="dg-t" x="215" y="233" text-anchor="middle">L1 slot engine</text>
  <text class="dg-s" x="215" y="252" text-anchor="middle">sync · PDCCH · PDSCH + HARQ, ≤ 4 layers</text>
  <text class="dg-s" x="215" y="268" text-anchor="middle">PRACH · PUSCH · PUCCH F0–F3 · SRS · UL timing</text>
  <text class="dg-s" x="215" y="284" text-anchor="middle">over ferrite-phy: OFDM · LDPC · polar · channels</text>
  <rect class="dg-box" x="36" y="302" width="358" height="46" rx="6"/>
  <text class="dg-t" x="215" y="322" text-anchor="middle">ferrite-radio</text>
  <text class="dg-s" x="215" y="339" text-anchor="middle">ZeroMQ · file · SoapySDR</text>
  <text class="dg-s" x="215" y="372" text-anchor="middle">every cell setting is decoded from</text>
  <text class="dg-s" x="215" y="388" text-anchor="middle">MIB, SIB1 and RRC at run time;</text>
  <text class="dg-s" x="215" y="404" text-anchor="middle">the UE is given only an endpoint,</text>
  <text class="dg-s" x="215" y="420" text-anchor="middle">a sample rate and a carrier</text>
  <line class="dg-line" x1="394" y1="325" x2="450" y2="325" marker-end="url(#ah-fe)" marker-start="url(#ah-fe)"/>
  <text class="dg-s" x="422" y="316" text-anchor="middle">IQ</text>
  <rect class="dg-zone" x="452" y="250" width="250" height="150" rx="8"/>
  <text class="dg-z" x="466" y="270">one of three channels</text>
  <text class="dg-s" x="466" y="294">direct ZeroMQ · identity</text>
  <text class="dg-s" x="466" y="316">ferrite-chanem · TDL / EPA / EVA</text>
  <text class="dg-s" x="466" y="332">  fading, delay, clock, noise</text>
  <text class="dg-s" x="466" y="354">ISAC twin · ray-traced scene,</text>
  <text class="dg-s" x="466" y="370">  two 4T4R RUs, Open Fronthaul</text>
  <line class="dg-line" x1="577" y1="250" x2="577" y2="190" marker-end="url(#ah-fe)" marker-start="url(#ah-fe)"/>
  <rect class="dg-box" x="482" y="140" width="190" height="48" rx="6"/>
  <text class="dg-t" x="577" y="161" text-anchor="middle">OCUDU gNB</text>
  <text class="dg-s" x="577" y="178" text-anchor="middle">unmodified for comms</text>
  <line class="dg-line" x1="577" y1="140" x2="577" y2="102" marker-end="url(#ah-fe)" marker-start="url(#ah-fe)"/>
  <rect class="dg-box" x="482" y="52" width="190" height="48" rx="6"/>
  <text class="dg-t" x="577" y="73" text-anchor="middle">5G core</text>
  <text class="dg-s" x="577" y="90" text-anchor="middle">AMF · SMF · UPF</text>
  <polyline class="dg-line" points="394,240 430,240 430,430 560,430" style="stroke-dasharray:5 4" marker-end="url(#ah-fe)"/>
  <rect class="dg-box" x="562" y="414" width="140" height="34" rx="6"/>
  <text class="dg-s" x="632" y="435" text-anchor="middle">sensing processor</text>
  <text class="dg-s" x="496" y="446" text-anchor="middle">TRS / CSI-RS taps</text>
</svg>
<figcaption>The UE is one process with strictly downward dependencies. The same binary runs against a gNB over a direct ZeroMQ link, through our fading emulator, or inside the ray-traced ISAC twin. The dashed line is the sensing tap, which lets a connected UE serve as a bistatic radar receiver.</figcaption>
</figure>

The L1 runs a handful of threads around one slot clock:

- a **radio** thread buffers samples per receive antenna;
- the **timeline** thread owns the slot clock. Each slot it tracks timing and frequency, monitors the PDCCH, hands PDSCH jobs off, and runs the whole MAC/RLC/PDCP/RRC/NAS stack synchronously;
- a **PDSCH worker** does channel estimation, MMSE demapping and LDPC decoding with HARQ soft combining;
- **tx-build** turns the MAC's uplink requests into samples at absolute sample positions, and a **serve** thread hands them to the radio. Over ZeroMQ that happens in lockstep with the gNB; on an SDR, as timed bursts on the device clock.

At 30 kHz subcarrier spacing a slot is 500 µs, and all of this keeps up in real time.

Two further choices are about trust. Every protocol state machine is declared as a **transition table**: each `(state, event) → state` rule cites the clause it implements, and a move the table doesn't allow is refused and counted, never panicked on. Writing the tables out exposed several bugs on its own. RRC is also driven by randomised inputs that must stay inside its table, and random access has Kani proofs on the real code: one arbitrary input from *any* state that satisfies the random-access invariant preserves that invariant. A Quint model covers how the layers compose. Second, every `lab.sh` run writes a **Wireshark capture** with MAC, RLC, PDCP, RRC and NAS deciphered. Wireshark's own dissectors must find nothing wrong in it, which gives us a check written by someone other than us. Its first capture found uplink MAC control elements in the wrong order.

## Test results: the lab matrix

Each configuration below is a real OCUDU gNB config, run against our 5G core over ZeroMQ with `scripts/lab.sh <id>`. A run passes when the UE completes the attach, every test stage that applies to that cell passes, and pings through the core are answered.

<div class="table-wrap">

| Cell | Band | Duplex, SCS | Bandwidth | What it exercises |
|---|---|---|---|---|
| T1 | n78 | TDD 30 kHz, 5 ms | 10 MHz | baseline: SRS, SIB2, measurement reports, inactivity release, paging |
| T2 | n78 | TDD 30 kHz, DDDSU | 10 MHz | 2.5 ms period, PUCCH format 3 |
| T3 | n78 | TDD 30 kHz | 20 MHz | wide BWP, DFT-s-OFDM uplink |
| T4 | n78 | TDD 30 kHz | 10 MHz | connected-mode DRX |
| T5 | n78 | TDD 30 kHz | 10 MHz | 2×2 MIMO, two layers, RI/PMI reports |
| T6 / T7 | n78 | TDD 30 kHz | 10 MHz | uplink-heavy / downlink-heavy patterns, multi-bit HARQ-ACK |
| T8 | n78 | TDD 30 kHz | 10 MHz | four gNB antennas into two: 4-port CSI-RS, Type I codebook |
| C1 | n48 (CBRS) | TDD 30 kHz | 10 MHz | uplink symbols in the special slot |
| C2 | n48 (CBRS) | TDD 30 kHz, two patterns | 20 MHz | `pattern2`, full-width PUCCH |
| F1 / F2 | n3 | FDD 15 kHz | 10 / 20 MHz | FDD, long PRACH, NEA2/NIA2 ciphering |

</div>

Beyond attach and ping, the stages cover the procedures a phone does without being asked: release to idle and a service request, paging, RRC re-establishment after an injected radio link failure, T310/N311 radio link monitoring, periodic registration, DRX sleep, and deregistration at exit.

Ping and attach times from recent single runs with the emulator off: 1 Hz ICMP to the UPF, every ping answered. These are lab numbers over lockstep ZeroMQ, not radio latency. The 20-ping runs on 22 November came out slower than the 10-ping runs a week earlier, and we haven't yet found out why.

<div class="table-wrap">

| Cell | Pings | Median RTT | p95 RTT |
|---|---|---|---|
| T2 (DDDSU) | 10 | 18.0 ms | 19.7 ms |
| T3 (20 MHz) | 10 | 18.8 ms | 22.9 ms |
| T5 (2×2) | 10 | 16.1 ms | 18.8 ms |
| T4 (DRX) | 10 | 40.9 ms | 62.9 ms |
| F2 (FDD 20 MHz) | 10 | 20.0 ms | 29.9 ms |
| T1 (22 Nov) | 20 | 45.9 ms | 65.6 ms |
| F1 (22 Nov) | 20 | 61.6 ms | 86.6 ms |

</div>

DRX costs latency, as it should: a ping that arrives while the UE sleeps waits for the next on-duration. From process start to a PDU session takes 1.18 s on T1. Of that, 0.55 s is finding the SSB, 0.07 s SIB1, 0.07 s RRC setup, 0.35 s registration and 0.15 s the PDU session. On F1 the whole attach takes 2.08 s, because the FDD search raster is wider and finding the SSB alone takes 1.48 s.

### Through a fading channel

A clean ZeroMQ link is kinder than any radio, so we added `ferrite-chanem`. It sits on the ZeroMQ link and applies 3GPP fading (TDL-A/B/C, EPA/EVA/ETU) with Doppler, propagation delay, a UE oscillator error and noise. Eight named scenarios map a UE speed and environment onto each cell's carrier. They range from `ideal` (the emulator in the path with the channel off) to `cell-edge` (TDL-A, 2 ppm, 3 µs, 5 dB SNR).

The full matrix, every cell × every scenario, 10 pings per run (2026-11-16):

<div class="table-wrap">

| | Result |
|---|---|
| Runs | 88 (11 cells × 8 scenarios) |
| Attached and pinged | 82 |
| Pings answered | **806 / 820** (72 runs 10 / 10) |
| `ideal` and `static`, every cell | pass, zero downlink TB failures |

</div>

The matrix was more useful for what failed than for what passed:

<div class="table-wrap">

| What failed | Cause | Now |
|---|---|---|
| 6 runs hung after sync | the emulator let the uplink run ahead of the gNB's downlink, and the gNB's single I/O thread blocked on a full buffer | fixed in the emulator: uplink at most 5 ms ahead |
| 18 drift checks off by 0.2–0.7 ppm (vehicular, dispersive) | the UE's timing loop read the timing wander of fading multipath as clock drift | fixed: all reruns within 0.02 ppm |
| 2×2 under fading: 33 of 108 TBs lost (indoor) | the receiver trusted antenna 0 and DM-RS port 0 alone, and dropped two-layer PDSCHs whenever that path faded | fixed: **75 / 1** indoor, T8 pedestrian **76 / 0** |
| 10 runs lost 1–3 pings | cell-edge at 5 dB, and 2×2 fading slowed to 0.17–0.3× real time | open: link margin |

</div>

Per-channel detail from the run before the full matrix (2026-11-15: 1 ppm clock error, 500 ns delay, 25 dB SNR both ways):

<div class="table-wrap">

| Cell | Channel | Ping | UE DL TBs ok / lost | gNB PUSCH ok / lost |
|---|---|---|---|---|
| T1 | TDL-A 30 ns, 5 Hz | 20 / 20 | 182 / 5 | 153 / 10 |
| T1 | EPA, 5 Hz | 20 / 20 | 178 / 15 | 129 / 11 |
| T1 | TDL-C 300 ns, 10 Hz | 20 / 20 | 155 / 15 | 117 / 54 |
| T5 | ideal 2×2 | 20 / 20 | 182 / 2 (61 two-layer) | – |
| T5 | TDL-A 30 ns, 5 Hz, 2×2 | 20 / 20 | 119 / 14 (59 two-layer) | – |

</div>

TDL-C at 300 ns has taps out to 2.6 µs, past the 2.3 µs cyclic prefix at 30 kHz, and the resulting inter-symbol interference shows in the uplink. The UE's clock tracking holds through all of it. With an injected 1 ppm oscillator error, the UE measured +0.99 to +1.03 ppm of drift. Its uplink frequency pre-compensation brought the gNB's measured uplink CFO to a mean of 0 Hz, spread ±4 Hz.

## Ferrite in the ISAC experiments

Our ISAC work puts the gNB, a ray-traced channel (Sionna RT) and the UEs in one **twin**, connected over Open Fronthaul, so sensing and communication can be measured in the same scene. Ferrite is the twin's UE, and it does two jobs there.

**The communications UE.** The twin's cell has two sites, each a 4T4R radio unit, and Ferrite runs with four receive antennas. That needed more than the lab cells did: rank 3–4 CSI on the Type I codebook, a four-layer MMSE PDSCH receiver, limited-buffer rate matching, TCI states, and a UE capability that advertises the layers. Without that capability, OCUDU schedules a single layer.

<div class="table-wrap">

| Scene (2026-12-05) | Rank | MCS | DL throughput | DL BLER |
|---|---|---|---|---|
| line of sight, single polarisation | 1 | 26 | ~64 Mbit/s | 0 % |
| cross-polarised panels, five metal walls | **4** | 23–24 | **153–186 Mbit/s** | 3–8 % |

</div>

The first scene can't support more than one layer, and the UE said so correctly: its rank search scored spectral efficiencies of 14.9 / 12.1 / 6.7 / 5.1 per RB for ranks 1–4. The cross-polarised scene supports four, and Ferrite received four layers end to end. The UCI it sent arrived bit-identical at the gNB.

The twin found receiver bugs the emulator hadn't. The two sites sit at different distances, so one site's PDSCH arrives a sample or two off the UE's timing. Summed coherently across the band, the DM-RS check then scored it 0.22, below its 0.3 threshold, so every PDSCH from that site was dropped: 65 % NACKs at the gNB. Multipath echoes fooled the CSI noise estimate into reading 8.5 dB SNR on a strong channel. And a cross-polarised SSB that antenna 0 missed caused a radio link failure, because tracking listened on that one antenna. Each fix moved a measurement from one antenna, or one sum across the band, to every antenna, or each RB.

**A bistatic sensing receiver.** A connected UE already demodulates the tracking reference signal (TRS) for its CSI measurements. Ferrite's sensing tap takes those resource elements from every receive antenna, stamps them with the UE's timing steps, CFO correction, AGC gain and position, and publishes them over ZeroMQ, to a recording, or into shared memory. The sensing processor that turns the gNB's own receive taps into range-Doppler maps can then use the UE as one more receiver. The tap is off the real-time path: the PHY only tries to send.

## Over the air

On the radio side, Ferrite has a SoapySDR backend, AGC, uplink power control, and timed transmission on the device clock. SIB1 decoded over the air back in July. On today's bench, a LimeSDR XTRX at n78 (3.39 GHz, 15.36 MS/s), the receive stream, timed transmission and cell search all run, and the RX-to-TX offset measures 68 samples in each of six runs. Ferrite hasn't attached over the air yet, for a reason on the other side of the link: our OCUDU build has only UHD and ZeroMQ radios, and the bench has no USRP. A LimeSDR-Micro behind a SoapySDR-to-UHD bridge is the next thing to try. Once Ferrite attaches, the same matrix runs with `--radio sdr`, and the bar is a 10-minute ping at under 1 % loss.

## What's next

- **HARQ soft combining per code block.** Large multi-block TBs whose first transmission is lost can't recover today. The twin's four-layer runs show it.
- Four layers through the core in the lab. A first T9 run (four gNB antennas, four UE receive ports, no core yet) gave 385 four-layer TBs with no failures on a direct link, and 100 TBs, also with none lost, under EPA fading at 20 dB.
- Per-site CSI in the gNB.
- Throughput and per-UE CPU in the lab matrix. We haven't measured either yet.
- PUSCH frequency hopping, PT-RS, double-symbol DM-RS and UCI-only PUSCH. OCUDU doesn't schedule these yet, but other gNBs do.
- Over the air, then the whole matrix again over the air.

Ferrite started on 8 July with cell search. On 10 July it sent its first ping and on 13 July it kept up with 500 µs slots in real time. It was rebuilt as a layered UE in mid-November, and on 5 December it received four layers in the twin. If you test gNBs, we'd like to hear what it breaks on yours.
