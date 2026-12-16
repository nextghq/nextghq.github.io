---
topic: wireless
title: "Sensing with 5G, part 1: how a cellular network can see"
description: "A 5G cell sends known signals all the time. A receiver that knows these signals can measure the echoes and find targets. This post explains the idea of ISAC, the monostatic, bistatic and multistatic geometries, and which 5G reference signals are good for sensing."
author: Dan Mihai Dumitriu
date: 2026-12-15
series: "Sensing with 5G"
tags: [ISAC, 5G, radar, O-RAN, sensing]
---

This is the first post in a series about the sensing work at NextG. A 5G network transmits strong, known radio signals all the time, from towers that are already in good locations. A radar does the same thing: it transmits a known signal and measures the echoes. Integrated sensing and communication (ISAC) uses one network for both jobs.

This post gives the background: how radio sensing works, the three geometries, and which 5G signals are good for sensing. The second post describes the approach that we use at NextG. The third post gives our results.

## The idea

A radio signal reflects from objects: buildings, cars, people and drones. A receiver that knows the transmitted signal can compare it with the received signal and find each reflection. Three measurements come from this comparison:

- **Delay.** The echo arrives later than the transmitted signal. The delay gives the length of the path from the transmitter to the target and back to the receiver.
- **Doppler shift.** A target that moves changes the frequency of the echo a small amount. The shift gives the speed of the target along the path.
- **Angle.** An antenna array can measure the direction of the echo.

A dedicated radar uses its own transmitter, its own spectrum and its own waveform. ISAC uses the transmitter, the spectrum and the waveform of a communication network. The network continues to carry traffic. Sensing uses the same signals as a second function.

Most of the received energy comes from objects that do not move: the ground, buildings and trees. This energy is called clutter. A sensing receiver usually removes the echoes with zero Doppler shift, and keeps the echoes that move. The result is a delay-Doppler map. A detector, for example constant false alarm rate (CFAR) detection, then finds the peaks in the map.

## What sets the resolution

Two parameters of the signal set how well a receiver can separate two targets:

- **Bandwidth sets the range resolution.** For one site that transmits and receives, the range resolution is c / 2B, where c is the speed of light and B is the bandwidth. A 100 MHz 5G carrier gives approximately 1.5 m.
- **Observation time sets the speed resolution.** The speed resolution is λ / 2T, where λ is the wavelength and T is the coherent processing interval (CPI). At 3.5 GHz, λ is 8.6 cm. With a CPI of 160 ms, the speed resolution is approximately 0.27 m/s.

<div class="table-wrap">

| Signal | Bandwidth | Range resolution (one site) |
|---|---:|---:|
| Full 100 MHz carrier, 30 kHz subcarriers (273 PRB) | 98.3 MHz | 1.5 m |
| 52 PRB, 30 kHz subcarriers | 18.7 MHz | 8.0 m |
| SSB block (20 PRB, 30 kHz subcarriers) | 7.2 MHz | 20.8 m |

</div>

Thus, a signal that uses the full carrier is much better for range than a signal that uses a small part of it.

## Three geometries

The transmitter and the receiver can be at the same site, or at different sites. This decision changes almost everything about the system.

