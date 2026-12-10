---
topic: wireless
title: "Ferrite: a 5G UE in Rust, from the 3GPP specifications"
description: "Ferrite is a new 5G NR standalone UE in Rust. It attaches to an OCUDU gNB on 11 cell configurations and operates through emulated fading channels. In our ISAC tests, it received four MIMO layers and it was also a bistatic sensing receiver."
author: Dan Mihai Dumitriu
date: 2026-12-10
tags: [Ferrite, 5G NR, UE, Rust, OCUDU, ISAC]
draft: true
---

We test our 5G network software with emulated radio channels. These tests include our work on integrated sensing and communication (ISAC). For these tests, we must have a software UE.

The usual open-source software UE is srsUE. srsUE is out of date, and it gets almost no maintenance. Thus, we decided to write a new UE from the start.

**Ferrite** is a 5G NR standalone UE in Rust. We wrote it from the 3GPP specifications: TS 38.211–214, TS 38.321–323, TS 38.331 and TS 24.501. Ferrite does not use code from srsRAN, OpenAirInterface or OCUDU. We used these projects only to compare behaviour, and OCUDU is the gNB in our tests.

Ferrite does the full attach procedure. The steps are cell search, random access, RRC setup, 5G-AKA, NAS and AS security, registration and a PDU session. Then Ferrite sends and receives IP traffic through the 5G core in real time.

