import { wav, type Settings } from "./grains.js";

export interface SoundAsset {
  readonly id: string;
  readonly name: string;
  readonly rate: number;
  readonly channels: 1;
  readonly duration: number;
  readonly provenance: "microphone" | "file" | "library" | "synthesis" | "experiment";
  readonly parentId?: string;
  readonly originId: string;
  readonly history: readonly string[];
  readonly data: Float32Array;
}

export function soundAsset(
  name: string, data: Float32Array, rate: number, provenance: SoundAsset["provenance"],
  parent?: SoundAsset, operation?: string,
): SoundAsset {
  if (!Number.isFinite(rate) || rate < 8000 || rate > 48000 ||
      !data.length || data.length > rate * 30) throw new RangeError("Sound exceeds workspace limits.");
  const identity = crypto.randomUUID();
  return {
    id: identity, name: name.slice(0, 512) || "Sound", rate, channels: 1, duration: data.length / rate,
    provenance, originId: parent?.originId ?? identity,
    ...(parent && { parentId: parent.id }),
    history: operation ? [...(parent?.history ?? []).slice(-15), operation] : parent?.history ?? [],
    data,
  };
}

// Keep transient sounds bounded independently of explicitly saved sounds.
const recent = new Map<string, SoundAsset>();
const maxRecentBytes = 24 * 1024 ** 2;
export function rememberSound(sound: SoundAsset) {
  recent.delete(sound.id);
  recent.set(sound.id, sound);
  let bytes = Array.from(recent.values()).reduce((sum, item) => sum + item.data.byteLength, 0);
  for (const [id, item] of recent) {
    if (recent.size <= 16 && bytes <= maxRecentBytes) break;
    if (id === sound.id || id === sound.originId) continue;
    recent.delete(id);
    bytes -= item.data.byteLength;
  }
}
export const recentSounds = () => Array.from(recent.values()).reverse();
export const findSound = (id: string) => recent.get(id);

type GrainSelection = { from: number; to: number; seconds?: boolean; settings: Settings };
let slot: { sound: SoundAsset; original: SoundAsset; target: string; grains?: GrainSelection } | undefined;
export function handoff(sound: SoundAsset, target: "Factory" | "Microscope" | "InstrumentSampler" | "Microscope/Compare" | "Granular" | "CircuitLab", origin = sound, grains?: GrainSelection) {
  const original = findSound(sound.originId) ?? (slot?.original.id === sound.originId ? slot.original : origin);
  rememberSound(original);
  rememberSound(sound);
  slot = { sound, original, target, ...(grains && { grains }) };
  location.hash = target;
}
export function workspace() { return slot; }
export function forgetSound(id = slot?.sound.id) {
  if (!id) return;
  recent.delete(id);
  if (slot?.sound.id === id || slot?.original.id === id) slot = undefined;
}

interface SavedSound { sound: SoundAsset; original?: SoundAsset }
async function soundTransaction<T>(mode: IDBTransactionMode, work: (
  store: IDBObjectStore, result: (value: T) => void, fail: (error: unknown) => void
) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("fourier-sounds", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("sounds", { keyPath: "sound.id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction("sounds", mode);
      let value: T;
      let failure: unknown;
      transaction.oncomplete = () => { db.close(); resolve(value); };
      transaction.onabort = () => { db.close(); reject(failure ?? transaction.error); };
      work(transaction.objectStore("sounds"), next => { value = next; }, error => {
        failure = error;
        transaction.abort();
      });
    };
  });
}
export function listSounds() {
  return soundTransaction<SavedSound[]>("readonly", (store, result) => {
    const request = store.getAll();
    request.onsuccess = () => result(request.result);
  });
}
export function saveSound(sound: SoundAsset, source?: SoundAsset) {
  const original = sound.id === sound.originId ? undefined : source ?? findSound(sound.originId);
  if (source && source.id !== sound.originId) return Promise.reject(Error("The original recording does not match this sound."));
  return soundTransaction<void>("readwrite", (store, result, fail) => {
    const request = store.getAll();
    request.onsuccess = () => {
      const other: SavedSound[] = request.result.filter((item: SavedSound) => item.sound.id !== sound.id);
      const bytes = ({ sound, original }: SavedSound) => sound.data.byteLength + (original?.data.byteLength ?? 0);
      if (other.length >= 16 || other.reduce((sum, item) => sum + bytes(item), bytes({ sound, original })) > 24 * 1024 ** 2) {
        fail(new Error("Sound library is full. Delete a saved sound before saving another."));
        return;
      }
      store.put({ sound, original });
      result(undefined);
    };
  });
}
export function deleteSound(id: string) {
  return soundTransaction<void>("readwrite", (store, result) => {
    store.delete(id);
    result(undefined);
  });
}

export function exportSound(sound: SoundAsset) {
  const url = URL.createObjectURL(new Blob([wav(sound.data, sound.rate)], { type: "audio/wav" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = sound.name + ".wav";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
