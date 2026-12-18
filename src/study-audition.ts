import { scoreTime } from "./music-score.js";
import type { NativePatch } from "./native-patch.js";
import { scoreRack, type ScoreSelection } from "./score-player.js";
import { createRackSession, type RackConfig } from "./rack-session.js";

const renderRate = 24000;
const matchSeconds = 6;

export async function dryRms(score: ScoreSelection, patch: NativePatch) {
  const rack = scoreRack(score, patch);
  const clock = rack.scoreClock!;
  const end = Math.min(matchSeconds, scoreTime(clock).at(clock.to));
  rack.echo = false;
  const audio = new OfflineAudioContext(2, Math.max(1, Math.ceil(end * renderRate)), renderRate);
  const session = createRackSession(audio, rack, 0);
  let at = 0;
  try {
    for (let step = 0; step < session.stepCount && at < end; step++) {
      const length = session.stepDuration(step);
      session.schedule(step, at, length);
      at += length;
    }
    const result = await audio.startRendering();
    let power = 0;
    for (let channel = 0; channel < result.numberOfChannels; channel++) {
      const data = result.getChannelData(channel);
      for (const sample of data) power += sample * sample;
    }
    return Math.sqrt(power / (result.length * result.numberOfChannels));
  } finally { session.dispose(); }
}

export function matchGain(rack: RackConfig, level: number, target: number) {
  if (Number.isFinite(level) && level > 1e-8 && target > 1e-8)
    rack.tracks[0].gain *= Math.max(.03, Math.min(1, target / level));
}
