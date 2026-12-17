import { createVoices, fade, voiceCount, waveforms, type VoiceSettings, type Waveform } from "./synth-voice.js";

export const filterModes = ["lowpass", "highpass", "bandpass"] as const;
type FilterMode = typeof filterModes[number];
export interface Envelope {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}
export interface SynthPatch extends VoiceSettings {
  filter: { mode: FilterMode; cutoff: number; resonance: number; envelope: number; bypass: boolean };
  envelope: Envelope & { bypass: boolean };
  lfo: { wave: Waveform; rate: number; pitch: number; filter: number; amplitude: number; bypass: boolean };
  volume: number;
}

export function startingPatch(): SynthPatch {
  return {
    oscillators: [
      { wave: "sine", level: 0.9, octave: 0, semitone: 0, fine: 0 },
      { wave: "sine", level: 0, octave: 0, semitone: 0, fine: 0 },
    ],
    detune: 0, mono: false,
    filter: { mode: "lowpass", cutoff: 1800, resonance: 0.7, envelope: 0, bypass: true },
    envelope: { attack: 0.012, decay: 0.2, sustain: 1, release: 0.16, bypass: false },
    lfo: { wave: "sine", rate: 4, pitch: 0, filter: 0, amplitude: 0, bypass: false },
    volume: 0.55,
  };
}

type Point = [time: number, value: number];
export function envelopeValue(points: readonly Point[], time: number) {
  for (let i = 1; i < points.length; i++) {
    const [end, target] = points[i];
    if (time < end) {
      const [start, value] = points[i - 1];
      return value + (target - value) * Math.max(0, (time - start) / (end - start));
    }
  }
  return points.at(-1)![1];
}

function automate(audio: BaseAudioContext, params: AudioParam[]) {
  let points: Point[] = [[0, 0]];
  for (const param of params) param.value = 0;
  return {
    schedule(time: number, ...next: Point[]) {
      const value = envelopeValue(points, time);
      const now = audio.currentTime;
      const current = envelopeValue(points, now);
      const pending = points.filter(([at]) => at > now && at < time);
      points = time > now ? [[now, current], ...pending, [time, value], ...next] : [[time, value], ...next];
      for (const param of params) {
        param.cancelScheduledValues(now);
        param.setValueAtTime(current, now);
        for (const [at, target] of points.slice(1)) param.linearRampToValueAtTime(target, at);
      }
    },
  };
}

export const stages = ["Mixer", "Filter", "Amplifier", "Output"] as const;
export type Stage = typeof stages[number];

