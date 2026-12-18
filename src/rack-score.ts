import { scorePhrase, scoreQuarterLimit, scoreTime, soundingNotes, upperBound, type ScoreTiming } from "./music-score.js";
import type { InstrumentState } from "./rack-instruments.js";

export interface RackScoreClock extends ScoreTiming {
  from: number;
  to: number;
  speed?: number;
}

export function rackScoreClock(state: NonNullable<InstrumentState["score"]>, from = 0,
  to?: number, speed = 1): RackScoreClock {
  const { ppq, tempos, meters } = state.document;
  const clock = { ppq, tempos, meters, from, to: to ?? Math.max(scorePhrase(state.document, state.phrase).length, from + Math.ceil(ppq / 4)), speed };
  checkRackScoreClock(clock);
  return clock;
}

export function rackScoreTimeline(clock: RackScoreClock) {
  const tickAt = (step: number) => Math.min(clock.to, clock.from + step * clock.ppq / 4);
  const stepCount = Math.ceil((clock.to - clock.from) * 4 / clock.ppq);
  const map = scoreTime(clock);
  const rate = clock.speed ?? 1;
  const secondsAt = (tick: number) => map.at(tick) / rate;
  const duration = (step: number) => secondsAt(tickAt(step + 1)) - secondsAt(tickAt(step));
  function effectStep(step: number) {
    const tempo = clock.tempos[upperBound(clock.tempos, tickAt(step), change => change.tick) - 1];
    return tempo.us / (4e6 * rate);
  }
  return { tickAt, stepCount, secondsAt, duration, effectStep };
}

export function scoreWindows(state: NonNullable<InstrumentState["score"]>, clock: RackScoreClock) {
  const phrase = scorePhrase(state.document, state.phrase);
  const ratio = clock.ppq / state.document.ppq;
  const timeline = rackScoreTimeline(clock);
  const windows: { notes: { pitch: number; offset: number; duration: number; velocity: number; accent: boolean; glide: boolean }[];
    expression: { offset: number; value: number }[] }[] = Array.from({ length: timeline.stepCount }, () => ({ notes: [], expression: [] }));
  const stepOf = (tick: number) => Math.floor((tick - clock.from) * 4 / clock.ppq + 1e-10);
  const offsetOf = (step: number, tick: number) => timeline.secondsAt(tick) - timeline.secondsAt(timeline.tickAt(step));
  let previous: { tick: number; duration: number; glide?: boolean } | undefined;
  for (const note of soundingNotes(phrase, clock.from / ratio, clock.to / ratio, state.uniform)) {
    const tick = note.tick * ratio;
    const step = stepOf(tick);
    const glide = previous?.tick !== note.tick && previous?.glide === true &&
      previous.tick + previous.duration >= note.tick;
    const duration = timeline.secondsAt((note.tick + note.duration) * ratio) - timeline.secondsAt(tick);
    windows[step].notes.push({ pitch: note.pitch, offset: Math.max(0, offsetOf(step, tick)),
      duration, velocity: note.velocity / 127, accent: !!note.accent, glide });
    previous = note;
  }
  let initial = 1;
  for (const event of state.uniform ? [] : phrase.expression ?? []) {
    const tick = event.tick * ratio;
    if (tick <= clock.from) initial = event.value / 127;
    else if (tick < clock.to) {
      const step = stepOf(tick);
      windows[step].expression.push({ offset: Math.max(0, offsetOf(step, tick)), value: event.value / 127 });
    }
  }
  windows[0].expression.unshift({ offset: 0, value: initial });
  return windows;
}

export function checkRackScoreClock(clock: RackScoreClock) {
  if (!Number.isInteger(clock.from) || !Number.isInteger(clock.to) || clock.from < 0 ||
      clock.to <= clock.from || clock.to > scoreQuarterLimit * clock.ppq ||
      !Number.isFinite(clock.speed ?? 1) || (clock.speed ?? 1) < .25 || (clock.speed ?? 1) > 2)
    throw Error("Invalid Rack score loop or speed.");
  const time = scoreTime(clock);
  if ((time.at(clock.to) - time.at(clock.from)) / (clock.speed ?? 1) < .0075)
    throw Error("The score loop is too short to schedule.");
}
