import { copySampler, type SamplerSettings } from "./sampler-settings.js";
import { readScore, readScoreTiming, scorePhrase } from "./music-score.js";
import { checkRackScoreClock, rackScoreTimeline, scoreWindows, type RackScoreClock } from "./rack-score.js";
import { readEffect } from "./effects.js";
import { waveforms } from "./synth-voice.js";
import { assetBytes, packPatch, readPatch, type SamplePatch, type EditablePatch } from "./patch-library.js";
import { automationSegment, automationTargets, readLane, type AutomationTarget } from "./rack-automation.js";
import { inserts, rackEcho, rackInsert } from "./rack-effects.js";
import type { Reconstruction } from "./reconstruction.js";
import { sixteenth } from "./acid.js";
import { createInstrument, instrumentState, instruments, parseRackPattern, scoreInstruments, type InstrumentState } from "./rack-instruments.js";
import { stepClock } from "./step-clock.js";

export const rackLimit = 8;
export const synthLimit = 3;
export const physicalTrackLimit = 3;
export const rackAudioLimit = 12 * 1024 * 1024;
export const rackFileLimit = 80 * 1024 * 1024;

export function fitsRackAudio(tracks: readonly InstrumentState[], patch: EditablePatch) {
  const samples = new Set(tracks.flatMap(track => track.patch ? [track.patch] : []));
  if (patch.instrument === "sample") samples.add(patch);
  const bytes = tracks.reduce((total, track) => total + (track.native ? assetBytes(track.native) : 0), 0);
  return bytes + (patch.instrument === "sample" ? 0 : assetBytes(patch)) +
    [...samples].reduce((total, item) => total + assetBytes(item), 0) <= rackAudioLimit;
}

export function copyRackTrack({ patch, native, ...track }: InstrumentState): InstrumentState {
  return { ...structuredClone(track), patch, native: native?.instrument === "sampler"
    ? { ...native, settings: copySampler(native.settings) } : structuredClone(native) };
}

export function trackFromPatch(patch: EditablePatch, id: number) {
  if (patch.instrument === "sampler") {
    const track = instrumentState("sampler", id);
    track.native = { ...patch, settings: copySampler(patch.settings) };
    const root = Math.max(24, Math.min(84, patch.settings.zones[0]?.root ?? 60));
    track.pattern = `${root} . . . . . . . ${root} . . . . . . .`;
    return track;
  }
  if (patch.instrument === "fm" || patch.instrument === "drums" || patch.instrument === "physical" || patch.instrument === "riff") {
    const track = instrumentState(patch.instrument, id);
    track.native = structuredClone(patch);
    return track;
  }
  if (patch.instrument === "acid") {
    const track = instrumentState("acid", id);
    track.native = structuredClone(patch);
    for (const { id: key } of instruments.acid.parameters) {
      const value = patch.settings[key as keyof typeof patch.settings];
      track.parameters[key] = typeof value === "string" ? Number(value === "square") : Number(value);
    }
    return track;
  }
  if (patch.instrument === "synth") {
    const track = instrumentState("synth", id);
    track.native = structuredClone(patch);
    const p = patch.settings;
    Object.assign(track.parameters, {
      wave: waveforms.indexOf(p.oscillators[0].wave), waveB: waveforms.indexOf(p.oscillators[1].wave),
      levelB: p.oscillators[1].level, detune: p.detune, cutoff: p.filter.cutoff, resonance: p.filter.resonance,
      depth: p.lfo.filter, release: p.envelope.release,
    });
    return track;
  }
  const track = instrumentState("sample-patch", id);
  track.patch = patch;
  track.parameters.root = patch.root;
  if (patch.shape) track.parameters.cutoff = patch.shape.cutoff;
  track.pattern = `${patch.root} . . . . . . . ${patch.root} . . . . . . .`;
  return track;
}


export function canAddInstrument(tracks: readonly InstrumentState[], type: InstrumentState["type"]) {
  return tracks.length < rackLimit &&
    (type !== "synth" || tracks.filter(track => track.type === "synth").length < synthLimit) &&
    (type !== "physical" || tracks.filter(track => track.type === "physical").length < physicalTrackLimit);
}

