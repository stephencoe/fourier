import assert from "node:assert/strict";
import test from "node:test";
import { defaultDelay, defaultSaturation, delaySeconds, effectTail, readEffect, safeFeedback, saturationCurve } from "../dist/effects.js";
import { rackInsert } from "../dist/rack-effects.js";
import { newRack, copyRack, packRack, readRack } from "../dist/rack-session.js";

test("tempo-synced delay, feedback and modulation fit the bounded buffer", () => {
  assert.equal(delaySeconds(defaultDelay, .125), .375);
  const patch = { ...defaultDelay, steps: 4, feedback: .6, modulation: 12 };
  const longest = delaySeconds(patch, .25) + patch.modulation / 1000;
  assert.equal(longest, 1);
  assert.ok(safeFeedback(patch.feedback, longest) ** (effectTail / longest) <= .001000001);
  assert.equal(safeFeedback(.27, .375), .27);
  assert.throws(() => readEffect({ ...patch, feedback: 1 }));
  assert.throws(() => readEffect({ ...patch, steps: 1.5 }));
});

test("saturation transfer is symmetric and bounded, with a zero crossing at silence", () => {
  const curve = saturationCurve({ ...defaultSaturation, drive: 8 });
  assert.equal(curve[512], 0);
  assert.ok(curve.every((sample, i) => Math.abs(sample) <= .65 && sample + curve[1024 - i] === 0));
});

test("bypass disposes of the old delay and reenabling starts a fresh graph", () => {
  const nodes = [];
  const param = () => ({ value: 0, cancelScheduledValues() {}, setValueAtTime(value) { this.value = value; } });
  const node = () => ({
    destinations: new Set(),
    connect(target) { this.destinations.add(target); return target; },
    disconnect(target) { if (target) this.destinations.delete(target); else this.destinations.clear(); },
  });
  const audio = {
    currentTime: 0,
    createGain: () => ({ ...node(), gain: param() }),
    createDelay(seconds) {
      assert.equal(seconds, 1);
      const delay = { ...node(), delayTime: param() };
      nodes.push(delay);
      return delay;
    },
    createBiquadFilter: () => ({ ...node(), frequency: param(), Q: param() }),
  };
  const input = node();
  const insert = rackInsert(audio, input, node());
  insert.tempo(0, .125);
  insert.update("Delay");
  assert.equal(nodes[0].delayTime.value, .375);
  assert.equal(input.destinations.size, 2);
  insert.update("Off");
  assert.ok(!input.destinations.has(nodes[0]));
  assert.equal(nodes[0].destinations.size, 0);
  insert.update("Delay");
  assert.equal(nodes.length, 2);
  insert.dispose();
  assert.equal(input.destinations.size, 0);
});

test("Rack persists configured effect and bypass with backwards-compatible defaults", () => {
  const config = newRack();
  assert.equal(readRack(JSON.stringify(packRack(config))).tracks[0].effect, undefined);
  Object.assign(config.tracks[0], { insert: "Delay", bypass: true, effect: { ...defaultDelay, modulation: 7 } });
  const shared = readRack(JSON.stringify(packRack(config)));
  assert.equal(shared.tracks[0].bypass, true);
  assert.deepEqual(shared.tracks[0].effect, config.tracks[0].effect);
  copyRack(shared).tracks[0].effect.modulation = 12;
  assert.equal(shared.tracks[0].effect.modulation, 7);
  config.tracks[0].insert = "Saturation";
  assert.throws(() => readRack(JSON.stringify(packRack(config))));
});
