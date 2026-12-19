import { preservePitchIssue } from "./sample-pitch.js";
import { soundAsset, type SoundAsset } from "./workspace.js";

export const samplerBytes = 6 * 1024 ** 2;
export const samplerCount = 128;
export const samplerVoices = 16;

export interface SamplerRecording {
  name: string;
  rate: number;
  data: Float32Array;
  source?: Pick<SoundAsset, "id" | "originId" | "parentId" | "provenance" | "history">;
}

export function samplerRecording({ name, data, rate, id, originId, parentId, provenance, history }: SoundAsset): SamplerRecording {
  return { name, data, rate, source: { id, originId, parentId, provenance, history } };
}

export function recordingAsset(recording: SamplerRecording): SoundAsset {
  const { name, data, rate, source } = recording;
  if (!source) return soundAsset(name, data, rate, "file");
  return { name, data, rate, channels: 1, duration: data.length / rate, ...source };
}

export interface SamplerZone {
  name?: string;
  recording: number;
  root: number;
  low: number;
  high: number;
  quiet: number;
  loud: number;
  start: number;
  end: number;
  loop?: { start: number; end: number };
  cycle: number;
  tune?: number;
  oneShot?: true;
  pitchMode?: "preserve";
  gain?: number;
}

export const performanceViews = ["pads", "keyboard"] as const;
export type PerformanceView = typeof performanceViews[number];

export interface SamplerSettings {
  recordings: SamplerRecording[];
  zones: SamplerZone[];
  envelope: { attack: number; decay: number; sustain: number; release: number };
  filter: { cutoff: number; resonance: number; bypass: boolean };
  polyphony: number;
  credit?: string;
  auditionOctave?: number;
  builderView?: "pads" | "keyboard";
  performanceView?: PerformanceView;
}

export function samplerSettings(): SamplerSettings {
  return {
    recordings: [], zones: [],
    envelope: { attack: .008, decay: .2, sustain: 1, release: .16 },
    filter: { cutoff: 16000, resonance: .707, bypass: true }, polyphony: 12,
  };
}

export function samplerZone(recording: number, end: number, root = 60): SamplerZone {
  return { recording, root, low: 0, high: 127, quiet: 1, loud: 127, start: 0, end, cycle: 0 };
}

export const recordingBytes = (recordings: SamplerRecording[]) =>
  recordings.reduce((sum, recording) => sum + recording.data.byteLength, 0);

// Recordings are immutable during editing and can be shared by independent lanes.
export function copySampler(settings: SamplerSettings): SamplerSettings {
  const { recordings, ...mapping } = settings;
  return { ...structuredClone(mapping), recordings: [...recordings] };
}

