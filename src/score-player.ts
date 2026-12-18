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

export function playScore(rack: RackConfig, onTick: (tick: number) => void,
  { loop = true, onEnd = () => {}, monitor = 1 } = {}) {
  const audio = context();
  const clock = rack.scoreClock!;
  const timing = scoreTime(clock);
  const offset = timing.at(clock.from);
  const speed = clock.speed ?? 1;
  const length = timing.at(clock.to) - offset;
  let start = Infinity, frame = 0, stopped = false;
  const queued: number[] = [];
  const player = startRack(audio, rack, (step, at) => { if (!step) queued.push(at); }, loop, monitor);
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    queued.length = 0;
    player.dispose();
  }
  function draw() {
    while (queued.length && queued[0] <= audio.currentTime) start = queued.shift()!;
    const elapsed = Math.max(0, (audio.currentTime - start) * speed);
    const tick = timing.tick(offset + (loop ? elapsed % length : elapsed));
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