<figure class="diagram">
<svg viewBox="0 0 720 300" role="img" aria-labelledby="geo-title">
  <title id="geo-title">Three sensing geometries. Monostatic: one site transmits and receives, and the echo comes back along the same path. Bistatic: one site transmits and a different site receives; the receiver also gets the direct signal, and the target is on an ellipse with the two sites at its foci. Multistatic: one transmitter and several receivers; each pair gives one ellipse, and the target is where the ellipses cross.</title>
  <defs>
    <marker id="ah-geo" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-arrow"/></marker>
    <clipPath id="cp-bi"><rect x="245" y="20" width="230" height="230"/></clipPath>
    <clipPath id="cp-mu"><rect x="485" y="20" width="230" height="230"/></clipPath>
  </defs>
  <style>.dg-ell{fill:none;stroke:var(--accent);stroke-width:1.2;stroke-dasharray:4 4;opacity:.8}.dg-site{fill:var(--accent-soft);stroke:var(--accent);stroke-width:1.6}.dg-tgt{fill:var(--signal)}</style>
  <rect class="dg-zone" x="5" y="20" width="230" height="230" rx="8"/>
  <rect class="dg-zone" x="245" y="20" width="230" height="230" rx="8"/>
  <rect class="dg-zone" x="485" y="20" width="230" height="230" rx="8"/>
  <!-- monostatic -->
  <text class="dg-z" x="19" y="40">monostatic</text>
  <polygon class="dg-site" points="60,230 72,190 84,230"/>
  <text class="dg-s" x="72" y="244" text-anchor="middle">TX + RX</text>
  <circle class="dg-tgt" cx="175" cy="105" r="7"/>
  <text class="dg-s" x="175" y="90" text-anchor="middle">target</text>
  <line class="dg-line" x1="80" y1="190" x2="166" y2="108" marker-end="url(#ah-geo)"/>
  <line class="dg-line" x1="170" y1="116" x2="86" y2="196" style="stroke-dasharray:5 4" marker-end="url(#ah-geo)"/>
  <text class="dg-s" x="120" y="226">range = c·τ / 2</text>
  <!-- bistatic -->
  <text class="dg-z" x="259" y="40">bistatic</text>
  <g clip-path="url(#cp-bi)"><path class="dg-ell" d="M234.7,230 A125.3,110.0 0 0 1 485.3,230"/></g>
  <polygon class="dg-site" points="288,230 300,195 312,230"/>
  <text class="dg-s" x="300" y="244" text-anchor="middle">TX</text>
  <polygon class="dg-site" points="408,230 420,195 432,230"/>
  <text class="dg-s" x="420" y="244" text-anchor="middle">RX</text>
  <circle class="dg-tgt" cx="360" cy="120" r="7"/>
  <text class="dg-s" x="360" y="105" text-anchor="middle">target</text>
  <line class="dg-line" x1="304" y1="196" x2="354" y2="126" marker-end="url(#ah-geo)"/>
  <line class="dg-line" x1="366" y1="126" x2="416" y2="194" marker-end="url(#ah-geo)"/>
  <line class="dg-line" x1="314" y1="215" x2="406" y2="215" style="stroke-dasharray:3 3" marker-end="url(#ah-geo)"/>
  <text class="dg-s" x="360" y="208" text-anchor="middle">direct</text>
  <!-- multistatic -->
  <text class="dg-z" x="499" y="40">multistatic</text>
  <g clip-path="url(#cp-mu)">
    <path class="dg-ell" d="M436.2,230 A123.8,117.2 0 0 1 683.8,230"/>
    <path class="dg-ell" d="M527.4,230 A117.6,108.6 0 0 1 762.6,230"/>
  </g>
  <polygon class="dg-site" points="508,230 520,195 532,230"/>
  <text class="dg-s" x="520" y="244" text-anchor="middle">RX</text>
  <polygon class="dg-site" points="588,230 600,195 612,230"/>
  <text class="dg-s" x="600" y="244" text-anchor="middle">TX</text>
  <polygon class="dg-site" points="678,230 690,195 702,230"/>
  <text class="dg-s" x="690" y="244" text-anchor="middle">RX</text>
  <circle class="dg-tgt" cx="615" cy="125" r="7"/>
  <line class="dg-line" x1="603" y1="196" x2="613" y2="134" marker-end="url(#ah-geo)"/>
  <line class="dg-line" x1="608" y1="130" x2="526" y2="194" marker-end="url(#ah-geo)"/>
  <line class="dg-line" x1="621" y1="131" x2="684" y2="194" marker-end="url(#ah-geo)"/>
  <text class="dg-s" x="120" y="280" text-anchor="middle">one site, full duplex</text>
  <text class="dg-s" x="360" y="280" text-anchor="middle">target on an ellipse</text>
  <text class="dg-s" x="600" y="280" text-anchor="middle">ellipses cross at the target</text>
</svg>
<figcaption>The three geometries. In the bistatic and multistatic cases, each transmitter-receiver pair measures the total path length, so the target is on an ellipse with the two sites at its foci.</figcaption>
</figure>

### Monostatic

One site transmits and receives. The echo comes back along the same path, so the range is c·τ / 2, where τ is the delay. This is the geometry of a classic radar, and its position calculation is the simplest.

The problem is self-interference. The receiver is next to a transmitter that sends tens of watts. The leakage from the transmitter into the receiver is many orders of magnitude stronger than an echo from a small target. A TDD 5G radio does not receive while it transmits. Thus, monostatic ISAC needs full-duplex hardware: separate transmit and receive antennas with good isolation, and self-interference cancellation. The receiver is also blind to targets that are very near the site.