export function readSampler(value: unknown): SamplerSettings {
  const record = (input: unknown) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("Invalid sampler settings.");
    return input as Record<string, unknown>;
  };
  const number = (input: unknown, min: number, max: number, integer = false) => {
    if (typeof input !== "number" || !Number.isFinite(input) || input < min || input > max ||
        (integer && !Number.isInteger(input))) throw Error("Sampler value out of range.");
    return input;
  };
  const integer = (input: unknown, min: number, max: number) => number(input, min, max, true);
  const label = (input: unknown, max: number) => {
    if (typeof input !== "string" || !input.trim() || input.length > max) throw Error("Invalid recording name or credit.");
    return input;
  };
  const p = record(value);
  if (!Array.isArray(p.recordings) || !p.recordings.length || p.recordings.length > samplerCount ||
      !Array.isArray(p.zones) || !p.zones.length || p.zones.length > samplerCount)
    throw Error("Use 1–128 recordings and 1–128 sample zones.");
  let bytes = 0;
  const recordings = p.recordings.map(value => {
    const { name, rate: inputRate, data, source } = record(value);
    const rate = integer(inputRate, 8000, 96000);
    if ((!Array.isArray(data) && !(data instanceof Float32Array)) || !data.length || data.length > rate * 30)
      throw Error("Invalid sample recording.");
    bytes += data.length * Float32Array.BYTES_PER_ELEMENT;
    if (bytes > samplerBytes) throw Error("Sampler audio exceeds 6 MiB.");
    for (const frame of data) number(frame, -1, 1);
    const recording: SamplerRecording = { name: label(name, 512), rate, data: data instanceof Float32Array ? data : Float32Array.from(data) };
    if (source !== undefined) {
      const { id, originId, parentId, provenance, history } = record(source);
      if (typeof provenance !== "string" ||
          !["microphone", "file", "library", "synthesis", "experiment"].includes(provenance) ||
          !Array.isArray(history) || history.length > 16)
        throw Error("Invalid recording lineage.");
      recording.source = {
        id: label(id, 128), originId: label(originId, 128),
        ...(parentId !== undefined && { parentId: label(parentId, 128) }),
        provenance: provenance as SoundAsset["provenance"], history: history.map(step => label(step, 2048)),
      };
    }
    return recording;
  });
  const zones = p.zones.map(value => {
    const z = record(value);
    const recording = integer(z.recording, 0, recordings.length - 1);
    const length = recordings[recording].data.length;
    const start = integer(z.start, 0, length - 1);
    const end = integer(z.end, start + 1, length);
    const low = integer(z.low, 0, 127);
    const quiet = integer(z.quiet, 1, 127);
    const zone: SamplerZone = {
      recording, start, end, low, quiet, root: integer(z.root, 0, 127),
      high: integer(z.high, low, 127), loud: integer(z.loud, quiet, 127), cycle: integer(z.cycle, 0, 128),
      ...(z.name !== undefined && { name: label(z.name, 80) }),
      ...(z.tune !== undefined && { tune: number(z.tune, -1200, 1200) }),
      ...(z.gain !== undefined && { gain: number(z.gain, 0, 4) }),
    };
    if (z.oneShot !== undefined) {
      if (z.oneShot !== true || z.loop !== undefined) throw Error("Invalid one-shot mapping.");
      zone.oneShot = true;
    }
    if (z.loop !== undefined) {
      const loop = record(z.loop);
      const first = integer(loop.start, start, end - 2);
      zone.loop = { start: first, end: integer(loop.end, first + 2, end) };
    }
    if (z.pitchMode !== undefined) {
      if (z.pitchMode !== "preserve") throw Error("Invalid sampler pitch processing mode.");
      const issue = preservePitchIssue(end - start, recordings[recording].rate, 1, !!zone.loop);
      if (issue) throw Error(issue);
      zone.pitchMode = "preserve";
    }
    return zone;
  });
  const builderView = p.builderView;
  if (builderView !== undefined) {
    if (builderView !== "pads" && builderView !== "keyboard") throw Error("Invalid instrument presentation.");
    if (zones.length > 8 ||
        new Set(zones.map(zone => zone.low)).size !== zones.length ||
        zones.some(zone => zone.low !== zone.high || zone.low < 60 || zone.low > 67))
      throw Error("Invalid drum pad mapping.");
  }
  const performanceView = performanceViews.find(view => view === p.performanceView);
  const envelope = record(p.envelope);
  const filter = record(p.filter);
  if (typeof filter.bypass !== "boolean") throw Error("Invalid sampler filter.");
  return {
    recordings, zones,
    ...(builderView !== undefined && { builderView }),
    ...(performanceView && { performanceView }),
    ...(p.auditionOctave !== undefined && { auditionOctave: integer(p.auditionOctave, 0, 9) }),
    polyphony: integer(p.polyphony, 1, samplerVoices),
    envelope: {
      attack: number(envelope.attack, .002, 2), decay: number(envelope.decay, .002, 4),
      sustain: number(envelope.sustain, 0, 1), release: number(envelope.release, .005, 4),
    },
    filter: { cutoff: number(filter.cutoff, 80, 20000), resonance: number(filter.resonance, .1, 14), bypass: filter.bypass },
    ...(p.credit !== undefined && { credit: label(p.credit, 2048) }),
  };
}

export function zoneSelector(zones: SamplerZone[]) {
  const counts = new Map<number, number>();
  return (note: number, velocity: number) => {
    const matches = zones.filter(z => note >= z.low && note <= z.high && velocity >= z.quiet && velocity <= z.loud);
    const first = matches[0];
    if (!first?.cycle) return first;
    const options = matches.filter(z => z.cycle === first.cycle);
    const next = counts.get(first.cycle) ?? 0;
    counts.set(first.cycle, (next + 1) % options.length);
    return options[next % options.length];
  };
}

export function singleZoneSettings(settings: SamplerSettings, zone: SamplerZone): SamplerSettings {
  const recording = settings.recordings[zone.recording];
  const originId = recording.source?.originId;
  const origin = originId && settings.recordings.find(item => item.source?.id === originId);
  return { ...settings, recordings: origin && origin !== recording ? [recording, origin] : [recording],
    zones: [{ ...zone, recording: 0 }] };
}

export function samplerPitchRatio(zone: SamplerZone, note: number) {
  return 2 ** ((note - zone.root + (zone.tune ?? 0) / 100) / 12);
}

export function samplerRegionSeconds(recording: SamplerRecording, zone: SamplerZone, note: number) {
  return (zone.end - zone.start) / recording.rate /
    (zone.pitchMode === "preserve" ? 1 : samplerPitchRatio(zone, note));
}
