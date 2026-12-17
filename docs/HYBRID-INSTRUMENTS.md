# Hybrid instruments

**Status** · Architecture decision for [#54](https://github.com/stephencoe/fourier/issues/54). Circuit 01 starts Circuit Lab [#27](https://github.com/stephencoe/fourier/issues/27) with an analytical passive RC low-pass. Broader circuit models and Workshop [#28](https://github.com/stephencoe/fourier/issues/28) remain open.

Fourier will use reconstructions to identify musical capabilities worth exploring at several levels. The sequence is **digital instrument → component model → virtual circuit → physical build → measure and compare**. Rack owns digital source instances, sequencing and audio routing. The teaching progression shares a musical question, test signal and measurement procedure across levels. Each implementation keeps its own units, state, limits and supporting evidence.

## Implementation types

| Type | Responsibility | Where equivalence ends |
| --- | --- | --- |
| DSP | Local Web Audio and TypeScript synthesis or processing. Use scheduled audio time, bounded state and reproducible patches. | Discrete-time filters depend on sample rate and mapping. Voice allocation, saturation and modulation can be independent design choices. |
| Circuit model | Solve the behaviour of a stated topology using component values, device models, tolerances, initial conditions and source/load assumptions. | Ideal responses omit parasitics, noise and device limits. Nonlinear models may require iterative solving, smaller timesteps and convergence diagnostics. |
| Hardware | Physical circuit or instrument with its own power, controls and audio. An external interface can capture output and send supported control messages. | Unit variation, temperature, operating levels, impedance, calibration, and interface latency affect the result. Hardware settings may require manual verification. |

Keep the present digital instance contract small. A comparison record can describe a test input, expected response, original values and units, measurement conditions and observed error. Establish that workflow with one circuit before specifying any common hardware runtime API.

## Signals and boundaries

| Item | Meaning and boundary |
| --- | --- |
| Audio | Digital samples have a sample rate and channel layout, with levels normally expressed relative to full scale. Analogue signals have voltage, impedance, bandwidth and headroom. The interface converts between the two. |
| Note and trigger events | Timestamped musical intentions such as note start, note release, velocity or percussion onset. An instrument decides how to translate them into sound. |
| MIDI and other controls | Messages such as notes, CC, pitch bend and transport. A mapping assigns controls to parameters and defines units, resolution and ranges. MIDI carries performance instructions and clock messages. |
| Clock synchronisation | Rack schedules in AudioContext seconds. MIDI clock has 24 pulses per quarter note and its own jitter and start/stop messages. External clocks need a measured mapping to audio timestamps, drift handling and a stated master. |
| Analogue control voltage | Voltage with device-specific range, scaling, offset and grounding. Pitch CV may use volts per octave. Gates and triggers have electrical thresholds. CV requires compatible, protected hardware and verified calibration. |
| Component parameters | Resistance, capacitance, part model, supply rails and topology belong to a circuit description. Musical controls may map into these quantities after their physical meaning and ranges are established. |
| Latency and calibration | Use a loopback reference to measure I/O latency, gain and phase where possible. Record sample rate, interface settings, buffer/device path, measured offset and variation. Reference clocks can drift across dissimilar devices. |
| Simulated and measured output | Simulation yields results for declared assumptions. Measurement yields observations plus chain response and uncertainty. Retain raw and processed data with provenance and align units, stimulus and time before comparison. |

## First example · Passive RC low-pass

A resistor in series with the source and a capacitor from output to the reference ground form a first-order low-pass. With an ideal voltage source and negligible load, `H(jω) = 1 / (1 + jωRC)`, cutoff is `1 / (2πRC)`, and step response rises with time constant `RC`. For 10 kΩ and 10 nF, the time constant is 100 μs and the nominal cutoff is about 1.59 kHz. At cutoff the magnitude is about −3.01 dB and the phase is −45°.

1. **Digital filter.** Use a one-pole DSP approximation such as `y += (1 − exp(−1 / (sampleRate × R × C))) × (x − y)`. Plot its actual discrete-time response beside the continuous ideal. Sample-rate effects become more visible as cutoff moves toward Nyquist. Fourier's resonant synth biquad has a different order and response.
2. **Ideal circuit.** Start with a two-component schematic and editable R and C. Compute frequency and step responses analytically, with explicit source and load assumptions. Show a tolerance range by evaluating the R and C corners. An optional future load changes both the DC gain and the effective resistance seen by the capacitor.
3. **Breadboard.** Use a standalone low-voltage, signal-level setup and measure across the capacitor with a suitable high-impedance instrument. Check actual component values and generator source impedance. Keep mains, uncharacterised power sources and powered speaker outputs out of the experiment. Check grounding and interface input ratings before wiring. Use a protected, level-matched audio interface or measurement instrument with appropriate attenuation and buffering. Avoid connecting raw circuit nodes directly to computer or phone audio inputs.
4. **Measurement.** Record a reference loopback and the circuit response with the same stimulus, gain, sample rate and channel conditions. Compare high-pass effects from AC coupling, the passband, cutoff, roll-off and phase where timing and calibration allow. Note repeatability and uncertainty. An audio interface measurement covers its calibrated AC bandwidth. DC, absolute voltage and fast transients require suitable instrumentation.

Start an eventual inventory from parts users already own. Record nominal value and unit, tolerance, quantity, part identifier and relevant ratings for resistors, capacitors, diodes, transistors, potentiometers, timers, op-amps, piezo elements and microcontrollers. Add behavioural models only where an experiment calls for them. A stock entry can exist before a usable model. Part tolerance and part count are separate from the current circuit instance and its measured values.


### Circuit 01 implementation

The Laboratory route `#CircuitRC` accepts 100 Ω–1 MΩ and 0.1 nF–10 µF.
It keeps resistance and capacitance in their labelled units, converts
capacitance to farads at the model boundary and reports a nominal and
corner-tolerance cutoff. The frequency plot overlays the analytical response,
the exact response of the one-pole approximation at the source sample rate
and Web Audio’s low-pass biquad used by Synth 01. The ideal step response
begins with an uncharged capacitor. Dry and filtered playback use the same
source and playback gain. The filtered sound can enter Microscope with
its original and processing history.

For a future protected bench check, use a breadboard, a 10 kΩ resistor, a
10 nF capacitor, a low-voltage signal generator and a high-impedance
oscilloscope probe. Compare input and output at 160 Hz, 1.59 kHz and 16 kHz.
Expect approximately −0.04 dB, −3.0 dB and −20.1 dB respectively for the
nominal ideal values. A step should reach 63% after about 100 μs. Measure
the actual component values, include generator resistance in series with R
and account for probe resistance and capacitance as load. Use a protected,
level-matched measurement interface within its ratings if recording audio.
Keep raw circuit nodes away from computer and phone audio inputs.

## Options before implementation

- **Browser MIDI.** Evaluate secure-context Web MIDI in the target browsers and confirm permissions, inbound timestamps, output scheduling, hotplug and Clock/Start/Stop behaviour. Start with explicit note and CC mappings, regular messages and feature detection. Device loss must release held notes. Keep a manual workflow for devices and browsers without Web MIDI. [Web MIDI](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API)
- **Audio interfaces.** Browser capture requires permission and supported input routing. Request capture with echo cancellation, noise suppression and automatic gain control disabled, then check what the device actually applied. Test loopback, stereo channel selection, resampling and latency under the supported browser and OS combinations. Bluetooth, automatic processing, coupling capacitors and unknown gain can change measurements. AudioContext timestamps or reported latency help locate playback events, and loopback measures the actual round trip. [Media capture settings](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackSettings) · [AudioContext output timestamp](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/getOutputTimestamp)
- **Circuit simulation.** An analytical RC model is small, testable, and adequate for the first teaching comparison. Evaluate CircuitJS for interactive schematic exploration and ngspice or a SPICE-derived WebAssembly build for offline verification of models and sweeps. Check licence obligations for the exact build and model library, accuracy against known cases, numerical stability, bundle size and runtime cost. Test nonlinear cases offline before considering any real-time use. [CircuitJS](https://github.com/sharpie7/circuitjs1) · [ngspice](https://ngspice.sourceforge.io/)

Promote Circuit Lab work after the analytical RC experiment and comparison have a clear audience and acceptance test. Promote Workshop work after a protected, repeatable physical protocol and measured reference are available.

## Guided performance

A guide consumes one octave of MIDI notes and rests on a repeating
sixteenth grid. Rack schedules the example and backing. The UI queues
its timestamps until the audio clock reaches each cue, so scheduler
lookahead does not advance the highlight. A separate live voice receives
keyboard tokens. Practice can advance on pitch alone, without grading.
The initial guide assumes the Synth 01 Rack gate of 0.7 steps.

## Virtual Circuit Lab

`#CircuitLab` extends the analytical approach to a shunt-R high-pass,
piecewise-linear diode clipping, a rail-limited amplifier, independent RC
charge and discharge paths, and an ideal 555 astable. The bounded mono
audio contract assigns ±1 virtual volt to ±1 normalized sample. The
serial lab connects one source, an RC stage, the diode stage and the
amplifier. Stage bypass and before/after inspection operate on explicit
buffer boundaries. At a handoff, the workspace stores the result and
original. Physical measurements remain separate from the calculated and
audible comparisons.