export function audibleTracks(tracks: readonly InstrumentState[], stage = 5) {
  const available = tracks.filter(track => !track.mute && track.layer <= stage);
  const solo = available.some(track => track.solo);
  return available.filter(track => !solo || track.solo);
}

export function arrangementStep(step: number, patternLength: number) {
  const barStart = Math.floor(step % patternLength / 16) * 16;
  return { barStart, index: step % 16 };
}

export function newRack() {
  return { arrangement: undefined as string | undefined, version: 2, bpm: 138, bars: 4, scoreClock: undefined as RackScoreClock | undefined, stage: 5, buildUp: false, echo: true, tracks: (["acid", "kick", "hat", "sample"] as const)
    .map((type, id) => instrumentState(type, id + 1)) };
}
export type RackConfig = ReturnType<typeof newRack>;

export function rackFromReconstruction({ bpm, patch, sequence, mixer }: Pick<Reconstruction, "bpm" | "patch" | "sequence" | "mixer">): RackConfig {
  const config = newRack();
  config.bpm = bpm;
  const [acid, kick, hat, clap] = config.tracks;
  acid.pattern = sequence;
  acid.gain = mixer.acidLevel;
  acid.mute = mixer.acidMute;
  acid.send = mixer.delay ? 0.8 : 0;
  acid.insert = mixer.saturation ? "Saturation" : "Off";
  for (const parameter of instruments.acid.parameters) {
    const setting = patch[parameter.id as keyof typeof patch];
    acid.parameters[parameter.id] = typeof setting === "boolean" ? Number(setting) :
      setting === "square" ? 1 : setting === "sawtooth" ? 0 : Number.isFinite(setting) ? Number(setting) : NaN;
  }
  [kick.pattern, clap.pattern, hat.pattern] = mixer.drums;
  for (const percussion of [kick, hat, clap]) {
    percussion.mute = mixer.drumsMute;
    percussion.gain = mixer.drumsLevel;
  }
  return config;
}

export function copyRack(config: RackConfig): RackConfig {
  return { ...config, scoreClock: structuredClone(config.scoreClock), tracks: config.tracks.map(copyRackTrack) };
}

export function packRack(config: RackConfig) {
  const patches = new Map<SamplePatch, number>();
  const tracks = config.tracks.map(({ patch, ...track }) => {
    if (!patch) return track.native?.instrument === "sampler" ? { ...track, native: packPatch(track.native) } : track;
    if (!patches.has(patch)) patches.set(patch, patches.size);
    return { ...track, patch: patches.get(patch) };
  });
  if (config.scoreClock || tracks.some(track => track.score))
    return { ...config, version: 4, tracks, patches: [...patches.keys()].map(packPatch) };
  return patches.size ? { ...config, version: 3, tracks, patches: [...patches.keys()].map(packPatch) } : { ...config, tracks };
}