Ferrite is the UE in our ISAC tests. In the ray-traced twin, it received four-layer downlink MIMO from a cell with two sites. Ferrite can also record the reference signals that it receives. Thus, a connected UE is also a bistatic radar receiver. The code is at [pvnis/ferrite-ue](https://github.com/pvnis/ferrite-ue), with the Apache-2.0 license.

<div class="stats">
  <div class="stat"><b>11</b><span>cell configurations that attach and pass the ping test: TDD n78 and n48 (CBRS), FDD n3, 10 MHz and 20 MHz</span></div>
  <div class="stat"><b>806 / 820</b><span>pings that got a reply, in 88 runs of cells × fading channels</span></div>
  <div class="stat"><b>186 Mbit/s</b><span>four-layer downlink in the ISAC twin, with 3–8 % BLER</span></div>
  <div class="stat"><b>5 months</b><span>from the first commit to four layers: 77k lines of Rust and 545 tests that pass</span></div>
</div>

## The UE gets the cell configuration from the cell

We used one rule: you do not give the UE the cell configuration. You give Ferrite only a radio endpoint, a sample rate and a carrier frequency. Ferrite gets all other data from the cell:

- The band and the duplex mode come from the ARFCN.
- The TDD pattern, with a second pattern if there is one, and the timing tables come from SIB1.
- All dedicated settings come from the RRC messages. These include the k1/k2 lists, the DCI field sizes, the PUCCH, SR and CSI resources, CSI-RS, CORESET#1, DRX, bandwidth parts, power control and the UCI-on-PUSCH offsets.

This rule is important. A UE that reads its configuration from a file operates correctly only with the configuration that it was written for. A UE that decodes the configuration from the cell must operate correctly with each new gNB setting. Thus, each new setting is a new test.

We found most of the bugs in this post in this way. Each lab cell changes one setting, and these cells found bugs that the baseline cell did not show. For example, the uplink-heavy and the downlink-heavy TDD patterns showed errors in how Ferrite put HARQ acknowledgements on PUSCH. Also, an SRS configuration changed the size of a DCI, and registration failed.

## The design

Ferrite is a set of small Rust crates. The crates have the same layers as the specifications, and each layer uses only the layers below it. The PHY and the MAC exchange only FAPI-style messages. Thus, the MAC and the RRC do not link to the DSP code. The layers above the radio crate do not know if the samples come from ZeroMQ, a file or an SDR.

<figure class="diagram">
<svg viewBox="0 0 720 470" role="img" aria-labelledby="fe-title">
  <title id="fe-title">The Ferrite UE stack. NAS, RRC, PDCP and RLC are at the top. Below them are MAC, the FAPI message interface, the L1 slot engine, the DSP crate and the radio transport. The radio connects to an OCUDU gNB in one of three ways: direct ZeroMQ, the ferrite-chanem fading emulator, or the ray-traced ISAC twin on Open Fronthaul. The gNB connects to the 5G core. A sensing tap in L1 sends reference-signal records to the ISAC sensing processor.</title>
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
  <text class="dg-s" x="215" y="372" text-anchor="middle">the UE decodes all cell settings</text>
  <text class="dg-s" x="215" y="388" text-anchor="middle">from MIB, SIB1 and RRC.</text>
  <text class="dg-s" x="215" y="404" text-anchor="middle">You give it only an endpoint,</text>
  <text class="dg-s" x="215" y="420" text-anchor="middle">a sample rate and a carrier.</text>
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
  <text class="dg-s" x="577" y="178" text-anchor="middle">no changes for comms</text>
  <line class="dg-line" x1="577" y1="140" x2="577" y2="102" marker-end="url(#ah-fe)" marker-start="url(#ah-fe)"/>
  <rect class="dg-box" x="482" y="52" width="190" height="48" rx="6"/>
  <text class="dg-t" x="577" y="73" text-anchor="middle">5G core</text>
  <text class="dg-s" x="577" y="90" text-anchor="middle">AMF · SMF · UPF</text>
  <polyline class="dg-line" points="394,240 430,240 430,430 560,430" style="stroke-dasharray:5 4" marker-end="url(#ah-fe)"/>
  <rect class="dg-box" x="562" y="414" width="140" height="34" rx="6"/>
  <text class="dg-s" x="632" y="435" text-anchor="middle">sensing processor</text>
  <text class="dg-s" x="496" y="446" text-anchor="middle">TRS / CSI-RS taps</text>
</svg>
<figcaption>The UE is one process. Each layer uses only the layers below it. The same binary operates with a gNB on a direct ZeroMQ link, through our fading emulator, or in the ray-traced ISAC twin. The dashed line is the sensing tap. With the tap, a connected UE is also a bistatic radar receiver.</figcaption>
</figure>

The L1 has a small number of threads, and they use one slot clock:

- A **radio** thread keeps a buffer of samples for each receive antenna.
- The **timeline** thread controls the slot clock. In each slot, it tracks the timing and the frequency, and it monitors the PDCCH. It sends PDSCH jobs to the worker thread. It also runs the full MAC, RLC, PDCP, RRC and NAS stack in the same thread.
- The **PDSCH worker** thread does the channel estimation, the MMSE demapping and the LDPC decoding. It also does HARQ soft combining.
- The **tx-build** thread changes the uplink requests from the MAC into samples at exact sample positions. The **serve** thread sends these samples to the radio. With ZeroMQ, the serve thread operates in lockstep with the gNB. With an SDR, it sends timed bursts on the device clock.

At 30 kHz subcarrier spacing, a slot is 500 µs. All of these threads operate in real time.

We also did two things to make the results easier to trust.

First, each protocol state machine is a **transition table**. Each rule `(state, event) → state` gives the 3GPP clause that it implements. If an event causes a transition that is not in the table, Ferrite refuses the transition and counts it. Ferrite does not stop. When we wrote the tables, we found and repaired a number of bugs. Random inputs drive the RRC, and these inputs must not cause a transition that is not in the table. The random access procedure has Kani proofs on the real code. One proof shows this: from each state that satisfies the random access invariant, one random input keeps the invariant true. A Quint model checks how the layers operate together.

Second, each run of `lab.sh` writes a **Wireshark capture**. The capture shows MAC, RLC, PDCP, RRC and NAS in plain text. The Wireshark dissectors must not find an error in the capture. Other engineers wrote these dissectors, so they are an independent check. The first capture showed that the uplink MAC control elements were in the wrong sequence.

## Test results: the lab cells

Each configuration below is an OCUDU gNB configuration. Each test runs with our 5G core on ZeroMQ, with the command `scripts/lab.sh <id>`. A run passes when these conditions are true:

- The UE completes the attach procedure.
- Each test stage that applies to the cell passes.
- Each ping through the 5G core gets a reply.

<div class="table-wrap">

| Cell | Band | Duplex, SCS | Bandwidth | What the cell tests |
|---|---|---|---|---|
| T1 | n78 | TDD 30 kHz, 5 ms | 10 MHz | baseline: SRS, SIB2, measurement reports, inactivity release, paging |
| T2 | n78 | TDD 30 kHz, DDDSU | 10 MHz | 2.5 ms period, PUCCH format 3 |
| T3 | n78 | TDD 30 kHz | 20 MHz | wide BWP, DFT-s-OFDM uplink |
| T4 | n78 | TDD 30 kHz | 10 MHz | connected-mode DRX |
| T5 | n78 | TDD 30 kHz | 10 MHz | 2×2 MIMO, two layers, RI and PMI reports |
| T6, T7 | n78 | TDD 30 kHz | 10 MHz | uplink-heavy and downlink-heavy patterns, multi-bit HARQ-ACK |
| T8 | n78 | TDD 30 kHz | 10 MHz | four gNB antennas to two UE antennas: 4-port CSI-RS, Type I codebook |
| C1 | n48 (CBRS) | TDD 30 kHz | 10 MHz | uplink symbols in the special slot |
| C2 | n48 (CBRS) | TDD 30 kHz, two patterns | 20 MHz | `pattern2`, full-width PUCCH |
| F1, F2 | n3 | FDD 15 kHz | 10 MHz, 20 MHz | FDD, long PRACH, NEA2 and NIA2 ciphering |

</div>

The test stages also include procedures that a phone does automatically. These are:

- release to idle mode, then a service request
- paging
- RRC re-establishment after a radio link failure that the test causes
- radio link monitoring with T310 and N311
- periodic registration
- DRX sleep
- deregistration when the UE stops.

The table below shows ping times from recent single runs, without the emulator. The UE sends one ICMP ping each second to the UPF, and each ping got a reply. These values are for lockstep ZeroMQ in the lab. They are not radio latency. The 20-ping runs on 22 November were slower than the 10-ping runs one week before. We do not know the cause yet.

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

DRX increases the latency, as we expected. When a ping arrives during DRX sleep, the ping must wait for the next on-duration.

On T1, the time from the process start to the PDU session is 1.18 s:

- SSB search: 0.55 s
- SIB1: 0.07 s
- RRC setup: 0.07 s
- registration: 0.35 s
- PDU session: 0.15 s.

On F1, the full attach procedure takes 2.08 s. The FDD search raster is wider, thus the SSB search alone takes 1.48 s.

### Tests with a fading channel

A ZeroMQ link has no noise and no fading, so it is easier than a radio link. Thus, we wrote `ferrite-chanem`. This emulator is on the ZeroMQ link between the gNB and the UE. It applies 3GPP fading models (TDL-A/B/C, EPA/EVA/ETU) with Doppler. It also adds a propagation delay, a UE oscillator error and noise.

The emulator has eight named scenarios. Each scenario sets a UE speed and an environment, and the emulator calculates the Doppler for the carrier of the cell. The scenario `ideal` puts the emulator in the path, but it does not change the signal. The scenario `cell-edge` is the most difficult: TDL-A, 2 ppm, 3 µs and 5 dB SNR.

On 16 November, we ran each cell in each scenario, with 10 pings in each run:

<div class="table-wrap">

| | Result |
|---|---|
| Runs | 88 (11 cells × 8 scenarios) |
| Runs that attached and sent pings | 82 |
| Pings that got a reply | **806 / 820** (72 runs with 10 / 10) |
| `ideal` and `static`, all cells | pass, with zero downlink TB failures |

</div>

The failures gave us more data than the passes:

<div class="table-wrap">

| Failure | Cause | Status |
|---|---|---|
| 6 runs stopped after sync | The emulator sent the uplink too far before the gNB downlink. The gNB has one I/O thread, and this thread stopped on a full buffer. | Repaired in the emulator: the uplink is now a maximum of 5 ms before the downlink. |
| 18 drift checks with an error of 0.2–0.7 ppm (vehicular, dispersive) | The UE timing loop read the timing changes from multipath fading as clock drift. | Repaired: in all new runs, the error is less than 0.02 ppm. |
| 2×2 with fading: 33 of 108 TBs lost (indoor) | The receiver used only antenna 0 and DM-RS port 0. When that path faded, the receiver ignored the two-layer PDSCHs. | Repaired: indoor **75 / 1**, T8 pedestrian **76 / 0**. |
| 10 runs lost 1–3 pings | cell-edge at 5 dB, and 2×2 fading at 0.17–0.3× real time | Open: link margin. |

</div>

The table below shows the results for each channel from the run before the full set (15 November). The settings were 1 ppm clock error, 500 ns delay, and 25 dB SNR in the two directions.

<div class="table-wrap">

| Cell | Channel | Ping | UE DL TBs ok / lost | gNB PUSCH ok / lost |
|---|---|---|---|---|
| T1 | TDL-A 30 ns, 5 Hz | 20 / 20 | 182 / 5 | 153 / 10 |
| T1 | EPA, 5 Hz | 20 / 20 | 178 / 15 | 129 / 11 |
| T1 | TDL-C 300 ns, 10 Hz | 20 / 20 | 155 / 15 | 117 / 54 |
| T5 | ideal 2×2 | 20 / 20 | 182 / 2 (61 two-layer) | – |
| T5 | TDL-A 30 ns, 5 Hz, 2×2 | 20 / 20 | 119 / 14 (59 two-layer) | – |

</div>

TDL-C at 300 ns has taps to 2.6 µs. The cyclic prefix at 30 kHz is only 2.3 µs. Thus, the late taps cause inter-symbol interference, and the uplink results show it.

The clock tracking of the UE stayed correct in all of these tests. With an oscillator error of 1 ppm, the UE measured a drift of +0.99 to +1.03 ppm. The UE also corrects its uplink frequency before it transmits. With this correction, the mean uplink CFO at the gNB was 0 Hz, with a spread of ±4 Hz.

## Ferrite in the ISAC tests

In our ISAC work, the gNB, a ray-traced channel (Sionna RT) and the UEs are in one **twin**. The parts of the twin connect with Open Fronthaul. Thus, we can measure sensing and communication in the same scene. Ferrite is the UE in the twin, and it has two functions there.

**The communication UE.** The cell in the twin has two sites, and each site has a 4T4R radio unit. Ferrite operates with four receive antennas. For this, Ferrite needed more functions than the lab cells needed:

- rank 3–4 CSI on the Type I codebook
- a four-layer MMSE PDSCH receiver
- limited-buffer rate matching
- TCI states
- a UE capability that tells the gNB how many layers the UE can receive. Without this capability, OCUDU sends only one layer.

<div class="table-wrap">

| Scene (5 December) | Rank | MCS | DL throughput | DL BLER |
|---|---|---|---|---|
| line of sight, one polarisation | 1 | 26 | approximately 64 Mbit/s | 0 % |
| cross-polarised panels, five metal walls | **4** | 23–24 | **153–186 Mbit/s** | 3–8 % |

</div>

The first scene supports only one layer, and the UE reported this correctly. For ranks 1–4, its rank search calculated spectral efficiencies of 14.9, 12.1, 6.7 and 5.1 per RB. The cross-polarised scene supports four layers, and Ferrite received four layers from end to end. The UCI from Ferrite arrived at the gNB with each bit correct.

The twin found receiver bugs that the emulator did not find:

- The two sites are at different distances from the UE. Thus, the PDSCH from one site arrives one or two samples off the UE timing. The DM-RS check added the PRBs coherently across the band, and it gave this PDSCH a score of 0.22. The threshold is 0.3, so the UE ignored all PDSCHs from that site. The result was 65 % NACKs at the gNB.
- Multipath echoes caused an incorrect CSI noise estimate. On a strong channel, the estimate was only 8.5 dB SNR.
- The UE tracked the SSB on antenna 0 only. Antenna 0 did not receive a cross-polarised SSB, and a radio link failure occurred.

Each repair changed a measurement from one antenna to all antennas, or from one sum across the band to one value for each RB.

**A bistatic sensing receiver.** A connected UE demodulates the tracking reference signal (TRS) for its CSI measurements. The Ferrite sensing tap copies these resource elements from each receive antenna. It adds the UE timing steps, the CFO correction, the AGC gain and the UE position. Then it sends these records on ZeroMQ, to a file or to shared memory.

The sensing processor makes range-Doppler maps from the receive taps of the gNB. With these records, the sensing processor can also use the UE as one more receiver. The tap does not delay the real-time path, because the PHY only tries to send each record.

## Over the air

Ferrite has a SoapySDR backend, AGC, uplink power control and timed transmission on the device clock. Ferrite decoded SIB1 over the air in July.

Our current bench uses a LimeSDR XTRX at n78 (3.39 GHz, 15.36 MS/s). On this bench, the receive stream, timed transmission and cell search operate correctly. The RX-to-TX offset was 68 samples in each of six runs.

Ferrite did not attach over the air yet. The cause is on the gNB side. Our OCUDU build has only UHD and ZeroMQ radios, and the bench has no USRP. Our next test is a LimeSDR-Micro with a SoapySDR-to-UHD bridge. When Ferrite attaches, we will run the same tests with `--radio sdr`. The pass condition is a 10-minute ping with less than 1 % loss.

## Next steps

- **HARQ soft combining for each code block.** At this time, Ferrite cannot recover a large TB with many code blocks if the first transmission is lost. The four-layer runs in the twin show this problem.
- **Four layers through the 5G core in the lab.** In a first T9 run, there were four gNB antennas, four UE receive ports and no 5G core. On a direct link, Ferrite decoded 385 four-layer TBs with no failures. With EPA fading at 20 dB, it decoded 100 TBs with no failures.
- **CSI for each site in the gNB.**
- **Throughput and CPU usage for each UE.** We did not measure these values yet.
- **PUSCH frequency hopping, PT-RS, double-symbol DM-RS and UCI-only PUSCH.** OCUDU does not use these functions yet, but other gNBs use them.
- **Tests over the air,** then all of the lab tests again over the air.

The first Ferrite commit was on 8 July, with cell search. On 10 July, Ferrite sent its first ping. On 13 July, it operated in real time with 500 µs slots. In November, we changed Ferrite into a UE with separate layers. On 5 December, Ferrite received four layers in the twin.

If you test gNBs, please tell us what Ferrite finds in your gNB.
