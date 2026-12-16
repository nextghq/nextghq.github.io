---
topic: wireless
title: "Sensing with 5G, part 2: one cell, many radios, and the whole downlink as the reference"
description: "Our approach to ISAC in OCUDU. The radio units of one cell take turns as illuminator and listener, the sensor uses each transmitted resource element as its reference, a RIC controls where the network looks, and a connected UE can sense too."
author: Dan Mihai Dumitriu
date: 2026-12-16
series: "Sensing with 5G"
tags: [ISAC, 5G, OCUDU, O-RAN, sensing, multi-TRP, Ferrite]
---

[Part 1](/blog/isac-part-1-background/) gave the background: the sensing geometries, and the 5G reference signals that a sensing receiver can use. This post describes the approach that we use at NextG. We build it in [OCUDU](https://ocudu.org/), the open-source 5G RAN, on commercial O-RAN radio units.

Three features set the approach apart:

1. **One cell, rotating illuminators.** The radio units of one cell take turns. One radio unit transmits, and the others listen to its echoes. The UE stays on the same cell during the rotation.
2. **The whole downlink as the reference.** The DU knows each resource element that it transmits. The sensor uses all of them, not only the reference signals.
3. **Controlled illumination.** A RIC application points the sensing signals at the areas of interest, and it changes the rotation at run time.

A connected UE can also be a sensor. We show this with Ferrite, our own 5G UE.

The detection algorithms stay simple: range-Doppler processing and CFAR. The new parts are in the network, not in the detector.

## The problem with the standard geometries

Part 1 showed three geometries. Each one has a cost in a real network:

- **Monostatic** sensing needs full duplex: the radio unit must receive weak echoes while it transmits at full power. Commercial radio units cannot do this.
- **Bistatic between two cells** (3GPP calls this TRP-to-TRP) needs a receiving cell. In a synchronized TDD network, all cells transmit downlink at the same time. To listen, a cell must stop its own downlink, so it loses capacity. Its neighbours also interfere with the echo.
- **Passive listeners** are dedicated receivers. They do not cost capacity, but they are extra hardware, and a classic passive radar must rebuild the transmitted signal before it can measure echoes.

We tried the cell-to-cell geometry first, and we stopped. It does not work well without a capacity cost or interference cancellation. Our approach keeps the bistatic geometry, but it moves the transmitter and the receivers into one cell.

## One cell on several radio units

We changed OCUDU so that one cell can use several radio units as transmission and reception points (TRPs). The radio units share these items:

- **Common signals.** All radio units send the SSB, SIB1 and paging. For the UE, it is one cell with one PCI.
- **A TRS for each radio unit.** Each radio unit sends its own TRS. The UE uses it to track that radio unit.
- **A TCI state for each radio unit.** The gNB gives the UE one TCI state for each radio unit. Each DCI tells the UE which TCI state, and thus which radio unit, sends that PDSCH.

Thus the downlink can move from one radio unit to another, burst by burst. The UE does not do a handover, and the gNB does not send an RRC reconfiguration. These are standard 3GPP procedures: TCI states, and the TCI field in DCI format 1_1. A commercial phone already supports them.

### The rotation

In each downlink burst, one radio unit transmits. It is the illuminator. The other radio units of the cell receive during the same burst. The roles change only at the boundary from uplink to downlink, where each TDD radio unit switches between transmit and receive anyway.

<figure class="diagram">
<svg viewBox="0 0 720 330" role="img" aria-labelledby="rot-title">
  <title id="rot-title">Left: one cell with four radio units at the corners of the area. RU1 transmits. Its signal goes to the UE and to a target. The echo from the target goes to RU2, RU3 and RU4, which listen. Right: the roles during four TDD periods. In each period, one radio unit transmits in the downlink slots and the other three listen. All four receive the uplink from the UEs. The roles change at the boundary from uplink to downlink.</title>
  <defs>
    <marker id="ah-rot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-arrow"/></marker>
  </defs>
  <style>.r-tx{fill:var(--accent)}.r-rx{fill:var(--accent-soft);stroke:var(--accent);stroke-width:1}.r-ul{fill:var(--faint);opacity:.45}.r-gp{fill:none;stroke:var(--rule);stroke-width:1}.r-site{fill:var(--accent-soft);stroke:var(--accent);stroke-width:1.6}.r-on{fill:var(--accent);stroke:var(--accent);stroke-width:1.6}.r-tgt{fill:var(--signal)}.r-ue{fill:var(--surface);stroke:var(--muted);stroke-width:1.4}</style>
  <rect class="dg-zone" x="5" y="20" width="330" height="270" rx="8"/>
  <rect class="dg-zone" x="345" y="20" width="370" height="270" rx="8"/>
  <text class="dg-z" x="19" y="40">one cell, four radio units</text>
  <polygon class="r-on" points="48,262 60,228 72,262"/>
  <text class="dg-s" x="60" y="278" text-anchor="middle">RU1 · transmits</text>
  <polygon class="r-site" points="268,262 280,228 292,262"/>
  <text class="dg-s" x="280" y="278" text-anchor="middle">RU2 · listens</text>
  <polygon class="r-site" points="268,104 280,70 292,104"/>
  <text class="dg-s" x="280" y="62" text-anchor="middle">RU3 · listens</text>
  <polygon class="r-site" points="48,104 60,70 72,104"/>
  <text class="dg-s" x="60" y="62" text-anchor="middle">RU4 · listens</text>
  <circle class="r-tgt" cx="190" cy="150" r="7"/>
  <text class="dg-s" x="190" y="135" text-anchor="middle">target</text>
  <rect class="r-ue" x="128" y="224" width="12" height="20" rx="2"/>
  <text class="dg-s" x="148" y="240">UE</text>
  <line class="dg-line" x1="68" y1="232" x2="182" y2="155" marker-end="url(#ah-rot)"/>
  <line class="dg-line" x1="76" y1="250" x2="124" y2="238" style="stroke:var(--accent)" marker-end="url(#ah-rot)"/>
  <line class="dg-line" x1="196" y1="157" x2="272" y2="228" style="stroke-dasharray:5 4" marker-end="url(#ah-rot)"/>
  <line class="dg-line" x1="197" y1="144" x2="272" y2="106" style="stroke-dasharray:5 4" marker-end="url(#ah-rot)"/>
  <line class="dg-line" x1="182" y1="146" x2="70" y2="106" style="stroke-dasharray:5 4" marker-end="url(#ah-rot)"/>
  <text class="dg-z" x="359" y="40">roles in four TDD periods (DDDSU)</text>
  <text class="dg-t" x="362" y="83">RU1</text>
  <text class="dg-t" x="362" y="117">RU2</text>
  <text class="dg-t" x="362" y="151">RU3</text>
  <text class="dg-t" x="362" y="185">RU4</text>
  <rect class="r-tx" x="400" y="70" width="45" height="18" rx="2"/><rect class="r-gp" x="447" y="70" width="13" height="18" rx="2"/><rect class="r-ul" x="462" y="70" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="400" y="104" width="45" height="18" rx="2"/><rect class="r-gp" x="447" y="104" width="13" height="18" rx="2"/><rect class="r-ul" x="462" y="104" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="400" y="138" width="45" height="18" rx="2"/><rect class="r-gp" x="447" y="138" width="13" height="18" rx="2"/><rect class="r-ul" x="462" y="138" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="400" y="172" width="45" height="18" rx="2"/><rect class="r-gp" x="447" y="172" width="13" height="18" rx="2"/><rect class="r-ul" x="462" y="172" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="480" y="70" width="45" height="18" rx="2"/><rect class="r-gp" x="527" y="70" width="13" height="18" rx="2"/><rect class="r-ul" x="542" y="70" width="13" height="18" rx="2"/>
  <rect class="r-tx" x="480" y="104" width="45" height="18" rx="2"/><rect class="r-gp" x="527" y="104" width="13" height="18" rx="2"/><rect class="r-ul" x="542" y="104" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="480" y="138" width="45" height="18" rx="2"/><rect class="r-gp" x="527" y="138" width="13" height="18" rx="2"/><rect class="r-ul" x="542" y="138" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="480" y="172" width="45" height="18" rx="2"/><rect class="r-gp" x="527" y="172" width="13" height="18" rx="2"/><rect class="r-ul" x="542" y="172" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="560" y="70" width="45" height="18" rx="2"/><rect class="r-gp" x="607" y="70" width="13" height="18" rx="2"/><rect class="r-ul" x="622" y="70" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="560" y="104" width="45" height="18" rx="2"/><rect class="r-gp" x="607" y="104" width="13" height="18" rx="2"/><rect class="r-ul" x="622" y="104" width="13" height="18" rx="2"/>
  <rect class="r-tx" x="560" y="138" width="45" height="18" rx="2"/><rect class="r-gp" x="607" y="138" width="13" height="18" rx="2"/><rect class="r-ul" x="622" y="138" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="560" y="172" width="45" height="18" rx="2"/><rect class="r-gp" x="607" y="172" width="13" height="18" rx="2"/><rect class="r-ul" x="622" y="172" width="13" height="18" rx="2"/>
  <rect class="r-rx" x="640" y="70" width="45" height="18" rx="2"/><rect class="r-gp" x="687" y="70" width="13" height="18" rx="2"/><rect class="r-ul" x="702" y="70" width="8" height="18" rx="2"/>
  <rect class="r-rx" x="640" y="104" width="45" height="18" rx="2"/><rect class="r-gp" x="687" y="104" width="13" height="18" rx="2"/><rect class="r-ul" x="702" y="104" width="8" height="18" rx="2"/>
  <rect class="r-rx" x="640" y="138" width="45" height="18" rx="2"/><rect class="r-gp" x="687" y="138" width="13" height="18" rx="2"/><rect class="r-ul" x="702" y="138" width="8" height="18" rx="2"/>
  <rect class="r-tx" x="640" y="172" width="45" height="18" rx="2"/><rect class="r-gp" x="687" y="172" width="13" height="18" rx="2"/><rect class="r-ul" x="702" y="172" width="8" height="18" rx="2"/>
  <text class="dg-s" x="437" y="210" text-anchor="middle">period 1</text>
  <text class="dg-s" x="517" y="210" text-anchor="middle">period 2</text>
  <text class="dg-s" x="597" y="210" text-anchor="middle">period 3</text>
  <text class="dg-s" x="675" y="210" text-anchor="middle">period 4</text>
  <line class="dg-line" x1="477.5" y1="62" x2="477.5" y2="196" style="stroke-dasharray:3 3"/>
  <text class="dg-s" x="477" y="56" text-anchor="middle">roles change: U → D</text>
  <rect class="r-tx" x="362" y="232" width="14" height="11" rx="2"/><text class="dg-s" x="382" y="242">transmits</text>
  <rect class="r-rx" x="452" y="232" width="14" height="11" rx="2"/><text class="dg-s" x="472" y="242">listens</text>
  <rect class="r-gp" x="532" y="232" width="14" height="11" rx="2"/><text class="dg-s" x="552" y="242">guard</text>
  <rect class="r-ul" x="604" y="232" width="14" height="11" rx="2"/><text class="dg-s" x="624" y="242">uplink</text>
  <text class="dg-s" x="530" y="270" text-anchor="middle">each period is 2.5 ms at 30 kHz</text>
  <text class="dg-s" x="170" y="306" text-anchor="middle">the UE stays on the same cell</text>
  <text class="dg-s" x="530" y="306" text-anchor="middle">no radio unit transmits and receives at once</text>
</svg>
<figcaption>Left: in this burst, RU1 is the illuminator. It serves the UE, and the other three radio units of the cell receive the echoes. Right: the illuminator moves to the next radio unit in each TDD period. The rotation pattern is a parameter, so the RIC can make it faster, slower or uneven.</figcaption>
</figure>

This design has four useful results:

- **Many bistatic links from one cell.** Each pair of radio units is a bistatic link. With four radio units, one full rotation gives 12 transmitter-receiver pairs. Each pair gives one ellipse for the target, as in part 1.
- **No self-interference in the cell.** No radio unit transmits and receives at the same time. The other radio units of the cell are quiet in the downlink, so they do not interfere with the echo.
- **Common timing.** All radio units are on the same DU, the same fronthaul and the same PTP clock. Passive radar on separate receivers spends much effort on synchronization. Here, the network supplies it.
- **Standard UE behaviour.** The UE sees one cell with several TCI states. The rotation does not change the attachment, the registration or the PDU session.

Uplink is a separate topic. The gNB can receive the uplink on all radio units, and the UE does not know which radio units receive. The uplink does not have to follow the downlink rotation.

### The cost

The rotation is not free. At each moment, only one radio unit serves the downlink, and it is not always the best radio unit for each UE. The scheduler and link adaptation must follow the rotation: each radio unit has its own CQI report and link adaptation loop.

On 3 December 2026, we ran one OCUDU cell over the air on two commercial LiteON radio units. The downlink rotated between them. A Samsung Galaxy A15 attached and stayed connected during 60 s of full-buffer UDP downlink.

<div class="stats">
  <div class="stat"><b>346</b><span>Mbit/s median with the rotation</span></div>
  <div class="stat"><b>388</b><span>Mbit/s median on one radio unit</span></div>
  <div class="stat"><b>9.3%</b><span>NACK rate with the rotation (0.4% without)</span></div>
</div>

The phone kept its connection, with 11% less throughput. The NACK rate is the clear problem. Link adaptation does not yet follow the rotation fast enough, and we are working on it. This test also has a limit: the two radio units were 3 m apart, so it does not show yet that the phone uses a different TCI state for each radio unit. A control run with a fixed TCI codepoint is the next test.

## The whole downlink as the reference

A sensing receiver divides the received signal by the transmitted signal. Thus it must know the transmitted signal. Part 1 showed that reference signals are easy to know, but they are sparse in time or in frequency.

A classic passive radar receives the direct signal from the transmitter, demodulates it and rebuilds the transmitted waveform. Errors in this step go into the reference. In our case, the transmitter is our own DU. The DU knows each resource element that it sends, including the data.

We added a **downlink grid tap** to OCUDU. The tap records the transmitted grid of each antenna port, after precoding and before fronthaul compression. The sensor uses this grid as its reference.

- **No precoder inversion.** The sensor correlates the received signal with the real transmitted field of each port. It does not need to know the precoder. The method works for each rank and codebook, and when the precoder changes from slot to slot. In our digital twin, the sensor CPU load did not change from rank 1 to rank 4.
- **Dense in time.** Data is in each downlink slot that carries traffic. Thus the Doppler limit from part 1 moves from the TRS period (10 ms or more) to the slot (0.5 ms).
- **A limit on cancellation.** The tap is before the 9-bit block floating point compression on the fronthaul. The compression error is approximately −45 dB, and this sets a limit on how much of the direct path the sensor can remove.

### Data and reference signals are complementary

Precoding sets where the data puts its energy. The scheduler points the PDSCH at the UE, not at the target. Thus the data illuminates well where a UE is, and badly where no UE is. A twin run on 1 December 2026, with a fully loaded downlink, showed both sides of this:

- **A fast car.** A car drove at a bistatic rate of −9.6 to −8.6 m/s. This is outside the unambiguous span of the TRS, which is ±4.2 m/s for a TRS each 10 ms at 3.6 GHz. The TRS saw the car only at an incorrect, aliased rate. The data symbols found the car at its true rate in 20 of 22 coherent processing intervals (CPIs). The median errors were 0.28 m in range and 0.058 m/s in rate.
- **A person away from the UE beam.** The data symbols alone did not detect a person who stood away from the UE's beam. The TRS and CSI-RS in the same stream detected that person. In a second run, a person stood in a null of the data beam, 33 dB down. The TRS goes out on one port without precoding, so it still illuminated that person.

<div class="table-wrap">

| Reference | Where it illuminates | Density in time | Who controls it |
|---|---|---|---|
| TRS, CSI-RS | where the RIC points the beam | each 10 to 80 ms (TRS) | the sensing controller |
| PDSCH data | where the UEs are | each slot with traffic | the communications scheduler |

</div>

Thus the sensor uses both references in one stream. The TRS and CSI-RS give controlled illumination of the areas of interest. The data gives more energy, more bandwidth and dense samples in time where the communications beams cover the area.

## Listening with a commercial radio unit

A commercial O-RU is made to receive the uplink from UEs, not a downlink from a neighbour. Two conditions follow.

First, the radio unit must receive in symbols that the TDD pattern marks as downlink. Many radio units set the transmit/receive switch from the configured TDD pattern, and they ignore a request in the C-plane to receive. We check this on each radio unit before we use it as a listener.

Second, the receive window is early. The radio unit cuts its FFT windows on uplink timing, which is N<sub>TA,offset</sub> (approximately 13 µs in band n48) before the downlink frame. Its demodulator also opens each window a part of the cyclic prefix early. The cyclic prefix is only 2.34 µs, so the window holds the tail of the previous symbol.

<figure class="diagram">
<svg viewBox="0 0 720 190" role="img" aria-labelledby="win-title">
  <title id="win-title">Two downlink OFDM symbols at the illuminator's timing, each with a cyclic prefix of 2.34 microseconds and a useful part of 33.3 microseconds. The listener's FFT window opens about 14 microseconds before the useful part of symbol n. Thus about one third of the window holds the tail of symbol n minus 1, and the rest holds the cyclic prefix and most of symbol n.</title>
  <defs>
    <marker id="ah-win" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-arrow"/></marker>
  </defs>
  <style>.w-cp{fill:var(--faint);opacity:.45}.w-sym{fill:var(--surface);stroke:var(--muted);stroke-width:1.2}.w-tail{fill:var(--signal);opacity:.75}.w-cur{fill:var(--accent);opacity:.8}</style>
  <text class="dg-z" x="20" y="34">illuminator, downlink timing</text>
  <rect class="w-cp" x="40" y="44" width="19" height="30"/>
  <rect class="w-sym" x="59" y="44" width="267" height="30"/>
  <text class="dg-s" x="192" y="63" text-anchor="middle">symbol n − 1</text>
  <rect class="w-cp" x="326" y="44" width="19" height="30"/>
  <rect class="w-sym" x="345" y="44" width="267" height="30"/>
  <text class="dg-s" x="478" y="63" text-anchor="middle">symbol n</text>
  <rect class="w-cp" x="612" y="44" width="19" height="30"/>
  <rect class="w-sym" x="631" y="44" width="70" height="30" style="stroke-dasharray:3 3"/>
  <text class="dg-s" x="335" y="38" text-anchor="middle">CP</text>
  <line class="dg-line" x1="232" y1="44" x2="232" y2="150" style="stroke-dasharray:3 3"/>
  <line class="dg-line" x1="345" y1="98" x2="345" y2="150" style="stroke-dasharray:3 3"/>
  <line class="dg-line" x1="236" y1="106" x2="341" y2="106" marker-start="url(#ah-win)" marker-end="url(#ah-win)"/>
  <text class="dg-s" x="288" y="100" text-anchor="middle">≈ 14 µs early</text>
  <text class="dg-z" x="20" y="146">listener window</text>
  <text class="dg-z" x="20" y="160">uplink timing</text>
  <rect class="w-tail" x="232" y="136" width="94" height="26"/>
  <rect class="w-cur" x="326" y="136" width="173" height="26"/>
  <text class="dg-s" x="279" y="180" text-anchor="middle">tail of n − 1</text>
  <text class="dg-s" x="412" y="180" text-anchor="middle">CP and most of symbol n</text>
</svg>
<figcaption>Why a commercial radio unit is a difficult listener. It opens each receive window on uplink timing, about 13 µs early, plus part of the cyclic prefix. The cyclic prefix is only 2.34 µs, so about one third of the window holds the end of the previous symbol. Scale: 30 kHz subcarrier spacing.</figcaption>
</figure>

A simple sensor divides each subcarrier by the transmitted value of the current symbol. For this sensor, the tail of the previous symbol is interference, and this interference is proportional to the strong direct path. In a twin run with realistic timing, the simple sensor lost 6 to 9 dB of target SNR, and it found false targets at multiples of 50 Hz.

The full grid solves this problem. The DU knows both symbols, so the sensor can model the early window exactly:

1. For each transmit port, the sensor rebuilds the time signal that the window spans, from the transmitted grids of the symbol and the symbol before it.
2. It transforms the two parts separately: the part of the current symbol, and the tail of the previous symbol.
3. The channel estimator uses the two parts as two transmit ports. Its fit learns the gain and phase of the tail relative to the symbol.

The sensor needs only two constants from the radio unit: the FFT size, and the lead of the window. For each link, it subtracts the delay of the direct path from the lead. The NR phase compensation, the position of the DC subcarrier and the phase ramp of the window go into the fit, so the sensor does not need to know them.

This method uses data that only the DU has. A sensor with the reference signals alone does not know the data in the previous symbol, so it cannot remove its tail.

The cost is compute. The method doubles the transmit ports, and at first it made the processing three times slower. After optimization, a recording with two links and 6.9 s of air time takes 22 s on four CPU cores, with the same detections. Real-time processing with the early window is current work.

## Per-link sensing

The sensor, isac-sensor, runs next to each DU. It reads the tap records and makes detections for each link and each coherent processing interval (CPI):

<figure class="diagram">
<div style="background:#F5F4EF;border-radius:10px;padding:20px">
<svg style="width:100%;height:auto;display:block" viewBox="0 0 1664 560" role="img" aria-label="The per-link chain of isac-sensor: least-squares channel estimate, delay profile, direct-path calibration, clutter removal, slow-time DFT, CFAR detection, angle of arrival, then a detection record with link, bistatic range, range rate, azimuth, elevation and SNR.">
<g font-family="Inter, Arial, sans-serif" font-size="28" font-weight="600" text-anchor="middle">
<rect x="0" y="20" width="360" height="120" rx="14" fill="#0E1A2B"/><text x="180" y="72" fill="#F5F4EF">channel</text><text x="180" y="108" fill="#F5F4EF">estimate</text>
<rect x="435" y="20" width="360" height="120" rx="14" fill="#0E1A2B"/><text x="615" y="90" fill="#F5F4EF">delay profile</text>
<rect x="870" y="20" width="360" height="120" rx="14" fill="#0E1A2B"/><text x="1050" y="72" fill="#F5F4EF">direct-path</text><text x="1050" y="108" fill="#F5F4EF">calibration</text>
<rect x="1304" y="20" width="360" height="120" rx="14" fill="#0E1A2B"/><text x="1484" y="90" fill="#F5F4EF">clutter removal</text>
<rect x="0" y="260" width="360" height="120" rx="14" fill="#2E8C86"/><text x="180" y="330" fill="#FFFFFA">slow-time DFT</text>
<rect x="435" y="260" width="360" height="120" rx="14" fill="#2E8C86"/><text x="615" y="330" fill="#FFFFFA">CFAR detection</text>
<rect x="870" y="260" width="360" height="120" rx="14" fill="#2E8C86"/><text x="1050" y="330" fill="#FFFFFA">angle of arrival</text>
</g>
<rect x="1304" y="240" width="360" height="300" rx="14" fill="#F2A33A"/>
<text x="1334" y="290" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="600" fill="#0E1A2B">detection</text>
<g font-family="JetBrains Mono, Courier New, monospace" font-size="24" fill="#0E1A2B">
<text x="1334" y="340">link  illum → rx</text><text x="1334" y="378">bistatic range</text><text x="1334" y="416">range rate</text><text x="1334" y="454">azimuth · elevation</text><text x="1334" y="492">SNR · beam id</text>
</g>
<g stroke="#0E1A2B" stroke-width="4" fill="none">
<line x1="360" y1="80" x2="427" y2="80"/><line x1="795" y1="80" x2="862" y2="80"/><line x1="1230" y1="80" x2="1296" y2="80"/>
<path d="M1484 140 V200 H180 V252"/>
<line x1="360" y1="320" x2="427" y2="320"/><line x1="795" y1="320" x2="862" y2="320"/><line x1="1230" y1="320" x2="1296" y2="320"/>
</g>
<g fill="#0E1A2B">
<path d="M435 80 l-14 -9 v18 z"/><path d="M870 80 l-14 -9 v18 z"/><path d="M1304 80 l-14 -9 v18 z"/><path d="M180 260 l-9 -14 h18 z"/>
<path d="M435 320 l-14 -9 v18 z"/><path d="M870 320 l-14 -9 v18 z"/><path d="M1304 320 l-14 -9 v18 z"/>
</g>
<text x="0" y="470" font-family="Inter, Arial, sans-serif" font-size="28" fill="#0E1A2B"><tspan font-weight="600">Rust port</tspan> matches the C++ reference on 17 runs, within 12 mm</text>
<text x="0" y="520" font-family="Inter, Arial, sans-serif" font-size="28" fill="#0E1A2B"><tspan font-weight="600">Input</tspan> DU tap or ferrite-ue · shared-memory ring, ZMQ or a recording</text>
</svg>
</div>
<figcaption>The chain of isac-sensor for one link. Each detection gives the link, the bistatic range, the range rate, the angles, the SNR and the transmit beam.</figcaption>
</figure>

1. A least-squares channel estimate on the reference, and a delay profile.
2. Calibration from the direct path: it sets the delay origin and the phase of each record.
3. Removal of the static clutter.
4. A slow-time DFT across the CPI, which gives the Doppler, and CFAR detection.
5. With a receive array, the azimuth and the elevation.

These are standard radar methods. We keep them simple on purpose, because the compute cost stays low and the results are easy to explain. The sensor also has a second, parametric estimator in the manner of mD-Track, which fits the delay, Doppler and angle of each path. The sensor is in Rust. It replaced our first C++ tool, and the two gave the same detections on 17 recorded runs, within 12 mm.

## Fusion without phase lock

The sensor sends only detections to the fusion engine, Morty, never raw samples. A detection gives the bistatic range of one link: the distance from the illuminator to the target plus the distance from the target to the receiver. Thus each detection puts the target on an ellipse, with the illuminator and the receiver as foci.

<figure class="diagram">
<div style="background:#0E1A2B;border-radius:10px;padding:20px">
<svg style="width:100%;height:auto;display:block" viewBox="0 0 1100 640" role="img" aria-label="Three bistatic ellipses, each with the illuminator and one receiver as foci, cross at the target. Morty starts a track where the ellipses meet.">
<defs><clipPath id="clipm"><rect x="0" y="0" width="1100" height="640"/></clipPath></defs>
<g clip-path="url(#clipm)"><ellipse cx="545.0" cy="215.0" rx="412.7" ry="57.0" transform="rotate(-14.89 545.0 215.0)" fill="none" stroke="#2E8C86" stroke-width="4"/>
<ellipse cx="535.0" cy="410.0" rx="420.1" ry="142.0" transform="rotate(13.16 535.0 410.0)" fill="none" stroke="#F2A33A" stroke-width="4"/>
<ellipse cx="575.0" cy="330.0" rx="429.3" ry="59.7" transform="rotate(1.35 575.0 330.0)" fill="none" stroke="#8FA3BA" stroke-width="4"/></g>
<rect x="124" y="294" width="52" height="52" rx="8" fill="#F5F4EF"/>
<text x="150" y="384" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="26" font-weight="600" fill="#F5F4EF">illuminator</text>
<rect x="918" y="88" width="44" height="44" rx="8" fill="#2E8C86"/><rect x="898" y="478" width="44" height="44" rx="8" fill="#F2A33A"/><rect x="978" y="318" width="44" height="44" rx="8" fill="#8FA3BA"/>
<text x="940" y="170" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="26" fill="#C9D4E0">receiver 1</text>
<text x="920" y="560" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="26" fill="#C9D4E0">receiver 2</text>
<text x="1000" y="400" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="26" fill="#C9D4E0">receiver 3</text>
<circle cx="560" cy="270" r="16" fill="#F5F4EF"/>
<text x="560" y="240" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="26" font-weight="600" fill="#F5F4EF">target</text>
</svg>
</div>
<figcaption>Each link gives an ellipse, with the illuminator and the receiver as foci. Morty starts a track where the ellipses cross.</figcaption>
</figure>

Morty combines the detections from all links non-coherently. Non-coherent fusion does not need phase lock between radio units at different sites, which is not always available.

- **Start.** Morty starts a track where the ellipses cross. With one link, a receive array gives the angle, and Morty starts a track from a chain of detections.
- **Track.** Each track is an extended Kalman filter, with position, height and velocity.
- **Assign.** Morty assigns the detections to the tracks for each link with the Hungarian method.
- **Confirm.** A track is confirmed after 3 hits in 5 CPIs, and it can continue without detections for up to 2 s.
- **Unwrap.** The TRS sampling aliases fast range rates. Morty finds the true rate from the change of range over time.

Tracks go to a C2 operator view and, as Cursor-on-Target events, to TAK.

## A connected UE is a sensor too

The radio units are not the only receivers. A connected UE already receives a TRS from the gNB for time and frequency tracking, and it knows the TRS sequence. Thus a UE can sense with the same signal as a listener radio unit.

We cannot change the modem of a commercial phone, so we use Ferrite, our own 5G UE in Rust. Ferrite copies the TRS resource elements from the grid that it already demodulates. It sends them as tap records, out of its real-time loop. The records also carry the clock corrections, the gain and the position of the UE.

<figure class="diagram">
<div style="background:#0E1A2B;border-radius:10px;padding:20px">
<svg style="width:100%;height:auto;display:block" viewBox="0 0 1664 280" role="img" aria-label="Two sources feed the same sensing chain. A listener RU sends its grid through the O-DU tap to isac-sensor with the RU profile. A ferrite-ue sends its TRS records with a UE block of clock, gain and position data to isac-sensor with the UE profile. Both send detections to Morty.">
<g font-family="Inter, Arial, sans-serif" font-size="28" font-weight="600" text-anchor="middle">
<rect x="0" y="20" width="260" height="100" rx="14" fill="#2E8C86"/><text x="130" y="80" fill="#FFFFFA">listener RU</text>
<rect x="360" y="20" width="270" height="100" rx="14" fill="#16273D" stroke="#2C415C" stroke-width="2"/><text x="495" y="80" fill="#F5F4EF">O-DU tap</text>
<rect x="730" y="20" width="370" height="100" rx="14" fill="#16273D" stroke="#2C415C" stroke-width="2"/><text x="915" y="66" fill="#F5F4EF">isac-sensor</text><text x="915" y="100" font-size="24" font-weight="400" fill="#C9D4E0">RU profile</text>
<rect x="0" y="160" width="260" height="100" rx="14" fill="#F2A33A"/><text x="130" y="220" fill="#0E1A2B">ferrite-ue</text>
<rect x="360" y="160" width="270" height="100" rx="14" fill="#16273D" stroke="#2C415C" stroke-width="2"/><text x="495" y="206" fill="#F5F4EF">TRS records</text><text x="495" y="240" font-size="24" font-weight="400" fill="#C9D4E0">+ clock, gain, position</text>
<rect x="730" y="160" width="370" height="100" rx="14" fill="#16273D" stroke="#F2A33A" stroke-width="3"/><text x="915" y="206" fill="#F5F4EF">isac-sensor</text><text x="915" y="240" font-size="24" font-weight="400" fill="#C9D4E0">UE profile</text>
<rect x="1200" y="20" width="464" height="240" rx="14" fill="#2E8C86"/><text x="1432" y="152" font-family="Space Grotesk, Arial, sans-serif" font-size="44" font-weight="700" fill="#FFFFFA">Morty</text>
</g>
<g stroke="#C9D4E0" stroke-width="4"><line x1="260" y1="70" x2="344" y2="70"/><line x1="630" y1="70" x2="714" y2="70"/><line x1="1100" y1="70" x2="1184" y2="70"/><line x1="260" y1="210" x2="344" y2="210"/><line x1="630" y1="210" x2="714" y2="210"/><line x1="1100" y1="210" x2="1184" y2="210"/></g>
<g fill="#C9D4E0"><path d="M360 70 l-16 -10 v20 z"/><path d="M730 70 l-16 -10 v20 z"/><path d="M1200 70 l-16 -10 v20 z"/><path d="M360 210 l-16 -10 v20 z"/><path d="M730 210 l-16 -10 v20 z"/><path d="M1200 210 l-16 -10 v20 z"/></g>
</svg>
</div>
<figcaption>Two sources go into the same sensing chain. A listener radio unit sends its grid through the DU tap. Ferrite sends its TRS records with its clock, gain and position. Morty adds the UE as one more bistatic link.</figcaption>
</figure>

isac-sensor processes the UE records with a UE profile. The profile undoes the timing steps of the UE. It divides each record by the direct path, which removes the gain changes and the phase of the UE clock. It skips a record when the direct path is weak. Morty then adds the UE as one more bistatic link.

In the twin, a person walked past one listener radio unit and one static Ferrite UE with four antennas. This is one run, with one person:

<div class="stats">
  <div class="stat"><b>0.46 → 0.39 m</b><span>median position error, listener → listener + UE</span></div>
  <div class="stat"><b>0.59 → 0.45 m</b><span>90th percentile position error</span></div>
  <div class="stat"><b>0.16 → 0.12 s</b><span>time between track updates</span></div>
</div>

The velocity error (RMS) also decreased, from 0.32 m/s to 0.23 m/s. With a real 200 ppb crystal in the UE, the sensing also worked, after three fixes to the timing.

A UE is an addition to the radio units, not a replacement. It knows its reference signals, but not the full transmitted grid, so it cannot use the full-grid method. Tests with moving UEs and with no line of sight are next. In a network, the UE will send its detections over its user plane.

## Controlled illumination

A sensing network must decide where to look, and how much capacity to give to sensing. The RIC application that makes these decisions is Rick. Rick receives two inputs: the tracks from Morty, and the regions of interest from the operator, with their priorities. It controls these items in the DU:

- **The rotation pattern**: which radio unit illuminates, for how long, and in which order. A change takes effect at a known slot.
- **The TRS and CSI-RS beams**: Rick points them at the regions of interest and at the current tracks.
- **The sensing–communications trade-off**: more sensing resources give better detection and less throughput. Rick balances the two against the operator's priorities.

<figure class="diagram">
<div style="background:#0E1A2B;border-radius:10px;padding:20px">
<svg style="width:100%;height:auto;display:block" viewBox="0 0 1664 600" role="img" aria-label="Signal flow: O-RUs connect over Open Fronthaul to the OCUDU O-DU. The DU's IQ tap feeds isac-sensor, which sends detections to Morty. Morty sends track pictures to c2-view and to c2-cot, which feeds TAK, and to Rick. Rick sends the illuminator, TRP pattern and TRS beam back to the DU. The operator's regions of interest go from C2 to Rick. A connected ferrite-ue also senses the downlink and feeds isac-sensor.">
<g font-family="Space Grotesk, Arial, sans-serif" font-weight="600" text-anchor="middle">
<rect x="0" y="130" width="200" height="70" rx="10" fill="#2E8C86"/><text x="100" y="176" font-size="30" fill="#FFFFFA">O-RU</text>
<rect x="0" y="215" width="200" height="70" rx="10" fill="#2E8C86"/><text x="100" y="261" font-size="30" fill="#FFFFFA">O-RU</text>
<rect x="0" y="300" width="200" height="70" rx="10" fill="#2E8C86"/><text x="100" y="346" font-size="30" fill="#FFFFFA">O-RU</text>
<rect x="290" y="150" width="270" height="200" rx="14" fill="#16273D" stroke="#2C415C" stroke-width="2"/>
<text x="425" y="228" font-size="34" fill="#F5F4EF">OCUDU</text><text x="425" y="270" font-size="34" fill="#F5F4EF">O-DU</text>
<rect x="650" y="150" width="250" height="200" rx="14" fill="#16273D" stroke="#F2A33A" stroke-width="3"/>
<text x="775" y="228" font-size="32" fill="#F5F4EF">isac-</text><text x="775" y="270" font-size="32" fill="#F5F4EF">sensor</text>
<rect x="990" y="150" width="230" height="200" rx="14" fill="#2E8C86"/>
<text x="1105" y="262" font-size="40" fill="#FFFFFA">Morty</text>
<rect x="1330" y="120" width="334" height="110" rx="14" fill="#F5F4EF"/><text x="1497" y="188" font-size="32" fill="#0E1A2B">c2-view</text>
<rect x="1330" y="270" width="334" height="110" rx="14" fill="#F5F4EF"/><text x="1497" y="338" font-size="32" fill="#0E1A2B">c2-cot → TAK</text>
<rect x="990" y="450" width="230" height="110" rx="14" fill="#F2A33A"/><text x="1105" y="520" font-size="40" fill="#0E1A2B">Rick</text>
</g>
<g stroke="#C9D4E0" stroke-width="4" fill="none">
<line x1="200" y1="250" x2="282" y2="250"/><line x1="560" y1="250" x2="642" y2="250"/><line x1="900" y1="250" x2="982" y2="250"/>
<path d="M1220 230 L1322 178"/><path d="M1220 270 L1322 322"/>
<line x1="1105" y1="350" x2="1105" y2="442"/>
</g>
<g fill="#C9D4E0">
<path d="M290 250 l-16 -10 v20 z"/><path d="M650 250 l-16 -10 v20 z"/><path d="M990 250 l-16 -10 v20 z"/>
<path d="M1330 174 l-18 -2 l9 17 z"/><path d="M1330 326 l-18 2 l9 -17 z"/>
<path d="M1105 450 l-10 -16 h20 z"/>
</g>
<path d="M990 505 H425 V358" stroke="#F2A33A" stroke-width="5" fill="none"/>
<path d="M425 350 l-12 18 h24 z" fill="#F2A33A"/>
<path d="M1497 380 V505 H1228" stroke="#F2A33A" stroke-width="4" stroke-dasharray="12 9" fill="none"/>
<path d="M1220 505 l16 -10 v20 z" fill="#F2A33A"/>
<g font-family="JetBrains Mono, Courier New, monospace" font-size="24" fill="#C9D4E0" text-anchor="middle">
<text x="245" y="110">OFH</text><text x="605" y="110">IQ tap</text><text x="945" y="110">detections</text><text x="1275" y="100">pictures</text>
<text x="1225" y="408" text-anchor="start">track picture</text>
</g>
<g font-family="JetBrains Mono, Courier New, monospace" font-size="24" fill="#F2A33A">
<text x="440" y="550">illuminator · TRP pattern · TRS beam</text>
<text x="1290" y="550">regions</text>
</g>
<rect x="650" y="408" width="250" height="84" rx="14" fill="#16273D" stroke="#F2A33A" stroke-width="3" stroke-dasharray="10 7"/>
<text x="775" y="444" text-anchor="middle" font-family="Space Grotesk, Arial, sans-serif" font-size="28" font-weight="600" fill="#F5F4EF">ferrite-ue</text>
<text x="775" y="476" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="24" fill="#C9D4E0">UE sensor</text>
<line x1="775" y1="408" x2="775" y2="366" stroke="#C9D4E0" stroke-width="4"/>
<path d="M775 350 l-10 16 h20 z" fill="#C9D4E0"/>
</svg>
</div>
<figcaption>The whole system. The DU runs one multi-TRP cell on the O-RUs, and its tap feeds isac-sensor. Ferrite is a second sensor. Morty sends the track picture to the C2 view, to TAK and to Rick. Rick sends back the illuminator, the TRP pattern and the TRS beam. The operator's regions of interest go to Rick.</figcaption>
</figure>

Rick has several decision policies. Round robin is the baseline. Greedy serves each track with the illuminator that gives the smallest expected position error. The rollout planner runs Morty's own tracker on simulated measurements for each candidate schedule, and it takes 13 ms for each decision. Rollout is the default.

<figure class="diagram">
<div style="background:#0E1A2B;border-radius:10px;padding:20px">
<svg style="width:100%;height:auto;display:block" viewBox="0 0 1664 560" role="img" aria-label="Rick's decision engine. Inputs: Morty's track picture, the policy and the operator's regions, and the DU's state. Policies: round robin, greedy, planner, rollout which is the default, and a slot for a learned model. Outputs: the owner of each burst, the TRS beam per CPI, and the search share.">
<g font-family="Inter, Arial, sans-serif" font-size="28" font-weight="600">
<text x="0" y="30" font-family="JetBrains Mono, Courier New, monospace" font-size="24" fill="#F2A33A" letter-spacing="3">INPUTS</text>
<rect x="0" y="60" width="400" height="120" rx="14" fill="#2E8C86"/><text x="30" y="112" fill="#FFFFFA">track picture</text><text x="30" y="150" font-size="24" font-weight="400" fill="#FFFFFA">from Morty, per CPI</text>
<rect x="0" y="210" width="400" height="120" rx="14" fill="#16273D" stroke="#2C415C" stroke-width="2"/><text x="30" y="262" fill="#F5F4EF">policy · regions</text><text x="30" y="300" font-size="24" font-weight="400" fill="#C9D4E0">operator intent</text>
<rect x="0" y="360" width="400" height="120" rx="14" fill="#16273D" stroke="#2C415C" stroke-width="2"/><text x="30" y="412" fill="#F5F4EF">DU state</text><text x="30" y="450" font-size="24" font-weight="400" fill="#C9D4E0">RUs, beams, limits</text>
<text x="560" y="30" font-family="JetBrains Mono, Courier New, monospace" font-size="24" fill="#F2A33A" letter-spacing="3">DECISION POLICY</text>
<rect x="560" y="60" width="540" height="420" rx="18" fill="#F2A33A"/>
<g fill="#0E1A2B" font-weight="400">
<text x="600" y="130">round robin</text><text x="600" y="200">greedy</text><text x="600" y="270">planner</text>
<text x="600" y="340" font-weight="700">rollout · default</text><text x="600" y="410">learned model · slot</text>
</g>
<text x="1260" y="30" font-family="JetBrains Mono, Courier New, monospace" font-size="24" fill="#F2A33A" letter-spacing="3">OUTPUTS</text>
<rect x="1260" y="60" width="404" height="120" rx="14" fill="#F5F4EF"/><text x="1290" y="112" fill="#0E1A2B">burst owners</text><text x="1290" y="150" font-size="24" font-weight="400" fill="#475467">which RU illuminates</text>
<rect x="1260" y="210" width="404" height="120" rx="14" fill="#F5F4EF"/><text x="1290" y="262" fill="#0E1A2B">TRS beam</text><text x="1290" y="300" font-size="24" font-weight="400" fill="#475467">where it points, per CPI</text>
<rect x="1260" y="360" width="404" height="120" rx="14" fill="#F5F4EF"/><text x="1290" y="412" fill="#0E1A2B">search share</text><text x="1290" y="450" font-size="24" font-weight="400" fill="#475467">look for new targets</text>
</g>
<g stroke="#C9D4E0" stroke-width="4"><line x1="400" y1="120" x2="552" y2="200"/><line x1="400" y1="270" x2="552" y2="270"/><line x1="400" y1="420" x2="552" y2="340"/>
<line x1="1100" y1="200" x2="1252" y2="120"/><line x1="1100" y1="270" x2="1252" y2="270"/><line x1="1100" y1="340" x2="1252" y2="420"/></g>
<text x="0" y="540" font-family="Inter, Arial, sans-serif" font-size="26" fill="#C9D4E0">Rust library, no RIC dependency · adapters: DU control socket today, xApp on E2 next</text>
</svg>
</div>
<figcaption>Rick reads the track picture, the operator's policy and regions, and the state of the DU. It decides which radio unit illuminates each burst, where the TRS beam points, and how much time goes to the search for new targets.</figcaption>
</figure>

We tested the policies in the twin with one person and with two people. With one person, the best schedule serves the person from one illuminator. With two people, the best schedule alternates between two illuminators. The rollout planner chose correctly in both cases. The greedy rule and a formula-based planner each chose incorrectly in one case. Thus the response of the tracker decides which schedule is best, and the rollout planner models that response. Later, a learned model can replace the scorer, but it can choose only among the schedules that the DU and the policy allow.

Rick is a Rust library with no dependency on a RIC. Today, it talks to the DU over local control sockets, and the sensor uses a local interface. We will move these to standard O-RAN interfaces: a dApp over E3 for the fast loop in the DU, and a RIC with an xApp over E2. The functions stay the same.

## How we test it

We test in two places: a small testbed over the air, and a digital twin.

The twin is not a simulation of the network. It runs the same OCUDU software, 5G core and sensing chain (isac-sensor, Morty and Rick) as the testbed, over the real O-RAN 7.2x open fronthaul. Only the radio hardware is different. ProtO-RU, a software O-RU based on OCUDU, replaces each radio unit and connects it to a ray-traced channel from Sionna RT. All parts run in lockstep on one sample clock, so each run is repeatable.

In the twin, a UE attached to a rotating cell, received the TCI activation, registered, and kept its PDU session with no radio link failure. The twin runs in this post used band n48 at 3.6 GHz, 20 MHz of bandwidth, a TRS each 10 ms, CPIs of 160 ms and baselines of 100 m.

The figure shows the tracking error in the twin. These runs used four radio units at the corners of a 100 m square, at 20 MHz.

<figure class="diagram">
<div style="background:#F5F4EF;border-radius:10px;padding:20px">
<svg style="width:100%;height:auto;display:block" viewBox="0 0 1664 540" role="img" aria-label="Position error of Morty's tracks in the twin, p50 and p90 in metres. Person with 12 links and angle: 0.05 and 0.11. Walker with 1 link and angle: 0.31 and 0.45. UAV at 30 m with 12 links: 0.79 and 0.85. Car at 10 m/s with 1 link and angle: 0.96 and 1.46. Car with 12 links: 1.14 and 1.96.">
<rect x="61" y="432" width="100" height="8" rx="6" fill="#2E8C86"/>
<text x="111" y="418" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">0.05</text>
<rect x="171" y="421" width="100" height="19" rx="6" fill="#F2A33A"/>
<text x="221" y="407" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">0.11</text>
<text x="166" y="484" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="600" fill="#0E1A2B">Person</text>
<text x="166" y="520" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="24" fill="#475467">12 links + angle</text>
<rect x="394" y="387" width="100" height="53" rx="6" fill="#2E8C86"/>
<text x="444" y="373" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">0.31</text>
<rect x="504" y="364" width="100" height="76" rx="6" fill="#F2A33A"/>
<text x="554" y="350" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">0.45</text>
<text x="499" y="484" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="600" fill="#0E1A2B">Walker</text>
<text x="499" y="520" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="24" fill="#475467">1 link + angle</text>
<rect x="727" y="306" width="100" height="134" rx="6" fill="#2E8C86"/>
<text x="777" y="292" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">0.79</text>
<rect x="837" y="296" width="100" height="144" rx="6" fill="#F2A33A"/>
<text x="887" y="282" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">0.85</text>
<text x="832" y="484" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="600" fill="#0E1A2B">UAV at 30 m</text>
<text x="832" y="520" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="24" fill="#475467">12 links</text>
<rect x="1059" y="277" width="100" height="163" rx="6" fill="#2E8C86"/>
<text x="1109" y="263" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">0.96</text>
<rect x="1169" y="192" width="100" height="248" rx="6" fill="#F2A33A"/>
<text x="1219" y="178" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">1.46</text>
<text x="1164" y="484" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="600" fill="#0E1A2B">Car 10 m/s</text>
<text x="1164" y="520" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="24" fill="#475467">1 link + angle</text>
<rect x="1392" y="246" width="100" height="194" rx="6" fill="#2E8C86"/>
<text x="1442" y="232" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">1.14</text>
<rect x="1502" y="107" width="100" height="333" rx="6" fill="#F2A33A"/>
<text x="1552" y="93" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#0E1A2B">1.96</text>
<text x="1497" y="484" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="600" fill="#0E1A2B">Car</text>
<text x="1497" y="520" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="24" fill="#475467">12 links</text>
<line x1="0" y1="440" x2="1664" y2="440" stroke="#475467" stroke-width="2"/>
<rect x="1180" y="10" width="28" height="28" rx="5" fill="#2E8C86"/><text x="1220" y="34" font-family="Inter, Arial, sans-serif" font-size="26" fill="#0E1A2B">p50</text>
<rect x="1320" y="10" width="28" height="28" rx="5" fill="#F2A33A"/><text x="1360" y="34" font-family="Inter, Arial, sans-serif" font-size="26" fill="#0E1A2B">p90 · metres</text>
</svg>
</div>
<figcaption>Position error of the tracks in the twin, against the ray-traced ground truth: median (p50) and 90th percentile (p90), in metres.</figcaption>
</figure>

With twelve links and a four-port receive array, the median error for a person is approximately 5 cm. With one link and an array, a walker is tracked to 31 cm. A UAV 30 m above the square is tracked to approximately 80 cm. A car is an extended target: the strongest scatterer moves on the body when the aspect changes, but the ground truth is the centre of the car. Thus the error for a car is approximately one metre.

The testbed gives the over-the-air results, such as the rotation test with the commercial phone. Over the air, a Hesai OT128 lidar now gives the ground truth, so we can score the real runs in the same way. Over-the-air sensing with the rotation is the next step.

## What we give back

OCUDU is open source, and we track our changes for upstream contribution: multi-TRP cells with TCI-state switching, receive-only listening, slot-level capture, the downlink grid tap, a precoding hook, and the fixes that the twin needed.

## Next

The next post in the series will show over-the-air sensing results with the rotation, and how Rick trades throughput against sensing.

## References

1. [Part 1 of this series: how a cellular network can see](/blog/isac-part-1-background/)
2. [OCUDU](https://ocudu.org/), the open-source 5G RAN that we build on
3. 3GPP TS 38.214, NR physical layer procedures for data: TCI states and the TRS configuration
4. [Sionna RT](https://nvlabs.github.io/sionna/), the ray tracer in the digital twin