export function readRack(text: string): RackConfig {
  if (text.length > rackFileLimit) throw new Error("Rack file is too large.");
  const parsed = JSON.parse(text);
  const value = parsed?.version === 1 ? rackFromReconstruction(parsed) : parsed;
  if (![2, 3, 4].includes(value?.version) || !Array.isArray(value.tracks) || value.tracks.length > rackLimit ||
      !Number.isFinite(value.bpm) || value.bpm < 60 || value.bpm > 180) throw new Error("Invalid Rack configuration.");
  const { bars = 4, stage = 5, buildUp = false, echo = true } = value;
  if (!Number.isInteger(bars) || bars < 1 || bars > 4 ||
      !Number.isInteger(stage) || stage < 1 || stage > 5 || typeof buildUp !== "boolean" || typeof echo !== "boolean")
    throw new Error("Invalid arrangement settings.");
  const portable = value.version >= 3;
  let scoreClock: RackScoreClock | undefined;
  if (value.version === 4 && value.scoreClock !== undefined) {
    const clock = value.scoreClock;
    scoreClock = { ...readScoreTiming(clock), from: clock.from, to: clock.to, speed: clock.speed };
    checkRackScoreClock(scoreClock);
  }
  if (portable && (!Array.isArray(value.patches) || value.patches.length > rackLimit))
    throw new Error("Invalid Rack asset list.");
  const patches: SamplePatch[] = [];
  let bytes = 0;
  for (const packed of portable ? value.patches : []) {
    const patch = readPatch(packed);
    bytes += assetBytes(patch);
    if (bytes > rackAudioLimit) throw new Error("Rack audio exceeds 12 MiB.");
    if (patch.instrument !== "sample") throw Error("Invalid Rack sample asset.");
    patches.push(patch);
  }
  const tracks: InstrumentState[] = [];
  for (const track of value.tracks) {
    if (!track || typeof track.type !== "string" || !Object.hasOwn(instruments, track.type) || !canAddInstrument(tracks, track.type) ||
        !Number.isSafeInteger(track.id) || track.id < 1 || track.id > 1e9 || tracks.some(item => item.id === track.id) ||
        !Number.isFinite(track.gain) || track.gain < 0 || track.gain > 1 ||
        typeof track.pattern !== "string" || typeof track.mute !== "boolean" || typeof track.solo !== "boolean")
      throw new Error("Invalid Rack instrument.");
    const { name } = track;
    if (name !== undefined && (typeof name !== "string" || !name.trim() || name.length > 80))
      throw Error("Invalid Rack track name.");
    const layer = track.layer ?? 1;
    if (!Number.isInteger(layer) || layer < 1 || layer > 4) throw new Error("Invalid layer stage.");
    parseRackPattern(track.type, track.pattern);
    const state = instrumentState(track.type, track.id);
    if (value.version === 4 && track.score !== undefined) {
      if (!scoreInstruments.some(type => type === state.type) || !track.score ||
          (track.score.phrase !== undefined && typeof track.score.phrase !== "string") ||
          (track.score.uniform !== undefined && typeof track.score.uniform !== "boolean"))
        throw Error("Invalid Rack score lane.");
      const document = readScore(track.score.document);
      scorePhrase(document, track.score.phrase);
      state.score = { document, phrase: track.score.phrase, uniform: track.score.uniform };
    }
    if (state.type === "sample-patch") {
      if (!portable || !Number.isInteger(track.patch) || !patches[track.patch])
        throw new Error("A Rack track is missing its sample patch.");
      state.patch = patches[track.patch];
    }
    if (track.native !== undefined) {
      const patch = readPatch(track.native);
      if (patch.instrument === "sample" || patch.instrument !== state.type) throw Error("Invalid Rack native patch.");
      bytes += assetBytes(patch);
      if (bytes > rackAudioLimit) throw new Error("Rack audio exceeds 12 MiB.");
      state.native = patch;
    }
    if (state.type === "sampler" && !state.native) throw Error("A Rack lane is missing its sampler patch.");
    for (const parameter of instruments[state.type].parameters) {
      const setting = track.parameters?.[parameter.id];
      const valid = "choices" in parameter
        ? Number.isInteger(setting) && setting >= 0 && setting < parameter.choices.length
        : Number.isFinite(setting) && setting >= parameter.min && setting <= parameter.max &&
          (parameter.id !== "root" || Number.isInteger(setting));
      if (!valid) throw new Error("Invalid Rack parameter.");
      state.parameters[parameter.id] = setting;
    }
    const { insert = "Off", bypass = false, send = 0 } = track;
    if (!inserts.includes(insert) || typeof bypass !== "boolean" || !Number.isFinite(send) || send < 0 || send > 1)
      throw new Error("Invalid Rack routing.");
    if (track.effect !== undefined) {
      state.effect = readEffect(track.effect);
      if (state.effect.kind !== insert) throw Error("Effect settings do not match the insert.");
    }
    for (const target of automationTargets) {
      const lane = track.automation?.[target];
      if (lane === undefined) continue;
      const parameter = instruments[state.type].parameters.find(item => item.id === target);
      if (!parameter || !("min" in parameter)) throw new Error("Automation target is unavailable.");
      state.automation[target] = readLane(lane?.mode, lane?.points, parameter.min, parameter.max);
    }
    tracks.push({ ...state, ...(name !== undefined && { name }), insert, bypass, send, pattern: track.pattern, gain: track.gain, mute: track.mute, solo: track.solo, layer });
  }
  return { arrangement: typeof value.arrangement === "string" ? value.arrangement : undefined, version: 2, bpm: value.bpm, bars, scoreClock, stage, buildUp, echo, tracks };
}

