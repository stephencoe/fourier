import { captureHistory } from "./note-capture.js";
import type { SoundAsset } from "./workspace.js";
import { readSampler, samplerRecording, samplerZone, singleZoneSettings, type SamplerRecording, type SamplerSettings, type SamplerZone } from "./sampler-settings.js";

export const padNotes = [60, 61, 62, 63, 64, 65, 66, 67] as const;

export function assignPad(settings: SamplerSettings, note: number, recording: SamplerRecording, start: number, end: number, oneShot = false, original?: SamplerRecording) {
  const existing = settings.zones.find(zone => zone.low === note);
  const recordings = [...settings.recordings];
  let index = recording.source ? recordings.findIndex(item =>
    item.data === recording.data && item.name === recording.name && item.source?.id === recording.source?.id) : -1;
  if (index < 0) index = recordings.push(recording) - 1;
  if (original && !recordings.some(item => item.source?.id === original.source?.id)) recordings.push(original);
  const zone = { ...samplerZone(index, end, note), low: note, high: note, start, ...(oneShot && { oneShot: true as const }) };
  const zones = existing ? settings.zones.map(item => item === existing ? zone : item) : [...settings.zones, zone];
  return readSampler({ ...settings, recordings, zones });
}

export function padPlaysFullRegion(sound: SoundAsset) {
  return sound.provenance === "microphone" || sound.provenance === "file" || captureHistory(sound.history);
}

export function assignSoundToPad(settings: SamplerSettings, note: number, sound: SoundAsset, start: number, end: number, original?: SoundAsset) {
  const captured = captureHistory(sound.history);
  const source = captured && sound.originId !== sound.id ? original : undefined;
  if (captured && sound.originId !== sound.id && source?.id !== sound.originId &&
      !settings.recordings.some(item => item.source?.id === sound.originId))
    throw Error("The original recording is unavailable. Reopen the captured sound from the library.");
  return assignPad(settings, note, samplerRecording(sound), start, end, padPlaysFullRegion(sound),
    source?.id === sound.originId ? samplerRecording(source) : undefined);
}

export function starterBeat(settings: SamplerSettings) {
  const notes = padNotes.filter(note => settings.zones.some(zone => zone.low === note));
  return Array.from({ length: 16 }, (_, step) => step % 4 === 0 ? notes[step / 4 % notes.length] ?? "." : ".").join(" ");
}

// C4 matches the pad's current pitch, including its root offset and tuning.
export function keyboardAuditionSettings(settings: SamplerSettings, zone: SamplerZone): SamplerSettings {
  return { ...settings, zones: [{ ...zone, low: 0, high: 132, root: zone.root + 60 - zone.low }] };
}

export function pitchedPadSettings(settings: SamplerSettings, zone: SamplerZone, reference: number) {
  const voice = singleZoneSettings(settings, { ...zone, low: 0, high: 127, root: reference + zone.root - zone.low });
  return readSampler({ ...voice, builderView: undefined, performanceView: undefined,
    auditionOctave: Math.max(0, Math.min(9, Math.floor(reference / 12) - 1)) });
}
