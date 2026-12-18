import phrase from "./music/breathe.json" with { type: "json" };
import { readScore, scoreTime } from "./music-score.js";
import type { NativePatch } from "./native-patch.js";
import { riffNames, riffPresets } from "./riff.js";
import { scoreRack } from "./score-player.js";
import { matchedMonitor, phraseLevel, renderStudyPhrase } from "./study-audition.js";

export type RiffNativePatch = Extract<NativePatch, { instrument: "riff" }>;
export const breatheScore = { document: readScore(phrase), phrase: "neutral" };
export const breatheReference = "https://open.spotify.com/track/0Ja4hLKiUSw01E01pJ1yGr";
export const breatheCandidates = (): RiffNativePatch[] => riffPresets.map(settings => ({
  version: 2, id: crypto.randomUUID(), name: riffNames[settings.source], instrument: "riff", settings: structuredClone(settings),
}));

export function breatheRack(patch: RiffNativePatch, processed: boolean) {
  const copy = structuredClone(patch);
  copy.settings.processed = processed;
  const rack = scoreRack(breatheScore, copy);
  rack.echo = false;
  return rack;
}

export const breatheRate = 48000;
export async function renderBreathe(patch: RiffNativePatch, processed: boolean) {
  const rack = breatheRack(patch, processed);
  const clock = rack.scoreClock!;
  const seconds = scoreTime(clock).at(clock.to) + .25;
  const buffer = await renderStudyPhrase(rack, seconds, { rate: breatheRate, channels: 1, lead: .035 });
  return { data: buffer.getChannelData(0), ...phraseLevel(buffer) };
}

export function matchBreathe(takes: readonly Awaited<ReturnType<typeof renderBreathe>>[]) {
  return takes.map(({ data }, i) => {
    const gain = matchedMonitor(takes, i);
    return { data: data.map(sample => sample * gain), gain };
  });
}
