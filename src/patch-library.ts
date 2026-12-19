import { readSampleShape, type SampleShape } from "./sample-shape.js";
import { readNativePatch, type NativePatch } from "./native-patch.js";
import { readSampler, recordingBytes, type SamplerSettings, type SamplerZone } from "./sampler-settings.js";
import type { SoundAsset } from "./workspace.js";

export interface SamplePatch {
  readonly version: 1;
  readonly id: string;
  readonly name: string;
  readonly instrument: "sample";
  readonly root: number;
  readonly auditionOctave?: number;
  readonly shape?: SampleShape;
  readonly sound: SoundAsset;
  readonly original: SoundAsset;
}

export type EditablePatch = SamplePatch | NativePatch;

export const sampleSpeed = (note: number, root: number) => 2 ** ((note - root) / 12);

export const patchLimit = 24;
export const libraryByteLimit = 32 * 1024 * 1024;
export const assetBytes = (patch: EditablePatch) => patch.instrument === "sampler" ? recordingBytes(patch.settings.recordings) : patch.instrument !== "sample" ? 0 : patch.sound.data.byteLength +
  (patch.original.id === patch.sound.id ? 0 : patch.original.data.byteLength);

export function samplePatch(name: string, sound: SoundAsset, original = sound, root = 57): SamplePatch {
  return { version: 1, id: crypto.randomUUID(), name: name.trim().slice(0, 80) || "Sample patch",
    instrument: "sample", root, sound, original };
}

async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("fourier-instruments", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("patches", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listPatches(): Promise<EditablePatch[]> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("patches").objectStore("patches").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function savedSamplers() {
  const patches = await listPatches();
  return patches.filter(patch => patch.instrument === "sampler");
}

async function changePatch(id: string, patch?: EditablePatch) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("patches", "readwrite");
      const store = transaction.objectStore("patches");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error("Could not change the library."));
      if (!patch) { store.delete(id); return; }
      const request = store.getAll();
      request.onsuccess = () => {
        const others = (request.result as EditablePatch[]).filter(saved => saved.id !== id);
        if (others.length >= patchLimit ||
            others.reduce((bytes, saved) => bytes + assetBytes(saved), assetBytes(patch)) > libraryByteLimit) {
          reject(new Error("Library full. Export or delete a patch before saving."));
          transaction.abort();
          return;
        }
        store.put(patch);
      };
    });
  } finally { db.close(); }
}

export const savePatch = (patch: EditablePatch) => changePatch(patch.id, patch);
export const deletePatch = (id: string) => changePatch(id);

export function downloadJSON(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function packPatch(patch: EditablePatch) {
  if (patch.instrument === "sampler") {
    return { ...patch, settings: { ...patch.settings, recordings: patch.settings.recordings.map(recording => ({
      ...recording, data: Array.from(recording.data),
    })) } };
  }
  if (patch.instrument !== "sample") return patch;
  const pack = (asset: SoundAsset) => ({ ...asset, data: Array.from(asset.data) });
  return { ...patch, sound: pack(patch.sound), original: patch.original.id === patch.sound.id ? null : pack(patch.original) };
}

export function readPatch(value: unknown): EditablePatch {
  const record = (input: unknown) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid patch.");
    return input as Record<string, unknown>;
  };
  const string = (input: unknown, limit: number) => {
    if (typeof input !== "string" || !input.trim() || input.length > limit) throw new Error("Invalid patch text.");
    return input;
  };
  const unpack = (input: unknown): SoundAsset => {
    const item = record(input);
    const { rate, data, provenance, history } = item;
    if (typeof rate !== "number" || !Number.isInteger(rate) || rate < 8000 || rate > 48000 ||
        item.channels !== 1 || !Array.isArray(data) || !data.length || data.length > rate * 30 ||
        !data.every(frame => typeof frame === "number" && Number.isFinite(frame) && Math.abs(frame) <= 1) ||
        !Array.isArray(history) || history.length > 16 ||
        !["microphone", "file", "library", "synthesis", "experiment"].includes(String(provenance))) {
      throw new Error("Invalid patch audio.");
    }
    return { id: string(item.id, 128), originId: string(item.originId, 128), name: string(item.name, 512),
      ...(item.parentId !== undefined && { parentId: string(item.parentId, 128) }),
      rate, channels: 1, duration: data.length / rate, provenance: provenance as SoundAsset["provenance"],
      history: history.map(step => string(step, 2048)), data: Float32Array.from(data) };
  };
  const item = record(value);
  if (item.version === 2) return readNativePatch(item, string(item.id, 128), string(item.name, 80));
  const { root } = item;
  if (item.version !== 1 || item.instrument !== "sample" ||
      typeof root !== "number" || !Number.isInteger(root) || root < 36 || root > 84) {
    throw new Error("Unsupported sample patch.");
  }
  const octave = item.auditionOctave;
  if (octave !== undefined && (typeof octave !== "number" || !Number.isInteger(octave) || octave < 2 || octave > 6))
    throw new Error("Invalid keyboard octave.");
  const sound = unpack(item.sound);
  const original = item.original === null ? sound : unpack(item.original);
  if (sound.originId !== original.id) throw new Error("The patch is missing its original sound.");
  return { version: 1, instrument: "sample", id: string(item.id, 128), name: string(item.name, 80),
    root, sound, original, ...(octave !== undefined && { auditionOctave: octave }), ...(item.shape !== undefined && { shape: readSampleShape(item.shape) }) };
}

// Save a pad recipe as a portable instrument using its recording and retained origin.
export async function savePadVariant(settings: SamplerSettings, zone: SamplerZone, name: string) {
  const recording = settings.recordings[zone.recording];
  const origin = recording.source && settings.recordings.find(item => item.source?.id === recording.source!.originId);
  await savePatch({
    version: 2, instrument: "sampler", id: crypto.randomUUID(), name: name.slice(0, 80),
    settings: readSampler({ ...settings, recordings: origin && origin !== recording ? [recording, origin] : [recording],
      zones: [{ ...zone, recording: 0 }], builderView: "pads" }),
  });
}
