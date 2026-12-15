---
topic: wireless
title: "Sensing with 5G, part 2: one cell, many radios, and the whole downlink as the reference"
description: "Our approach to ISAC in OCUDU. The radio units of one cell take turns as illuminator and listener, the sensor uses each transmitted resource element as its reference, and a RIC controls where the network looks."
author: Dan Mihai Dumitriu
date: 2026-12-16
series: "Sensing with 5G"
tags: [ISAC, 5G, OCUDU, O-RAN, sensing, multi-TRP]
draft: true
---

[Part 1](/blog/isac-part-1-background/) gave the background: the sensing geometries, and the 5G reference signals that a sensing receiver can use. This post describes the approach that we use at NextG. We build it in [OCUDU](https://ocudu.org/), the open-source 5G RAN, on commercial O-RAN radio units.

Three features set the approach apart:

1. **One cell, rotating illuminators.** The radio units of one cell take turns. One radio unit transmits, and the others listen to its echoes. The UE stays on the same cell during the rotation.
2. **The whole downlink as the reference.** The DU knows each resource element that it transmits. The sensor uses all of them, not only the reference signals.
3. **Controlled illumination.** A RIC application points the sensing signals at the areas of interest, and it changes the rotation at run time.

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

## Simple detection, fusion without phase lock

The sensor processes each transmitter-receiver link and each transmit port separately. For each coherent processing interval, it makes a range-Doppler map with FFTs and finds targets with CFAR. These are standard radar methods. We keep them simple on purpose, because the compute cost stays low and the results are easy to explain.

The sensor sends only detections to the fusion engine (Morty), never raw samples. Morty combines the detections from all links non-coherently. Non-coherent fusion does not need phase lock between radio units at different sites, which is not always available. Each link gives an ellipse, and the target is where the ellipses cross. A tracker then connects the detections over time. Tracks go to a C2 operator view and, as Cursor-on-Target events, to TAK.

## Controlled illumination

A sensing network must decide where to look, and how much capacity to give to sensing. The RIC application that makes these decisions is Rick. Rick receives two inputs: the tracks from Morty, and the regions of interest from the operator, with their priorities. It controls these items in the DU:

- **The rotation pattern**: which radio unit illuminates, for how long, and in which order. A change takes effect at a known slot.
- **The TRS and CSI-RS beams**: Rick points them at the regions of interest and at the current tracks.
- **The sensing–communications trade-off**: more sensing resources give better detection and less throughput. Rick balances the two against the operator's priorities.

<figure class="diagram">
<svg viewBox="0 0 720 300" role="img" aria-labelledby="loop-title">
  <title id="loop-title">The system. The O-RUs of one cell connect to the OCUDU DU over the open fronthaul. The DU sends the received IQ and the transmitted grid from the grid tap to isac-sensor. isac-sensor sends detections to Morty, which fuses and tracks. Morty sends tracks to the C2 view and TAK, and to Rick. Rick also receives the operator's regions of interest. Rick sends the rotation pattern and the TRS and CSI-RS beams to the DU.</title>
  <defs>
    <marker id="ah-loop" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-arrow"/></marker>
  </defs>
  <rect class="dg-box" x="20" y="30" width="150" height="54" rx="6"/>
  <text class="dg-t" x="95" y="53" text-anchor="middle">Operator intent</text>
  <text class="dg-s" x="95" y="71" text-anchor="middle">regions of interest</text>
  <rect class="dg-box key" x="220" y="30" width="170" height="54" rx="6"/>
  <text class="dg-t" x="305" y="53" text-anchor="middle">Rick · RIC</text>
  <text class="dg-s" x="305" y="71" text-anchor="middle">illumination control</text>
  <rect class="dg-box" x="20" y="130" width="150" height="60" rx="6"/>
  <text class="dg-t" x="95" y="153" text-anchor="middle">O-RUs</text>
  <text class="dg-s" x="95" y="171" text-anchor="middle">one cell, 4 TRPs</text>
  <text class="dg-s" x="95" y="184" text-anchor="middle">7.2x · PTP</text>
  <rect class="dg-box" x="220" y="130" width="170" height="60" rx="6"/>
  <text class="dg-t" x="305" y="153" text-anchor="middle">OCUDU DU</text>
  <text class="dg-s" x="305" y="171" text-anchor="middle">multi-TRP scheduler</text>
  <text class="dg-s" x="305" y="184" text-anchor="middle">downlink grid tap</text>
  <rect class="dg-box key" x="440" y="130" width="120" height="60" rx="6"/>
  <text class="dg-t" x="500" y="153" text-anchor="middle">isac-sensor</text>
  <text class="dg-s" x="500" y="171" text-anchor="middle">range-Doppler</text>
  <text class="dg-s" x="500" y="184" text-anchor="middle">CFAR per link</text>
  <rect class="dg-box key" x="590" y="130" width="115" height="60" rx="6"/>
  <text class="dg-t" x="647" y="153" text-anchor="middle">Morty</text>
  <text class="dg-s" x="647" y="171" text-anchor="middle">fusion</text>
  <text class="dg-s" x="647" y="184" text-anchor="middle">tracking</text>
  <rect class="dg-box" x="590" y="236" width="115" height="44" rx="6"/>
  <text class="dg-t" x="647" y="263" text-anchor="middle">C2 view · TAK</text>
  <line class="dg-line" x1="170" y1="57" x2="218" y2="57" marker-end="url(#ah-loop)"/>
  <line class="dg-line" x1="172" y1="160" x2="218" y2="160" marker-start="url(#ah-loop)" marker-end="url(#ah-loop)"/>
  <text class="dg-s" x="195" y="152" text-anchor="middle">OFH</text>
  <line class="dg-line" x1="390" y1="150" x2="438" y2="150" marker-end="url(#ah-loop)"/>
  <text class="dg-s" x="414" y="143" text-anchor="middle">RX IQ</text>
  <line class="dg-line" x1="390" y1="176" x2="438" y2="176" marker-end="url(#ah-loop)"/>
  <text class="dg-s" x="414" y="169" text-anchor="middle">TX grid</text>
  <line class="dg-line" x1="560" y1="160" x2="588" y2="160" marker-end="url(#ah-loop)"/>
  <line class="dg-line" x1="647" y1="190" x2="647" y2="234" marker-end="url(#ah-loop)"/>
  <text class="dg-s" x="655" y="216">tracks</text>
  <path class="dg-line" d="M647 130 V57 H392" marker-end="url(#ah-loop)"/>
  <text class="dg-s" x="520" y="50" text-anchor="middle">tracks</text>
  <line class="dg-line" x1="305" y1="84" x2="305" y2="128" marker-end="url(#ah-loop)"/>
  <text class="dg-s" x="313" y="104">rotation pattern</text>
  <text class="dg-s" x="313" y="117">TRS / CSI-RS beams</text>
  <text class="dg-s" x="500" y="225" text-anchor="middle">detections only,</text>
  <text class="dg-s" x="500" y="238" text-anchor="middle">never raw samples</text>
</svg>
<figcaption>The closed loop. The DU gives the sensor two inputs: what the radio units received, and what the cell transmitted. Morty fuses the detections into tracks. Rick uses the tracks and the operator's regions of interest to change the illumination. The shaded boxes are new components; the DU and the radio units are OCUDU and commercial O-RUs with our changes.</figcaption>
</figure>

Today, Rick talks to the DU over ZMQ, and the sensor uses a local interface. We will move these to standard O-RAN interfaces: a dApp over E3 for the fast loop in the DU, and a RIC with an xApp over E2. The functions stay the same.

## How we test it

We test in two places: a small testbed over the air, and a digital twin.

The twin is not a simulation of the network. It runs the same OCUDU software, 5G core and sensing chain (isac-sensor, Morty and Rick) as the testbed, over the real O-RAN 7.2x open fronthaul. Only the radio hardware is different. ProtO-RU, a software O-RU based on OCUDU, replaces each radio unit and connects it to a ray-traced channel from Sionna RT. All parts run in lockstep on one sample clock, so each run is repeatable.

In the twin, a UE attached to a rotating cell, received the TCI activation, registered, and kept its PDU session with no radio link failure. The twin runs in this post used band n48 at 3.6 GHz, 20 MHz of bandwidth, a TRS each 10 ms, CPIs of 160 ms and baselines of 100 m.

The testbed gives the over-the-air results, such as the rotation test with the commercial phone. Over-the-air sensing with the rotation is the next step.

## What we give back

OCUDU is open source, and we track our changes for upstream contribution: multi-TRP cells with TCI-state switching, receive-only listening, slot-level capture, the downlink grid tap, a precoding hook, and the fixes that the twin needed.

## Next

The next post in the series will show over-the-air sensing results with the rotation, and how Rick trades throughput against sensing.

## References

1. [Part 1 of this series: how a cellular network can see](/blog/isac-part-1-background/)
2. [OCUDU](https://ocudu.org/), the open-source 5G RAN that we build on
3. 3GPP TS 38.214, NR physical layer procedures for data: TCI states and the TRS configuration
4. [Sionna RT](https://nvlabs.github.io/sionna/), the ray tracer in the digital twin
