import { readSampler, samplerZone, type SamplerRecording, type SamplerSettings } from "./sampler-settings.js";

export const padNotes = [60, 61, 62, 63, 64, 65, 66, 67] as const;

export function assignPad(settings: SamplerSettings, note: number, recording: SamplerRecording, start: number, end: number) {
  const existing = settings.zones.find(zone => zone.low === note);
  const index = settings.recordings.length;
  const recordings = [...settings.recordings, recording];
  const zone = { ...samplerZone(index, end, note), low: note, high: note, start };
  const zones = existing ? settings.zones.map(item => item === existing ? zone : item) : [...settings.zones, zone];
  return readSampler({ ...settings, recordings, zones });
}

export function starterBeat(settings: SamplerSettings) {
  const notes = padNotes.filter(note => settings.zones.some(zone => zone.low === note));
  return Array.from({ length: 16 }, (_, step) => step % 4 === 0 ? notes[step / 4 % notes.length] ?? "." : ".").join(" ");
}
