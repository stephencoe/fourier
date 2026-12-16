export const synthGuide = `
  <details class="reading">
    <summary>Explore the sound</summary>
    <p>Start with Retro Arcade. Hold a note and listen for the pulse, then turn on LFO bypass. Play two notes together to hear the difference between a chord and a single voice.</p>
    <details>
      <summary>What changes when I move a control?</summary>
      <p>Choose a sawtooth and turn filter bypass off. Lower the low-pass cutoff to soften the buzz. Switch the scope from Mixer to Filter and compare the high frequencies. Raise resonance to hear the band around cutoff stand out.</p>
      <p>Shorten attack for a more immediate note. Lower sustain to make it fade while you hold a key. Increase release to hear the tail after you let go. Filter envelope depth uses the same ADSR shape to move cutoff up or down.</p>
      <p>Pitch modulation adds vibrato, filter modulation adds wobble, and amplitude modulation adds tremolo. Use the bypass buttons to compare, and reset any section to the last chosen preset.</p>
    </details>
    <details>
      <summary>Why does the sound change?</summary>
      <p>A sine contains one frequency. Sawtooth, square and triangle waves contain harmonics. The filter changes their relative strengths. A low-pass filter removes more of the higher frequencies, a high-pass filter removes more of the lower ones, and a band-pass filter leaves a band around cutoff.</p>
      <p>Mix two oscillators and add a little detune to the second. Their peaks slowly drift together and apart, making a beat. Increase one oscillator’s pitch by twelve semitones and it doubles in frequency.</p>
    </details>
    <details>
      <summary>How does the DSP work?</summary>
      <p>Each note uses native oscillators. A note number n sets f = 440 × 2^((n − 69)/12). Fine tuning and vibrato multiply pitch by 2^(cents/1200). The same cents conversion moves cutoff.</p>
      <p>A digital biquad computes each output from the current and two previous inputs plus two previous outputs. The envelope ramps gain from zero to one, decays to sustain, and then ramps back to zero on release. Stage taps show mixed voices. Mixer and Filter taps use a short gate at note boundaries so idle oscillators stay out of the scope.</p>
      <p>The amplifier tap is before master gain and the output ceiling. The scope shows 2,048 samples at a time and the lower quarter of the analyser’s spectrum bins.</p>
    </details>
    <details>
      <summary>What would this be in analogue electronics?</summary>
      <p>Voltage-controlled oscillators set pitch, a mixer sums their voltages, a voltage-controlled filter shapes tone, and a voltage-controlled amplifier shapes loudness. An envelope generator responds to the keyboard gate and an LFO varies a control voltage repeatedly.</p>
      <p>Synth 01 uses digital oscillators, a biquad and linear gain ramps. Analogue circuits can have curved capacitor charging, component drift, nonlinear resonance and different clipping behaviour.</p>
    </details>
    <p><a href="#Oscillators">Compare oscillator harmonics</a> · <a href="#Microscope">Inspect a recorded spectrum</a> · <a href="#Granular">Reshape a sound with grains</a> · <a href="#Factory">Build a rhythm from a sound</a></p>
  </details>
  <details class="reading">
    <summary>Sound challenges</summary>
    <ul>
      <li>Make a spaceship take off. Try a slow attack and a rising cutoff.</li>
      <li>Create an alien communication sound. Try a square LFO on pitch.</li>
      <li>Make a bass sound wobble. Try filter modulation with a low cutoff.</li>
      <li>Turn a harsh waveform into a soft pad. Try filtering two detuned saws.</li>
      <li>Make a plucked string sound. Try a fast attack, short decay and zero sustain.</li>
      <li>Rebuild Retro Arcade from Starting Point. Listen for its pitch pulse and higher oscillator.</li>
    </ul>
  </details>`;
