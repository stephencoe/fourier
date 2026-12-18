import { readSampler, recordingBytes, samplerBytes, samplerCount, samplerRecording, samplerSettings, samplerZone,
  type SamplerRecording, type SamplerSettings, type SamplerZone } from "./sampler-settings.js";
import { soundAsset } from "./workspace.js";

const sfzLimit = 128 * 1024;
type Opcodes = Record<string, string>;
const supported = new Set("sample default_path key lokey hikey pitch_keycenter lovel hivel offset end loop_mode loop_start loop_end tune volume seq_length seq_position ampeg_attack ampeg_decay ampeg_sustain ampeg_release".split(" "));

function cleanPath(path: string) {
  const clean = path.replaceAll("\\", "/").replace(/^\.\//, "").replace(/\/$/, "");
  if (!clean || clean.length > 512 || /[:?\x00-\x1f]/.test(clean) ||
      clean.split("/").some(part => !part || part === "." || part === "..")) throw Error("Use relative SFZ sample paths inside the selected folder.");
  return clean;
}

export function sfzRegions(text: string) {
  if (text.length > sfzLimit) throw Error("Select an SFZ up to 128 KiB.");
  const input = text.replace(/\/\*[^]*?\*\//g, " ").replace(/\/\/[^\r\n]*/g, " ");
  const tokens = /<([\w]+)>|([\w]+)\s*=\s*/g;
  const matches = [...input.matchAll(tokens)];
  const regions: Opcodes[] = [];
  let header: Opcodes | undefined, control: Opcodes = {}, global: Opcodes = {}, group: Opcodes = {};
  if (!matches.length || input.slice(0, matches[0].index).trim()) throw Error("Expected an SFZ header.");
  for (const [i, match] of matches.entries()) {
    const value = input.slice(match.index + match[0].length, matches[i + 1]?.index).trim();
    if (match[1]) {
      if (value) throw Error("Unsupported SFZ syntax after " + match[0]);
      switch (match[1].toLowerCase()) {
        case "control": header = control = {}; break;
        case "global": header = global = {}; group = {}; break;
        case "group": header = group = {}; break;
        case "region":
          if (regions.length === samplerCount) throw Error("Use up to 128 SFZ regions.");
          header = { ...control, ...global, ...group };
          regions.push(header);
          break;
        default: throw Error("Unsupported SFZ header " + match[0]);
      }
    } else {
      const key = match[2].toLowerCase();
      if (!supported.has(key) || !value || !header || (header === control && key !== "default_path"))
        throw Error("Unsupported SFZ opcode or value: " + key);
      header[key] = value;
    }
  }
  if (!regions.length || regions.some(region => !region.sample)) throw Error("Each SFZ region needs a sample.");
  return regions;
}

function sourcePath(zone: Opcodes) {
  const prefix = zone.default_path ? cleanPath(zone.default_path) + "/" : "";
  return cleanPath(prefix + zone.sample.replaceAll("\\", "/"));
}

function numeric(opcodes: Opcodes, key: string, fallback: number) {
  if (opcodes[key] === undefined) return fallback;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(opcodes[key])) throw Error("Invalid SFZ " + key);
  return Number(opcodes[key]);
}

function pitch(opcodes: Opcodes, key: string, fallback: number) {
  const value = opcodes[key];
  const note = value?.match(/^([a-g])([#b]?)(-?\d+)$/i);
  if (!note) return numeric(opcodes, key, fallback);
  const semitone = [9, 11, 0, 2, 4, 5, 7][note[1].toLowerCase().charCodeAt(0) - 97];
  return 12 * (Number(note[3]) + 1) + semitone + (note[2] === "#" ? 1 : note[2] === "b" ? -1 : 0);
}

export function mapSfz(regions: Opcodes[], recordings: Map<string, SamplerRecording>): SamplerSettings {
  const settings = samplerSettings();
  settings.recordings = [...recordings.values()];
  const paths = [...recordings.keys()];
  const sequences = new Map<string, { first: number; count: number; number: number; items: { order: number; zone: SamplerZone }[] }>();
  const envelope = (record: Opcodes) => ({
    attack: Math.max(.002, numeric(record, "ampeg_attack", settings.envelope.attack)),
    decay: Math.max(.002, numeric(record, "ampeg_decay", settings.envelope.decay)),
    sustain: numeric(record, "ampeg_sustain", 100) / 100,
    release: Math.max(.005, numeric(record, "ampeg_release", settings.envelope.release)),
  });
  const firstEnvelope = envelope(regions[0]);
  for (const region of regions) {
    if (JSON.stringify(envelope(region)) !== JSON.stringify(firstEnvelope))
      throw Error("The current SFZ import uses one shared amplitude envelope.");
    const index = paths.indexOf(sourcePath(region));
    if (index < 0) throw Error("Missing SFZ recording: " + sourcePath(region));
    const key = pitch(region, "key", 60);
    const zone = samplerZone(index, settings.recordings[index].data.length, pitch(region, "pitch_keycenter", key));
    zone.low = pitch(region, "lokey", region.key === undefined ? 0 : key);
    zone.high = pitch(region, "hikey", region.key === undefined ? 127 : key);
    zone.quiet = numeric(region, "lovel", 1);
    zone.loud = numeric(region, "hivel", 127);
    zone.start = numeric(region, "offset", 0);
    zone.end = numeric(region, "end", zone.end - 1) + 1;
    if (region.tune !== undefined) zone.tune = numeric(region, "tune", 0);
    if (region.volume !== undefined) zone.gain = 10 ** (numeric(region, "volume", 0) / 20);
    const mode = region.loop_mode ?? "no_loop";
    if (mode === "loop_continuous") {
      const start = numeric(region, "loop_start", NaN);
      const end = numeric(region, "loop_end", NaN) + 1;
      zone.loop = { start, end };
    } else if (mode !== "no_loop") throw Error("Supported SFZ loop modes are no_loop and loop_continuous.");
    const count = numeric(region, "seq_length", 1), order = numeric(region, "seq_position", 1);
    if (!Number.isInteger(count) || count < 1 || count > 128 || !Number.isInteger(order) || order < 1 || order > count)
      throw Error("Invalid SFZ round-robin position.");
    if (count > 1) {
      const key = [zone.low, zone.high, zone.quiet, zone.loud].join("/");
      const sequence = sequences.get(key) ?? { first: settings.zones.length, count, number: sequences.size + 1, items: [] };
      if (sequence.count !== count || sequence.items.some(item => item.order === order))
        throw Error("SFZ round-robin positions must be unique within a key and velocity range.");
      zone.cycle = sequence.number;
      sequence.items.push({ order, zone });
      sequences.set(key, sequence);
      if (sequence.items.length === 1) settings.zones.push(zone);
    } else settings.zones.push(zone);
  }
  for (const sequence of [...sequences.values()].reverse()) {
    if (sequence.items.length !== sequence.count) throw Error("An SFZ round-robin sequence is incomplete.");
    settings.zones.splice(sequence.first, 1, ...sequence.items.sort((a, b) => a.order - b.order).map(item => item.zone));
  }
  settings.envelope = firstEnvelope;
  return readSampler(settings);
}

export function readSfzWav(bytes: ArrayBuffer, maxBytes = samplerBytes) {
  const view = new DataView(bytes);
  const id = (at: number) => view.getUint32(at, false);
  if (view.byteLength < 44 || id(0) !== 0x52494646 || id(8) !== 0x57415645) throw Error("SFZ samples must be PCM WAV.");
  const limit = view.getUint32(4, true) + 8;
  if (limit > view.byteLength) throw Error("Truncated WAV file.");
  let format = -1, start = -1, size = 0;
  for (let at = 12; at + 8 <= limit;) {
    const length = view.getUint32(at + 4, true);
    const end = at + 8 + length;
    if (end > limit) throw Error("Truncated WAV chunk.");
    if (id(at) === 0x666d7420 && length >= 16) format = at + 8;
    if (id(at) === 0x64617461) { start = at + 8; size = length; }
    at = end + length % 2;
  }
  if (format < 0 || start < 0) throw Error("Missing WAV format or audio data.");
  const channels = view.getUint16(format + 2, true), rate = view.getUint32(format + 4, true);
  const frameSize = view.getUint16(format + 12, true), bits = view.getUint16(format + 14, true);
  if (view.getUint16(format, true) !== 1 || ![16, 24].includes(bits) || channels < 1 ||
      channels > 2 || rate < 8000 || rate > 48000 || frameSize !== channels * bits / 8 ||
      !size || size % frameSize || size / frameSize > rate * 30)
    throw Error("SFZ samples must be mono or stereo 16/24-bit PCM WAV, 8–48 kHz, up to 30 seconds.");
  const frames = size / frameSize;
  if (frames * 4 > maxBytes) throw Error("Sampler audio exceeds 6 MiB.");
  const data = Float32Array.from({ length: frames }, (_, index) => {
    let sum = 0;
    for (let channel = 0; channel < channels; channel++) {
      const at = start + index * frameSize + channel * bits / 8;
      sum += (bits === 16 ? view.getInt16(at, true) : (view.getInt16(at + 1, true) << 8) | view.getUint8(at)) / 2 ** (bits - 1);
    }
    return sum / channels;
  });
  return { data, rate };
}

export async function importSfz(files: File[], signal: AbortSignal) {
  if (!files.length || files.length > 512) throw Error("Select one SFZ and up to 511 companion files.");
  const definitions = files.filter(file => /\.sfz$/i.test(file.name));
  if (definitions.length !== 1) throw Error("Select exactly one SFZ instrument definition and its recordings.");
  const [definition] = definitions;
  if (definition.size > sfzLimit) throw Error("Select an SFZ up to 128 KiB.");
  const regions = sfzRegions(await definition.text());
  const relative = definition.webkitRelativePath ?? "";
  const parent = relative.slice(0, relative.lastIndexOf("/") + 1);
  const local = new Map<string, File>();
  for (const file of files) {
    if (!file.webkitRelativePath || file.webkitRelativePath.startsWith(parent))
      local.set(file.webkitRelativePath ? file.webkitRelativePath.slice(parent.length) : file.name, file);
  }
  const recordings = new Map<string, SamplerRecording>();
  for (const path of new Set(regions.map(sourcePath))) {
    signal.throwIfAborted();
    const basename = path.split("/").at(-1)!;
    const file = local.get(path) ?? (!parent && local.get(basename));
    if (!file) throw Error("Missing SFZ sample: " + path);
    if (file.size > 8 * 1024 ** 2) throw Error("Each SFZ sample must be at most 8 MiB.");
    const { data, rate } = readSfzWav(await file.arrayBuffer(), samplerBytes - recordingBytes([...recordings.values()]));
    recordings.set(path, samplerRecording(soundAsset(path, data, rate, "file", undefined, "Imported local SFZ sample")));
  }
  return { settings: mapSfz(regions, recordings), name: definition.name.slice(0, -4).slice(0, 80) || "Local SFZ" };
}