type SamplerUnavailable = (track: InstrumentState, reason: string) => void;

export function createRackSession(audio: BaseAudioContext, config: RackConfig, start: number, monitor = 1,
  samplerUnavailable?: SamplerUnavailable) {
  const bus = audio.createGain();
  bus.gain.value = Math.max(.03, Math.min(12, monitor));
  const ceiling = audio.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.max(-0.22, Math.min(0.22, i / 512 - 1)));
  const output = audio.createGain();
  output.gain.value = 0.75;
  bus.connect(ceiling).connect(output).connect(audio.destination);
  const key = audio.createGain();
  const sendBus = audio.createGain();
  const shared = rackEcho(audio, sendBus, bus);
  const active = new Map<number, ReturnType<typeof createChannel>>();
  const timeline = config.scoreClock && rackScoreTimeline(config.scoreClock);
  const stepCount = timeline?.stepCount ?? 16 * config.bars;
  const defaultClock: RackScoreClock = { ppq: 4, from: 0, to: 16 * config.bars,
    tempos: [{ tick: 0, us: 60e6 / config.bpm }], meters: [{ tick: 0, beats: 4, unit: 4 }] };
  let scoreBpm = config.bpm, scoreBars = config.bars;
  let duration = sixteenth(config.bpm);
  let effectStep: number | undefined;

  function createChannel(state: InstrumentState) {
    const instrument = createInstrument(audio, state, Math.max(start, audio.currentTime), reason => samplerUnavailable?.(state, reason));
    const gain = audio.createGain();
    gain.gain.value = 0;
    if (state.type === "kick") instrument.output.connect(key);
    const expression = audio.createGain();
    instrument.output.connect(expression);
    const insert = rackInsert(audio, expression, gain, key);
    insert.tempo(audio.currentTime, effectStep ?? timeline?.effectStep(0) ?? duration);
    const send = audio.createGain();
    send.gain.value = 0;
    gain.connect(bus);
    const meter = audio.createAnalyser();
    meter.fftSize = 512;
    gain.connect(meter);
    gain.connect(send).connect(sendBus);
    return { meter, instrument, gain, insert, send, expression, score: state.score,
      windows: state.score && scoreWindows(state.score, config.scoreClock ?? defaultClock), automated: new Set<AutomationTarget>(), pattern: "", bars: [] as ReturnType<typeof parseRackPattern>[] };
  }
  function remove(channel: ReturnType<typeof createChannel>) {
    const now = audio.currentTime;
    channel.gain.gain.setTargetAtTime(0, now, 0.004);
    setTimeout(() => {
      channel.insert.dispose();
      channel.instrument.dispose(audio.currentTime);
      channel.gain.disconnect();
      channel.expression.disconnect();
      channel.send.disconnect();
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
    const effects = !config.buildUp || config.stage >= 5;
    shared.update(effects && config.echo);
    for (const track of config.tracks) {
      const channel = active.get(track.id) ?? createChannel(track);
      active.set(track.id, channel);
      channel.insert.update(effects && !track.bypass ? track.insert : "Off", track.effect);
      channel.send.gain.setTargetAtTime(effects && config.echo ? track.send : 0, audio.currentTime, 0.01);
      channel.gain.gain.setTargetAtTime(audible.has(track.id) ? track.gain * 0.24 : 0, audio.currentTime, 0.01);
      if (channel.pattern !== track.pattern) {
        const events = parseRackPattern(track.type, track.pattern);
        channel.bars = Array.from({ length: events.length / 16 }, (_, bar) => events.slice(bar * 16, (bar + 1) * 16));
        channel.pattern = track.pattern;
      }
    }
  }
  sync();
  function stepDuration(step: number) {
    if (timeline) return timeline.duration(step);
    if (step % 16 === 0) {
      duration = sixteenth(config.bpm);
      if (scoreBpm !== config.bpm || scoreBars !== config.bars) {
        scoreBpm = config.bpm;
        scoreBars = config.bars;
        defaultClock.tempos[0].us = duration * 4e6;
        defaultClock.to = 16 * config.bars;
        for (const channel of active.values()) if (channel.score)
          channel.windows = scoreWindows(channel.score, defaultClock);
      }
    }
    return duration;
  }
  function schedule(step: number, time: number, length: number) {
    // A clipped score window still belongs to the same musical tempo.
    const tempoStep = timeline?.effectStep(step) ?? length;
    const tempoChanged = tempoStep !== effectStep;
    if (tempoChanged) {
      effectStep = tempoStep;
      shared.tempo(time, tempoStep);
    }
    for (const { instrument, bars, insert, automated, windows, expression } of active.values()) {
      if (tempoChanged) insert.tempo(time, tempoStep);
      const state = instrument.state;
      if (instrument.automation) for (const target of automationTargets) {
        const params = instrument.automation[target];
        if (!params) continue;
        const lane = state.automation[target];
        if (!lane && !automated.delete(target)) continue;
        const base = state.parameters[target];
        const [from, to] = lane ? automationSegment(lane, step, config.bars, base) : [base, base];
        for (const param of params) {
          param.setValueAtTime(from, time);
          if (from !== to) param.linearRampToValueAtTime(to, time + length);
        }
        if (lane) automated.add(target);
      }
      if (windows) {
        const window = windows[step];
        if (!window) continue;
        for (const event of window.expression) expression.gain.setValueAtTime(event.value, time + event.offset);
        for (const event of window.notes)
          instrument.scheduleNote?.(event.pitch, time + event.offset, event.duration, event.velocity, event.accent, event.glide);
      } else {
        const { barStart, index } = arrangementStep(step, bars.length * 16);
        instrument.schedule(bars[barStart / 16], index, time, length);
      }
    }
  }
  return {
    sync, schedule, stepDuration, stepCount,
    meter(id: number) { return active.get(id)?.meter; },
    setSamplerZones(id: number, zones: SamplerSettings["zones"]) { active.get(id)?.instrument.setSamplerZones?.(zones); },
    patch(id: number) { active.get(id)?.instrument.update(); },
    reset(id: number) {
      const channel = active.get(id);
      if (channel) {
        active.delete(id);
        remove(channel);
      }
      sync();
    },
    dispose() {
      output.gain.setTargetAtTime(0, audio.currentTime, 0.004);
      for (const channel of active.values()) remove(channel);
      active.clear();
      setTimeout(() => {
        key.disconnect();
        shared.dispose();
        bus.disconnect();
        ceiling.disconnect();
        output.disconnect();
      }, 40);
    },
  };
}


export function rackPlaybackStep(step: number, bar?: number) {
  return bar === undefined ? step : bar * 16 + step % 16;
}

export function startRack(audio: BaseAudioContext, config: RackConfig, onStep = (_step: number, _time: number) => {}, loop = true, monitor = 1, loopBar?: number, samplerUnavailable?: SamplerUnavailable) {
  const session = createRackSession(audio, config, audio.currentTime, monitor, samplerUnavailable);
  const start = audio.currentTime + 0.05;
  let requestedBar = config.scoreClock ? undefined : loopBar;
  let activeBar = requestedBar;
  const stop = stepClock(audio, start, session.stepCount, session.stepDuration, (step, at, length) => {
    if (step % 16 === 0) activeBar = requestedBar;
    const position = rackPlaybackStep(step, activeBar);
    onStep(position, at);
    session.schedule(position, at, length);
  }, loop, 0.15);
  return {
    ...session,
    loopBar(bar?: number) { requestedBar = config.scoreClock ? undefined : bar; },
    dispose() {
      stop();
      session.dispose();
    },
  };
}
