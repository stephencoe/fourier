import { scorePhrase, scoreTime } from "./music-score.js";
import type { NativePatch } from "./native-patch.js";
import { scoreRack, type ScoreSelection } from "./score-player.js";
import { createRackSession, type RackConfig } from "./rack-session.js";

const renderRate = 24000;
const matchSeconds = 6;

export async function dryMetrics(score: ScoreSelection, patch: NativePatch) {
  const phrase = scorePhrase(score.document, score.phrase);
  const rack = scoreRack(score, patch, phrase.notes[0]?.tick ?? 0);
  const clock = rack.scoreClock!;
  const time = scoreTime(clock);
  const end = Math.min(matchSeconds, time.at(clock.to) - time.at(clock.from));
  rack.echo = false;
  return phraseLevel(await renderStudyPhrase(rack, end));
}

export async function renderStudyPhrase(rack: RackConfig, seconds: number, { lead = 0, rate = renderRate, channels = 2 } = {}) {
  const end = lead + seconds;
  const audio = new OfflineAudioContext(channels, Math.max(1, Math.ceil(end * rate)), rate);
  const session = createRackSession(audio, rack, lead);
  let at = lead;
  try {
    for (let step = 0; step < session.stepCount && at < end; step++) {
      const length = session.stepDuration(step);
      session.schedule(step, at, length);
      at += length;
    }
    return await audio.startRendering();
  } finally { session.dispose(); }
}

export function phraseLevel(result: AudioBuffer) {
  let power = 0, peak = 0;
  for (let channel = 0; channel < result.numberOfChannels; channel++) {
    for (const sample of result.getChannelData(channel)) {
      power += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
    }
  }
  return { rms: Math.sqrt(power / (result.length * result.numberOfChannels)), peak };
}

export function matchedMonitor(levels: readonly { rms: number; peak: number }[], index: number) {
  const audible = levels.filter(level => level.rms > 1e-8);
  const own = levels[index];
  if (!audible.length || own.rms <= 1e-8) return 1;
  const quietest = Math.min(...audible.map(level => level.rms));
  const crest = Math.max(...audible.map(level => level.peak / level.rms));
  // Aim for a quiet but audible comparison and leave headroom before the Rack ceiling.
  const goal = Math.min(.009, .105 / crest, quietest * 12);
  return goal / own.rms;
}