### Bistatic

One site transmits, and a different site receives. The receiver measures the total path length from the transmitter to the target to the receiver. All the points with the same total path length are on an ellipse with the two sites at its foci. Thus, one bistatic measurement puts the target on an ellipse, not at a point.

The bistatic geometry removes the self-interference problem, because the receiver is far from the transmitter. The receiver does not transmit, so it is passive and difficult to detect. This is important for defense applications. Passive radar uses this geometry with broadcast FM and TV transmitters, and with LTE and 5G cells.

The bistatic geometry has its own problems:

- **Synchronization.** The receiver must know when the transmitter sent each symbol, and on which frequency. GNSS or PTP timing can give this. The receiver can also use the direct signal from the transmitter as its time and frequency reference.
- **The direct signal.** The direct signal is much stronger than the echoes. The receiver must remove it before it can see small targets.
- **The baseline.** Near the line between the two sites, the ellipses become very narrow and the range resolution becomes poor.

### Multistatic

Several transmitter-receiver pairs look at the same area. Each pair gives one ellipse, and the target is where the ellipses cross. Two or more pairs give a position, not only a range.

Multistatic sensing also gives diversity. A target reflects different amounts of energy in different directions. A drone can be almost invisible to one pair and clear to a different pair. More pairs give more chances to detect it.

The cost is coordination. All the receivers must use the same time reference, and a fusion step must decide which detection from each receiver belongs to which target. If the sites do not share a phase reference, each receiver must process its own signal and send only its detections to the fusion step. This is called non-coherent combining.

<div class="table-wrap">

| | Monostatic | Bistatic | Multistatic |
|---|---|---|---|
| Sites | one | two | three or more |
| Measurement | range | total path length (an ellipse) | position (ellipses cross) |
| Self-interference | severe | none | none |
| Synchronization | inside one radio | between two sites | between all sites |
| Receiver can be passive | no | yes | yes |
| Main difficulty | full-duplex hardware | direct signal, baseline | fusion and association |

</div>

3GPP uses roles to name these cases. The base station (gNB) or the user equipment (UE) can transmit, and either one can receive. This gives six modes: gNB monostatic, UE monostatic, gNB-to-gNB, gNB-to-UE, UE-to-gNB and UE-to-UE.

## 5G signals as radar waveforms

5G uses OFDM. Each OFDM symbol puts known or data values on many subcarriers. A sensing receiver that knows the transmitted value on a subcarrier can divide the received value by it. The result is the channel on that subcarrier. An inverse FFT across the subcarriers gives a range profile. An FFT of each range bin across many symbols gives the Doppler shift. Thus, OFDM is already a good radar waveform.

The receiver must know the transmitted values. Reference signals are the easy case, because the standard specifies their values. Data is more difficult, because the receiver must decode it or get it from the transmitter.

### Two limits from the signal layout

The layout of a reference signal in time and frequency sets two limits:

- **Gaps in frequency limit the range.** Many reference signals use only every K-th subcarrier (a comb). With subcarrier spacing Δf, the maximum range without ambiguity for one site is c / (2·K·Δf). With 30 kHz subcarriers, this is 5 km for K = 1, 1.25 km for K = 4, and 417 m for K = 12. A target farther away looks nearer than it is.
- **Gaps in time limit the speed.** If a reference signal comes once each T seconds, the maximum speed without ambiguity is λ / 4T. At 3.5 GHz, a signal that comes each 10 ms gives only 2.1 m/s. A drone that flies at 15 m/s looks like a slower target. A signal in each 0.5 ms slot gives 43 m/s.

The second limit is the important one for drones. Most 5G reference signals are sparse in time, because the network needs them only for synchronization and measurements. A signal that is good for communication can be bad for the Doppler measurement.

### The reference signals

The figure shows the downlink signals in one resource block during one slot. Each small rectangle is one resource element: one subcarrier during one OFDM symbol.

