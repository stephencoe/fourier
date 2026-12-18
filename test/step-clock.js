import test from "node:test";
import assert from "node:assert/strict";
import { stepClock } from "../dist/step-clock.js";

const ms = seconds => Math.round(seconds * 1000);

test("a longer scheduling window absorbs a blocked timer without moving a Rack beat", ({ mock }) => {
  mock.timers.enable({ apis: ["setInterval"] });
  const audio = { currentTime: 0, state: "running" };
  const events = [];
  const stop = stepClock(audio, .05, 16, () => .1,
    (step, at) => events.push([step, ms(at)]), true, .15);
  for (const now of [.04, .08, .185, .205, .225]) {
    audio.currentTime = now;
    mock.timers.tick(20);
  }
  assert.deepEqual(events, [[0, 50], [1, 150], [2, 250], [3, 350]]);
  stop();
  audio.currentTime = .3;
  mock.timers.tick(20);
  assert.equal(events.length, 4);
});

test("after a longer stall the clock skips expired steps and keeps phase across the loop", ({ mock }) => {
  mock.timers.enable({ apis: ["setInterval"] });
  const audio = { currentTime: 0, state: "running" };
  const events = [];
  const stop = stepClock(audio, .05, 3, step => [.1, .12, .08][step],
    (step, at) => events.push([step, ms(at)]), true, .15);
  audio.currentTime = .369;
  mock.timers.tick(20);
  audio.currentTime = .469;
  mock.timers.tick(20);
  assert.deepEqual(events, [[0, 50], [1, 450], [2, 570]]);
  stop();
});

test("a suspended startup starts on the first beat and a one-shot never restarts after its deadline", ({ mock }) => {
  mock.timers.enable({ apis: ["setInterval"] });
  const audio = { currentTime: 0, state: "suspended" };
  const events = [];
  const stop = stepClock(audio, .05, 3, () => .1,
    (step, at) => events.push([step, ms(at)]), false);
  audio.state = "running";
  audio.currentTime = .12;
  mock.timers.tick(20);
  audio.currentTime = .6;
  mock.timers.tick(20);
  assert.deepEqual(events, [[0, 140]]);
  stop();
});
