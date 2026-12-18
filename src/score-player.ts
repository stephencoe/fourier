import { scoreTime } from "./music-score.js";
import type { NativePatch } from "./native-patch.js";
import type { InstrumentState } from "./rack-instruments.js";
import { rackScoreClock } from "./rack-score.js";
import { newRack, startRack, trackFromPatch, type RackConfig } from "./rack-session.js";
import { context } from "./ui.js";

export type ScoreSelection = NonNullable<InstrumentState["score"]>;

export function scoreRack(score: ScoreSelection, patch: NativePatch, from = 0, to?: number, speed = 1): RackConfig {
  const rack = newRack();
  rack.bpm = Math.max(60, Math.min(180, 60e6 / score.document.tempos[0].us));
  rack.scoreClock = rackScoreClock(score, from, to, speed);
  const track = trackFromPatch(patch, 1);
  track.score = score;
  track.gain = .7;
  rack.tracks = [track];
  return rack;
}

export function playScore(rack: RackConfig, onTick: (tick: number) => void, loop = true, onEnd = () => {}) {
  const audio = context();
  const clock = rack.scoreClock!;
  const timing = scoreTime(clock);
  const offset = timing.at(clock.from);
  const speed = clock.speed ?? 1;
  let start = Infinity, queued = Infinity, frame = 0, stopped = false;
  const player = startRack(audio, rack, (step, at) => { if (!step) queued = at; }, loop);
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    player.dispose();
  }
  function draw() {
    if (queued <= audio.currentTime) {
      start = queued;
      queued = Infinity;
    }
    const tick = timing.tick(offset + (audio.currentTime - start) * speed);
    if (!loop && tick >= clock.to) {
      onTick(clock.to);
      if (timing.at(tick) - timing.at(clock.to) >= speed * .5) {
        stop();
        onEnd();
        return;
      }
    } else onTick(Math.min(clock.to, Math.max(clock.from, tick)));
    frame = requestAnimationFrame(draw);
  }
  void audio.resume().catch(() => { stop(); onEnd(); });
  frame = requestAnimationFrame(draw);
  return { dispose: stop, sync: player.sync };
}
