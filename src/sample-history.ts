import type { SamplerSettings, SamplerZone } from "./sampler-settings.js";

type Entry = { before?: SamplerZone; after?: SamplerZone };
export type SoundHistory = Map<number, { undo: Entry[]; redo: Entry[] }>;
const historyLimit = 12;

export function zoneFor(settings: SamplerSettings, note: number) {
  return settings.zones.find(zone => zone.low === note);
}

export function replaceZone(settings: SamplerSettings, note: number, next?: SamplerZone): SamplerSettings {
  const zones = settings.zones.filter(zone => zone.low !== note);
  if (next) zones.push(next);
  zones.sort((a, b) => a.low - b.low);
  return { ...settings, zones };
}

export function rememberZone(history: SoundHistory, note: number, before?: SamplerZone, after?: SamplerZone) {
  if (before === after) return;
  const entries = history.get(note) ?? { undo: [], redo: [] };
  entries.undo.push({ before, after });
  if (entries.undo.length > historyLimit) entries.undo.shift();
  entries.redo.length = 0;
  history.set(note, entries);
}

export function moveZoneHistory(history: SoundHistory, settings: SamplerSettings, note: number, direction: "undo" | "redo") {
  const entries = history.get(note);
  const entry = entries?.[direction].pop();
  if (!entry || !entries) return settings;
  entries[direction === "undo" ? "redo" : "undo"].push(entry);
  return replaceZone(settings, note, direction === "undo" ? entry.before : entry.after);
}

export function duplicateZone(settings: SamplerSettings, zone: SamplerZone, note: number) {
  const root = zone.root + note - zone.low;
  if (root < 0 || root > 127) throw Error("This mapping would put the original pitch outside the MIDI range.");
  return replaceZone(settings, note, { ...zone, root, low: note, high: note });
}
