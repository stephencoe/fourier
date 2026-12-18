import type { NativePatch } from "./native-patch.js";
import { readSampler, samplerRecording, samplerSettings, samplerZone, type SamplerZone } from "./sampler-settings.js";
import { soundAsset } from "./workspace.js";

type Instrument = { name: string; credit: string; notes: { root: number; files: string[] }[];
  low: number; high: number; mode: "velocity" | "cycle" | "single"; level: number };
export const recordedInstruments = {
  piano: {
    name: "Salamander piano", low: 43, high: 88, mode: "velocity", level: 2,
    credit: "Salamander Grand Piano v3 by Alexander Holm · CC BY 3.0 · selection downmixed, trimmed and encoded by Fourier. Source: https://github.com/sfzinstruments/SalamanderGrandPiano · License: https://creativecommons.org/licenses/by/3.0/",
    notes: [["A2", 45], ["C3", 48], ["Fs3", 54], ["C4", 60], ["Fs4", 66], ["C5", 72], ["Fs5", 78], ["C6", 84]]
      .map(([name, root]) => ({ root: Number(root), files: [5, 11].map(layer => `piano-${name}-${layer}`) })),
  },
  guitar: {
    name: "FreePats electric guitar · DI", low: 36, high: 85, mode: "cycle", level: 2.7,
    credit: "Electric Guitar FSBS (direct) by FreePats · CC0 1.0 · bridge pickup takes selected, shortened and encoded by Fourier. Source: https://github.com/freepats/electric-guitar-FSBS-direct · License: https://creativecommons.org/publicdomain/zero/1.0/",
    notes: [
      { root: 40, files: ["guitar-E2_s1_01"] }, { root: 52, files: ["guitar-E3_s3_01"] },
      { root: 59, files: ["guitar-B3_s5_01"] }, { root: 64, files: ["guitar-E4_s6_01"] },
      { root: 67, files: ["guitar-G4_s6_01", "guitar-G4_s6_02"] },
      { root: 71, files: ["guitar-B4_s6_01", "guitar-B4_s6_02"] },
      { root: 74, files: ["guitar-D5_s6_01", "guitar-D5_s6_02"] }, { root: 80, files: ["guitar-Gs5_s6_01"] },
    ],
  },
  bass: {
    name: "FreePats electric bass · fingered", low: 26, high: 46, mode: "single", level: 1.65,
    credit: "Finger Bass YR by Andrea Biasior, edited by Roberto of FreePats · CC0 1.0 · selection shortened and encoded by Fourier. Source: https://github.com/freepats/electric-bass-YR · License: https://creativecommons.org/publicdomain/zero/1.0/",
    notes: [[28, "E"], [31, "G"], [33, "A"], [36, "C"], [39, "Ds"]]
      .map(([root, name]) => ({ root: Number(root), files: ["bass-" + name] })),
  },
} satisfies Record<string, Instrument>;

export type RecordedInstrument = keyof typeof recordedInstruments;
type SamplerPatch = Extract<NativePatch, { instrument: "sampler" }>;

export async function loadRecordedInstrument(id: RecordedInstrument, signal: AbortSignal): Promise<SamplerPatch> {
  const definition: Instrument = recordedInstruments[id];
  const settings = samplerSettings();
  settings.credit = definition.credit;
  const decoder = new OfflineAudioContext(1, 1, 32000);
  const base = new URL("recordings/", document.baseURI);
  for (const [i, { root, files }] of definition.notes.entries()) {
    const low = i ? Math.floor((definition.notes[i - 1].root + root) / 2) + 1 : definition.low;
    const high = i + 1 < definition.notes.length ? Math.floor((root + definition.notes[i + 1].root) / 2) : definition.high;
    for (const [variant, file] of files.entries()) {
      signal.throwIfAborted();
      const response = await fetch(new URL(file + ".mp3", base), { signal });
      if (!response.ok) throw Error("Could not load recording " + file);
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength > 48 * 1024) throw Error("A library recording exceeds 48 KiB.");
      const decoded = await decoder.decodeAudioData(bytes);
      if (decoded.duration > 3 || decoded.numberOfChannels !== 1) throw Error("Invalid library audio.");
      const data = decoded.getChannelData(0).map(sample => Math.min(1, Math.max(-1, sample)));
      const index = settings.recordings.length;
      const zone: SamplerZone = { ...samplerZone(index, data.length, root), low, high, gain: definition.level };
      if (definition.mode === "cycle" && files.length > 1) zone.cycle = i + 1;
      if (definition.mode === "velocity") {
        zone.quiet = variant ? 77 : 1;
        zone.loud = variant ? 127 : 76;
      }
      settings.zones.push(zone);
      const asset = soundAsset(file, data, decoded.sampleRate, "library", undefined, definition.credit);
      settings.recordings.push(samplerRecording({ ...asset, id: "fourier/" + file, originId: "fourier/" + file }));
    }
  }
  signal.throwIfAborted();
  settings.envelope.attack = .002;
  settings.envelope.release = id === "piano" ? .26 : .09;
  return { version: 2, id: "fourier/" + id, name: definition.name, instrument: "sampler", settings: readSampler(settings) };
}