export function createSynth(audio: BaseAudioContext, initial: SynthPatch, destination: AudioNode = audio.destination, inspect = true) {
  let patch = initial;
  const buses = Object.fromEntries(stages.map(stage => [stage, audio.createGain()])) as Record<Stage, GainNode>;
  const analyzers = new Map<Stage, AnalyserNode>();
  if (inspect) for (const stage of stages) {
    const analyzer = audio.createAnalyser();
    analyzer.fftSize = 2048;
    buses[stage].connect(analyzer);
    analyzers.set(stage, analyzer);
  }
  const master = audio.createGain();
  const ceiling = audio.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 1001 }, (_, i) =>
    Math.max(-0.32, Math.min(0.32, i / 500 - 1)));
  buses.Amplifier.connect(master).connect(ceiling).connect(buses.Output).connect(destination);
  const pitchLfo = audio.createGain();
  const filterLfo = audio.createGain();
  const tremolo = audio.createGain();
  const lfos = waveforms.map(wave => {
    const source = audio.createOscillator();
    const blend = audio.createGain();
    source.type = wave;
    source.frequency.value = initial.lfo.rate;
    blend.gain.value = Number(wave === initial.lfo.wave);
    source.connect(blend);
    blend.connect(pitchLfo);
    blend.connect(filterLfo);
    blend.connect(tremolo);
    source.start();
    return { wave, source, blend };
  });
  const automation: Record<"cutoff" | "resonance" | "depth", AudioParam[]> = {
    cutoff: [], resonance: [], depth: [filterLfo.gain],
  };
  const edits: ((previous: SynthPatch) => void)[] = [];

  function smooth(param: AudioParam, value: number) {
    param.setTargetAtTime(value, audio.currentTime, fade);
  }

  const voices = createVoices(audio, patch, (mix, pitch) => {
    for (const param of pitch) pitchLfo.connect(param);
    const filterOutput = audio.createGain();
    const dry = audio.createGain();
    mix.connect(dry).connect(filterOutput);
    const envSource = audio.createConstantSource();
    const envDepth = audio.createGain();
    envSource.connect(envDepth);
    envSource.start();
    const filters = filterModes.map(mode => {
      const filter = audio.createBiquadFilter();
      const branch = audio.createGain();
      filter.type = mode;
      automation.cutoff.push(filter.frequency);
      automation.resonance.push(filter.Q);
      branch.gain.value = 0;
      mix.connect(filter).connect(branch).connect(filterOutput);
      envDepth.connect(filter.detune);
      filterLfo.connect(filter.detune);
      return { filter, branch, mode };
    });
    const amplifier = audio.createGain();
    const amplitudeLfo = audio.createGain();
    filterOutput.connect(amplitudeLfo).connect(amplifier).connect(buses.Amplifier);
    tremolo.connect(amplitudeLfo.gain);

    // Meter the note window at each pre-amplifier tap without applying ADSR twice.
    const taps = inspect ? [audio.createGain(), audio.createGain()] : [];
    if (inspect) {
      mix.connect(taps[0]).connect(buses.Mixer);
      filterOutput.connect(taps[1]).connect(buses.Filter);
    }
    const gate = automate(audio, taps.map(tap => tap.gain));
    const amp = automate(audio, [amplifier.gain]);
    const env = automate(audio, [envSource.offset]);
    let onset = 0;
    let playing = false;

    function shape(time: number) {
      const { attack, decay, sustain, bypass } = patch.envelope;
      const peak = onset + Math.max(fade, attack);
      const settle = peak + Math.max(fade, decay);
      const envelope: Point[] = [];
      if (time < peak) envelope.push([peak, 1]);
      envelope.push([Math.max(time + fade, settle), sustain]);
      env.schedule(time, ...envelope);
      if (bypass) amp.schedule(time, [time + fade, 1]);
      else amp.schedule(time, ...envelope);
    }
    function edit(previous: SynthPatch) {
      const { filter } = patch;
      smooth(dry.gain, Number(filter.bypass));
      smooth(envDepth.gain, filter.envelope);
      for (const { filter: node, branch, mode } of filters) {
        smooth(node.frequency, Math.min(filter.cutoff, audio.sampleRate * 0.45));
        smooth(node.Q, filter.resonance);
        smooth(branch.gain, Number(!filter.bypass && filter.mode === mode));
      }
      smooth(amplitudeLfo.gain, 1 - (patch.lfo.bypass ? 0 : patch.lfo.amplitude / 2));
      if (playing && previous.envelope !== patch.envelope)
        shape(Math.max(audio.currentTime, onset));
    }
    edits.push(edit);
    edit(patch);
    return {
      start(time, velocity = 1) {
        onset = time;
        playing = true;
        gate.schedule(time, [time + fade, velocity]);
        shape(time);
      },
      release(time) {
        playing = false;
        const end = time + Math.max(fade, patch.envelope.release);
        env.schedule(time, [end, 0]);
        amp.schedule(time, [patch.envelope.bypass ? time + fade : end, 0]);
        gate.schedule(time, [end, 0]);
        return end;
      },
      silence(time) {
        playing = false;
        env.schedule(time, [time + fade, 0]);
        amp.schedule(time, [time + fade, 0]);
        gate.schedule(time, [time + fade, 0]);
      },
      dispose() {
        envSource.stop();
        for (const node of [envSource, envDepth, dry, filterOutput, amplitudeLfo, amplifier, ...taps])
          node.disconnect();
        for (const { filter, branch } of filters) {
          filter.disconnect();
          branch.disconnect();
        }
      },
    };
  });

  function update(next: SynthPatch) {
    const previous = patch;
    patch = next;
    voices.update(patch);
    for (const { wave, source, blend } of lfos) {
      smooth(source.frequency, patch.lfo.rate);
      smooth(blend.gain, Number(wave === patch.lfo.wave));
    }
    smooth(pitchLfo.gain, patch.lfo.bypass ? 0 : patch.lfo.pitch);
    smooth(filterLfo.gain, patch.lfo.bypass ? 0 : patch.lfo.filter);
    smooth(tremolo.gain, patch.lfo.bypass ? 0 : patch.lfo.amplitude / 2);
    smooth(master.gain, patch.volume * 0.7 / voiceCount);
    for (const edit of edits) edit(previous);
  }
  master.gain.value = 0;
  pitchLfo.gain.value = 0;
  filterLfo.gain.value = 0;
  tremolo.gain.value = 0;
  update(patch);
  return {
    automation, scheduleNote: voices.scheduleNote, noteOn: voices.noteOn, noteOff: voices.noteOff, panic: voices.panic, update, analyzers,
    dispose() {
      voices.dispose();
      for (const { source, blend } of lfos) {
        source.stop();
        source.disconnect();
        blend.disconnect();
      }
      for (const node of [pitchLfo, filterLfo, tremolo, master, ceiling, ...Object.values(buses), ...analyzers.values()])
        node.disconnect();
    },
  };
}

export async function renderSynthNote(patch: SynthPatch, note: number) {
  const rate = 48000;
  const hold = 0.8;
  const length = hold + Math.max(fade, patch.envelope.release) + 0.02;
  const audio = new OfflineAudioContext(1, Math.ceil(length * rate), rate);
  const synth = createSynth(audio, patch, audio.destination, false);
  synth.noteOn("render", note);
  // Suspend just before the release quantum, keeping the same note lifecycle as live playback.
  const suspended = audio.suspend(hold);
  const rendered = audio.startRendering();
  await suspended;
  synth.noteOff("render");
  await audio.resume();
  return { data: (await rendered).getChannelData(0), rate };
}
