import { sixteenth } from "./acid.js";
import { createInstrument, instrumentState, instruments, parseRackPattern, type InstrumentState } from "./rack-instruments.js";
import { stepClock } from "./step-clock.js";

export const rackLimit = 8;
export const synthLimit = 3;

export function canAddInstrument(tracks: readonly InstrumentState[], type: InstrumentState["type"]) {
  return tracks.length < rackLimit &&
    (type !== "synth" || tracks.filter(track => track.type === "synth").length < synthLimit);
}

export function audibleTracks(tracks: readonly InstrumentState[], stage = 4) {
  const available = tracks.filter(track => !track.mute && track.layer <= stage);
  const solo = available.some(track => track.solo);
  return available.filter(track => !solo || track.solo);
}

export function arrangementStep(step: number, patternLength: number) {
  const barStart = Math.floor(step % patternLength / 16) * 16;
  return { barStart, index: step % 16 };
}

export function newRack() {
  return { version: 2, bpm: 138, bars: 4, stage: 4, buildUp: false, tracks: (["acid", "kick", "hat", "sample"] as const)
    .map((type, id) => instrumentState(type, id + 1)) };
}
export type RackConfig = ReturnType<typeof newRack>;

export function readRack(text: string): RackConfig {
  const value = JSON.parse(text);
  if (value?.version !== 2 || !Array.isArray(value.tracks) ||
      !Number.isFinite(value.bpm) || value.bpm < 60 || value.bpm > 180) throw new Error("Invalid Rack configuration.");
  const { bars = 4, stage = 4, buildUp = false } = value;
  if (!Number.isInteger(bars) || bars < 1 || bars > 4 ||
      !Number.isInteger(stage) || stage < 1 || stage > 4 || typeof buildUp !== "boolean")
    throw new Error("Invalid arrangement settings.");
  const tracks: InstrumentState[] = [];
  for (const track of value.tracks) {
    if (!track || !Object.hasOwn(instruments, track.type) || !canAddInstrument(tracks, track.type) ||
        !Number.isSafeInteger(track.id) || track.id < 1 || track.id > 1e9 || tracks.some(item => item.id === track.id) ||
        !Number.isFinite(track.gain) || track.gain < 0 || track.gain > 1 ||
        typeof track.pattern !== "string" || typeof track.mute !== "boolean" || typeof track.solo !== "boolean")
      throw new Error("Invalid Rack instrument.");
    const layer = track.layer ?? 1;
    if (!Number.isInteger(layer) || layer < 1 || layer > 4) throw new Error("Invalid layer stage.");
    parseRackPattern(track.type, track.pattern);
    const state = instrumentState(track.type, track.id);
    for (const parameter of instruments[state.type].parameters) {
      const setting = track.parameters?.[parameter.id];
      const valid = "choices" in parameter
        ? Number.isInteger(setting) && setting >= 0 && setting < parameter.choices.length
        : Number.isFinite(setting) && setting >= parameter.min && setting <= parameter.max;
      if (!valid) throw new Error("Invalid Rack parameter.");
      state.parameters[parameter.id] = setting;
    }
    tracks.push({ ...state, pattern: track.pattern, gain: track.gain, mute: track.mute, solo: track.solo, layer });
  }
  return { version: 2, bpm: value.bpm, bars, stage, buildUp, tracks };
}

export function startRack(audio: BaseAudioContext, config: RackConfig, onStep = (_step: number, _time: number) => {}) {
  const bus = audio.createGain();
  const ceiling = audio.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.max(-0.22, Math.min(0.22, i / 512 - 1)));
  const output = audio.createGain();
  output.gain.value = 0.75;
  bus.connect(ceiling).connect(output).connect(audio.destination);
  const active = new Map<number, ReturnType<typeof createChannel>>();
  const start = audio.currentTime + 0.05;
  let duration = sixteenth(config.bpm);

  function createChannel(state: InstrumentState) {
    const instrument = createInstrument(audio, state, Math.max(start, audio.currentTime));
    const gain = audio.createGain();
    gain.gain.value = 0;
    instrument.output.connect(gain).connect(bus);
    return { instrument, gain, pattern: "", bars: [] as ReturnType<typeof parseRackPattern>[] };
  }
  function remove(channel: ReturnType<typeof createChannel>) {
    const now = audio.currentTime;
    channel.gain.gain.setTargetAtTime(0, now, 0.004);
    setTimeout(() => {
      channel.instrument.dispose(audio.currentTime);
      channel.gain.disconnect();
    }, 30);
  }
  function sync() {
    const ids = new Set(config.tracks.map(track => track.id));
    for (const [id, channel] of active) {
      if (!ids.has(id)) {
        active.delete(id);
        remove(channel);
      }
    }
    const audible = new Set(audibleTracks(config.tracks, config.stage).map(track => track.id));
    for (const track of config.tracks) {
      const channel = active.get(track.id) ?? createChannel(track);
      active.set(track.id, channel);
      channel.gain.gain.setTargetAtTime(audible.has(track.id) ? track.gain * 0.32 : 0, audio.currentTime, 0.01);
      if (channel.pattern !== track.pattern) {
        const events = parseRackPattern(track.type, track.pattern);
        channel.bars = Array.from({ length: events.length / 16 }, (_, bar) => events.slice(bar * 16, (bar + 1) * 16));
        channel.pattern = track.pattern;
      }
    }
  }
  sync();
  const stop = stepClock(audio, start, 16 * config.bars, step => {
    if (step % 16 === 0) duration = sixteenth(config.bpm);
    return duration;
  }, (step, time, length) => {
    onStep(step, time);
    for (const { instrument, bars } of active.values()) {
      const { barStart, index } = arrangementStep(step, bars.length * 16);
      instrument.schedule(bars[barStart / 16], index, time, length);
    }
  });
  return {
    sync,
    patch(id: number) { active.get(id)?.instrument.update(); },
    dispose() {
      stop();
      output.gain.setTargetAtTime(0, audio.currentTime, 0.004);
      for (const channel of active.values()) remove(channel);
      active.clear();
      setTimeout(() => { bus.disconnect(); ceiling.disconnect(); output.disconnect(); }, 40);
    },
  };
}