<figure class="diagram">
<svg viewBox="0 0 720 260" role="img" aria-labelledby="grid-title">
<title id="grid-title">One resource block of 12 subcarriers in one slot of 14 OFDM symbols. Symbols 0 and 1 carry the control channel. DMRS is on every second subcarrier in symbols 2 and 11. TRS is on every fourth subcarrier in symbols 4 and 8. In symbols 12 and 13, an 8-port CSI-RS for one UE uses 8 resource elements, and a 4-port CSI-RS for a second UE uses 4 more. The other resource elements carry data.</title>
<style>.rs-trs{fill:#139488}.rs-csi{fill:#8a63d2}.rs-dmrs{fill:#3a7bd5}.rs-ctl{fill:var(--faint);opacity:.55}.rs-ssb{fill:#d07a1e}.rs-prs{fill:none;stroke:#c2477a;stroke-width:1.4;stroke-dasharray:3 2}.rs-dat{fill:var(--rule);opacity:.7}.rs-c{stroke:var(--bg);stroke-width:1}.rs-b{opacity:.65}.rs-c2{opacity:.38}.rs-ap{fill:none;stroke:#8a63d2;stroke-width:1.4;stroke-dasharray:2 2}</style>
<rect class="rs-ctl rs-c" x="64" y="199" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="184" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="169" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="154" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="139" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="124" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="109" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="94" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="79" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="64" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="49" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="64" y="34" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="199" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="184" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="169" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="154" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="139" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="124" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="109" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="94" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="79" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="64" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="49" width="22" height="15"/>
<rect class="rs-ctl rs-c" x="86" y="34" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="108" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="108" y="184" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="108" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="108" y="154" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="108" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="108" y="124" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="108" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="108" y="94" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="108" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="108" y="64" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="108" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="108" y="34" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="184" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="154" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="124" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="94" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="64" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="130" y="34" width="22" height="15"/>
<rect class="rs-trs rs-c" x="152" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="152" y="184" width="22" height="15"/>
<rect class="rs-dat rs-c" x="152" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="152" y="154" width="22" height="15"/>
<rect class="rs-trs rs-c" x="152" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="152" y="124" width="22" height="15"/>
<rect class="rs-dat rs-c" x="152" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="152" y="94" width="22" height="15"/>
<rect class="rs-trs rs-c" x="152" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="152" y="64" width="22" height="15"/>
<rect class="rs-dat rs-c" x="152" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="152" y="34" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="184" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="154" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="124" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="94" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="64" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="174" y="34" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="184" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="154" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="124" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="94" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="64" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="196" y="34" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="184" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="154" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="124" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="94" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="64" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="218" y="34" width="22" height="15"/>
<rect class="rs-trs rs-c" x="240" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="240" y="184" width="22" height="15"/>
<rect class="rs-dat rs-c" x="240" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="240" y="154" width="22" height="15"/>
<rect class="rs-trs rs-c" x="240" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="240" y="124" width="22" height="15"/>
<rect class="rs-dat rs-c" x="240" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="240" y="94" width="22" height="15"/>
<rect class="rs-trs rs-c" x="240" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="240" y="64" width="22" height="15"/>
<rect class="rs-dat rs-c" x="240" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="240" y="34" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="184" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="154" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="124" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="94" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="64" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="262" y="34" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="184" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="154" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="124" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="94" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="64" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="284" y="34" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="306" y="199" width="22" height="15"/>
<rect class="rs-dat rs-c" x="306" y="184" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="306" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="306" y="154" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="306" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="306" y="124" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="306" y="109" width="22" height="15"/>
<rect class="rs-dat rs-c" x="306" y="94" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="306" y="79" width="22" height="15"/>
<rect class="rs-dat rs-c" x="306" y="64" width="22" height="15"/>
<rect class="rs-dmrs rs-c" x="306" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="306" y="34" width="22" height="15"/>
<rect class="rs-dat rs-c" x="328" y="199" width="22" height="15"/>
<rect class="rs-csi rs-c" x="328" y="184" width="22" height="15"/>
<rect class="rs-csi rs-c" x="328" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="328" y="154" width="22" height="15"/>
<rect class="rs-dat rs-c" x="328" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="328" y="124" width="22" height="15"/>
<rect class="rs-csi rs-c" x="328" y="109" width="22" height="15"/>
<rect class="rs-csi rs-c" x="328" y="94" width="22" height="15"/>
<rect class="rs-dat rs-c" x="328" y="79" width="22" height="15"/>
<rect class="rs-csi rs-b rs-c" x="328" y="64" width="22" height="15"/>
<rect class="rs-csi rs-b rs-c" x="328" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="328" y="34" width="22" height="15"/>
<rect class="rs-dat rs-c" x="350" y="199" width="22" height="15"/>
<rect class="rs-csi rs-c" x="350" y="184" width="22" height="15"/>
<rect class="rs-csi rs-c" x="350" y="169" width="22" height="15"/>
<rect class="rs-dat rs-c" x="350" y="154" width="22" height="15"/>
<rect class="rs-dat rs-c" x="350" y="139" width="22" height="15"/>
<rect class="rs-dat rs-c" x="350" y="124" width="22" height="15"/>
<rect class="rs-csi rs-c" x="350" y="109" width="22" height="15"/>
<rect class="rs-csi rs-c" x="350" y="94" width="22" height="15"/>
<rect class="rs-dat rs-c" x="350" y="79" width="22" height="15"/>
<rect class="rs-csi rs-b rs-c" x="350" y="64" width="22" height="15"/>
<rect class="rs-csi rs-b rs-c" x="350" y="49" width="22" height="15"/>
<rect class="rs-dat rs-c" x="350" y="34" width="22" height="15"/>
<text class="dg-s" x="75.0" y="228" text-anchor="middle">0</text>
<text class="dg-s" x="97.0" y="228" text-anchor="middle">1</text>
<text class="dg-s" x="119.0" y="228" text-anchor="middle">2</text>
<text class="dg-s" x="141.0" y="228" text-anchor="middle">3</text>
<text class="dg-s" x="163.0" y="228" text-anchor="middle">4</text>
<text class="dg-s" x="185.0" y="228" text-anchor="middle">5</text>
<text class="dg-s" x="207.0" y="228" text-anchor="middle">6</text>
<text class="dg-s" x="229.0" y="228" text-anchor="middle">7</text>
<text class="dg-s" x="251.0" y="228" text-anchor="middle">8</text>
<text class="dg-s" x="273.0" y="228" text-anchor="middle">9</text>
<text class="dg-s" x="295.0" y="228" text-anchor="middle">10</text>
<text class="dg-s" x="317.0" y="228" text-anchor="middle">11</text>
<text class="dg-s" x="339.0" y="228" text-anchor="middle">12</text>
<text class="dg-s" x="361.0" y="228" text-anchor="middle">13</text>
<text class="dg-s" x="218" y="244" text-anchor="middle">OFDM symbol in the slot (0.5 ms at 30 kHz)</text>
<text class="dg-s" x="58" y="210" text-anchor="end">0</text>
<text class="dg-s" x="58" y="150" text-anchor="end">4</text>
<text class="dg-s" x="58" y="90" text-anchor="end">8</text>
<text class="dg-s" x="58" y="45" text-anchor="end">11</text>
<text class="dg-s" transform="translate(20 124) rotate(-90)" text-anchor="middle">subcarrier</text>
<text class="dg-z" x="64" y="22">one resource block × one slot</text>
<rect class="rs-trs" x="420" y="30" width="16" height="12" rx="2"/>
<text class="dg-t" x="446" y="41">TRS</text>
<text class="dg-s" x="520" y="35">1 port; every 4th subcarrier;</text>
<text class="dg-s" x="520" y="49">2 symbols, 4 symbols apart</text>
<rect class="rs-csi" x="420" y="64" width="16" height="12" rx="2"/>
<text class="dg-t" x="446" y="75">CSI-RS A</text>
<text class="dg-s" x="520" y="69">UE A: 8 ports on 8 elements;</text>
<text class="dg-s" x="520" y="83">1 element per port</text>
<rect class="rs-csi rs-b" x="420" y="98" width="16" height="12" rx="2"/>
<text class="dg-t" x="446" y="109">CSI-RS B</text>
<text class="dg-s" x="520" y="103">UE B: 4 ports, other beam;</text>
<text class="dg-s" x="520" y="117">up to 32 ports per UE</text>
<rect class="rs-dmrs" x="420" y="132" width="16" height="12" rx="2"/>
<text class="dg-t" x="446" y="143">DMRS</text>
<text class="dg-s" x="520" y="137">only in slots with data;</text>
<text class="dg-s" x="520" y="151">here every 2nd subcarrier</text>
<rect class="rs-ctl" x="420" y="166" width="16" height="12" rx="2"/>
<text class="dg-t" x="446" y="177">PDCCH</text>
<text class="dg-s" x="520" y="171">control channel</text>
<rect class="rs-dat" x="420" y="200" width="16" height="12" rx="2"/>
<text class="dg-t" x="446" y="211">PDSCH</text>
<text class="dg-s" x="520" y="205">data</text>
</svg>
<figcaption>Where the reference signals are in one resource block during one slot. This is one possible configuration; the operator sets the positions. The pattern repeats in each resource block across the bandwidth. Each CSI-RS port uses one resource element in each resource block, so a 32-port CSI-RS uses 32 of the 168 elements. Each UE can have its own CSI-RS in the same slot. The SSB is not shown: it is a separate block of 20 resource blocks and 4 symbols.</figcaption>
</figure>

<div class="table-wrap">

| Signal | Direction | Bandwidth | Layout | When it is present | For sensing |
|---|---|---|---|---|---|
| SSB | downlink | 20 PRB | 4 symbols, in a beam sweep | always, usually each 20 ms | always there, but narrow and sparse |
| PRS | downlink | 24 to 272 PRB | comb 2, 4, 6 or 12; 2 to 12 symbols | only if the operator configures it | designed for delay; good if configured |
| TRS | downlink | 52 PRB or the full bandwidth part | 1 port; comb 4; 2 symbols, 4 apart, in each of 2 slots | periodic, each 10 to 80 ms, for connected UEs | fixed layout and beam; the most stable wide reference, but sparse in time |
| CSI-RS (for CSI and beams) | downlink | 24 PRB to the full bandwidth part | 1 to 32 ports; usually 1 symbol; many layouts | periodic, semi-persistent or aperiodic, for each UE | can be precoded to one UE; the beam and layout change |
| DMRS | both | the scheduled PRBs | 1 to 4 symbols in each scheduled slot | only with data | dense in time, but follows the traffic |
| SRS | uplink | up to the full carrier | comb 2 or 4; 1 to 4 symbols | as configured for each UE | the UE illuminates; good for UE-to-gNB |

</div>

Each signal has a different weak point:

- **SSB** is always present and easy to find, but its bandwidth is only 7.2 MHz with 30 kHz subcarriers. The range resolution is approximately 21 m.
- **PRS**, the positioning reference signal, has the best design for delay measurement: wide, flexible and with muting between cells. But it is not always configured in a live network, and it uses capacity that the network can use for data.
- **TRS**, the tracking reference signal, is present in almost every network with connected UEs, and it can cover the full bandwidth part. Its weak point is time: a TRS burst comes each 10 to 80 ms, so the Doppler measurement has severe ambiguity.
- **CSI-RS** for channel state and beam management can come often: the shortest period is 4 slots (2 ms at 30 kHz), and a cell sends a separate CSI-RS for each connected UE. But the gNB configures it for each UE, often precodes it toward that UE, and can send it only when it needs a report. Thus, the CSI-RS of a cell is dense in total, but it is a set of separate signals in different beams.
- **DMRS** comes with each data transmission, so it is dense in time when the cell carries traffic. But it is present only where the scheduler puts data, so it changes with the load.
- **SRS** comes from the UE. It is the natural signal for UE-to-gNB sensing, where the UE is the transmitter.

<figure class="diagram">
<svg viewBox="0 0 720 226" role="img" aria-labelledby="time-title">
<title id="time-title">When each reference signal is present during 40 milliseconds. SSB comes as a 2 ms beam sweep each 20 ms. TRS comes in 2 slots each 20 ms. CSI-RS for three UEs comes each 5, 10 and 20 ms, plus three aperiodic occasions; each UE has its own beam. DMRS is present only in slots that carry data, so it is dense during a busy period and sparse at other times. PRS is present only if the operator configures it. A 15 m/s target at 3.5 GHz needs a sample at least each 1.4 ms.</title>
<style>.rs-trs{fill:#139488}.rs-csi{fill:#8a63d2}.rs-dmrs{fill:#3a7bd5}.rs-ctl{fill:var(--faint);opacity:.55}.rs-ssb{fill:#d07a1e}.rs-prs{fill:none;stroke:#c2477a;stroke-width:1.4;stroke-dasharray:3 2}.rs-dat{fill:var(--rule);opacity:.7}.rs-c{stroke:var(--bg);stroke-width:1}.rs-b{opacity:.65}.rs-c2{opacity:.38}.rs-ap{fill:none;stroke:#8a63d2;stroke-width:1.4;stroke-dasharray:2 2}</style>
<line x1="152" y1="73" x2="708" y2="73" style="stroke:var(--rule);stroke-width:1"/>
<text class="dg-t" x="10" y="61">SSB</text>
<text class="dg-s" x="10" y="73" style="font-size:9.5px">beam sweep, each 20 ms</text>
<line x1="152" y1="103" x2="708" y2="103" style="stroke:var(--rule);stroke-width:1"/>
<text class="dg-t" x="10" y="91">TRS</text>
<text class="dg-s" x="10" y="103" style="font-size:9.5px">2 slots, each 20 ms</text>
<line x1="152" y1="133" x2="708" y2="133" style="stroke:var(--rule);stroke-width:1"/>
<text class="dg-t" x="10" y="121">CSI-RS</text>
<text class="dg-s" x="10" y="133" style="font-size:9.5px">3 UEs, 3 beams</text>
<line x1="152" y1="163" x2="708" y2="163" style="stroke:var(--rule);stroke-width:1"/>
<text class="dg-t" x="10" y="151">DMRS</text>
<text class="dg-s" x="10" y="163" style="font-size:9.5px">only with data</text>
<line x1="152" y1="193" x2="708" y2="193" style="stroke:var(--rule);stroke-width:1"/>
<text class="dg-t" x="10" y="181">PRS</text>
<text class="dg-s" x="10" y="193" style="font-size:9.5px">only if configured</text>
<rect class="rs-ssb" x="152.0" y="52" width="27.8" height="18" rx="1.5"/>
<rect class="rs-ssb" x="430.0" y="52" width="27.8" height="18" rx="1.5"/>
<rect class="rs-trs" x="221.5" y="82" width="13.9" height="18" rx="1.5"/>
<rect class="rs-trs" x="499.5" y="82" width="13.9" height="18" rx="1.5"/>
<rect class="rs-csi" x="165.9" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi" x="235.4" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi" x="304.9" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi" x="374.4" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi" x="443.9" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi" x="513.4" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi" x="582.9" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi" x="652.4" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi rs-b" x="200.7" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi rs-b" x="339.6" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi rs-b" x="478.7" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi rs-b" x="617.7" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi rs-c2" x="263.2" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-csi rs-c2" x="541.2" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-ap" x="325.8" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-ap" x="353.6" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-ap" x="603.8" y="112" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="172.8" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="193.7" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="207.6" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="221.5" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="228.4" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="277.1" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="284.1" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="298.0" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="311.9" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="318.8" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="325.8" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="332.7" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="339.6" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="346.6" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="353.6" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="360.5" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="367.5" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="374.4" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="381.4" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="388.3" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="395.2" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="402.2" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="409.2" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="416.1" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="423.1" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="430.0" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="436.9" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="443.9" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="450.9" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="457.8" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="464.8" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="506.4" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="541.2" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="638.5" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-dmrs" x="694.1" y="142" width="7.0" height="18" rx="1.5"/>
<rect class="rs-prs" x="291.0" y="172" width="13.9" height="18" rx="1.5"/>
<rect class="rs-prs" x="569.0" y="172" width="13.9" height="18" rx="1.5"/>
<line x1="152.0" y1="196" x2="152.0" y2="202" class="dg-line"/>
<text class="dg-s" x="152.0" y="215" text-anchor="middle">0 ms</text>
<line x1="221.5" y1="196" x2="221.5" y2="202" class="dg-line"/>
<text class="dg-s" x="221.5" y="215" text-anchor="middle">5 ms</text>
<line x1="291.0" y1="196" x2="291.0" y2="202" class="dg-line"/>
<text class="dg-s" x="291.0" y="215" text-anchor="middle">10 ms</text>
<line x1="360.5" y1="196" x2="360.5" y2="202" class="dg-line"/>
<text class="dg-s" x="360.5" y="215" text-anchor="middle">15 ms</text>
<line x1="430.0" y1="196" x2="430.0" y2="202" class="dg-line"/>
<text class="dg-s" x="430.0" y="215" text-anchor="middle">20 ms</text>
<line x1="499.5" y1="196" x2="499.5" y2="202" class="dg-line"/>
<text class="dg-s" x="499.5" y="215" text-anchor="middle">25 ms</text>
<line x1="569.0" y1="196" x2="569.0" y2="202" class="dg-line"/>
<text class="dg-s" x="569.0" y="215" text-anchor="middle">30 ms</text>
<line x1="638.5" y1="196" x2="638.5" y2="202" class="dg-line"/>
<text class="dg-s" x="638.5" y="215" text-anchor="middle">35 ms</text>
<line x1="708.0" y1="196" x2="708.0" y2="202" class="dg-line"/>
<text class="dg-s" x="708.0" y="215" text-anchor="middle">40 ms</text>
<path class="dg-line" d="M610.7 34 v-6 h19.9 v6"/>
<text class="dg-s" x="604.7" y="30" text-anchor="end">1.4 ms: the longest gap for a 15 m/s target at 3.5 GHz</text>
</svg>
<figcaption>When each signal is present, in one example configuration of 40 ms. The CSI-RS row shows three UEs (three shades) and three aperiodic occasions (dashed). Together they come often, but each UE has its own beam, so they are not one continuous signal. DMRS also comes often, but only while the cell carries traffic. The bracket shows the longest gap between samples that measures a 15 m/s target without ambiguity at 3.5 GHz.</figcaption>
</figure>

### TRS and CSI-RS are not the same

The standard defines the TRS as a special set of CSI-RS resources (the `trs-Info` flag). Thus, many texts write "CSI-RS / TRS" as one item. For sensing, the two are very different:

- **Ports and beams.** The TRS has one port, and the gNB usually sends it in the same wide beam each time. A CSI-RS for channel state can have up to 32 ports, and a CSI-RS for beam management sweeps narrow beams. If the beam changes between two measurements, the amplitude and phase change too, and a sensing receiver cannot tell this change from the movement of a target.
- **Layout.** The TRS layout is almost fixed: every 4th subcarrier, two symbols 4 symbols apart, in two adjacent slots. The CSI-RS has 18 possible port and density patterns, and the positions change with each configuration.
- **Time.** The TRS is periodic. (An aperiodic TRS is possible, but only together with a periodic one.) Its two symbols in each slot, and its two slots, give phase samples at short intervals inside each burst. A CSI-RS for channel state is usually one symbol at each occasion, and it can be aperiodic: the gNB triggers it in downlink control only when it needs a report.
- **Who it is for.** The gNB configures both signals in RRC messages to each UE, and these messages are encrypted. Usually, all UEs in a cell share the same TRS. A CSI-RS is often specific to one UE. A receiver that is not part of the network must get the configuration from the gNB.

Thus, the TRS is the better reference for a sensing receiver: a stable, wide, known signal from the same beam. The cost is its long period. A CSI-RS can be configured to come more often, but each configuration uses capacity, and the beam may not point at the target.

No single reference signal has all three properties that sensing needs: wide bandwidth, dense samples in time, and presence at all times. A sensing system must combine signals, or add new ones.

### The cost to communication

Each resource element that the network uses only for sensing is not available for data. A dedicated sensing signal is thus a direct cost in capacity. A system that senses with the signals that the network already sends for communication does not have this cost. This trade-off between sensing and communication is the central design question for ISAC.

## Where the standards are

3GPP started ISAC work in Release 19:

- **Use cases and requirements.** The SA1 study TR 22.837 identified 32 use cases, for example drone detection, intrusion detection, traffic monitoring and health monitoring. TS 22.137 gives the service requirements: authorization, operator control, charging, privacy and exposure of the sensing results.
- **Channel model.** A RAN study extended the TR 38.901 channel model with sensing targets, for example drones, people, vehicles and automated guided vehicles, and with the background environment.
- **Release 20.** The NR sensing study (TR 38.765) evaluates sensing in 5G-Advanced, with drones as the first target. Its draft baseline targets are 10 m position accuracy and 5 m/s speed accuracy at 90 % confidence.

ISAC is also a main topic for 6G. Normative 6G radio work is expected in Release 21 and later.

## Next

The background shows the main choices: which geometry, which signals, and how much capacity to give to sensing. [The next post](/blog/isac-part-2-ocudu/) describes the choices that we made at NextG and why. It shows how we sense with the signals that a 5G cell already transmits, on commercial O-RAN radios.

## References

- [ISAC in 3GPP: Evolution Toward 6G](https://arxiv.org/pdf/2608.15283) (overview of the 3GPP work, sensing modes and reference signals)
- [Integrated Sensing and Communication in 3GPP: Standardization, Performance Evaluation, and Experimental Validation Toward 6G](https://arxiv.org/pdf/2610.22995)
- [A Comprehensive Survey of 3GPP Release 19 ISAC Channel Modeling](https://arxiv.org/abs/2512.03506)
- [Overview of 3GPP Release 19 Study on Channel Modeling Enhancements to TR 38.901 for 6G](https://arxiv.org/abs/2507.19266)
