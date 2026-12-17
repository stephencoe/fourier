import assert from "node:assert/strict";
import test from "node:test";
import { acidPatch, articulation, driveCurve, parseAcidPattern, sixteenth } from "../dist/acid.js";

test("rests and the loop boundary break ties, and accents remain independent", () => {
  const steps = parseAcidPattern("39!~ 51! 51~ . 37 . . . . . . . . . . 39~");
  assert.deepEqual(articulation(steps, 0, acidPatch), { legato: false, tie: true, accent: true });
  assert.deepEqual(articulation(steps, 1, acidPatch), { legato: true, tie: false, accent: true });
  assert.equal(articulation(steps, 2, acidPatch).tie, false);
  assert.equal(articulation(steps, 15, acidPatch).tie, false);
  assert.deepEqual(articulation(steps, 1, { ...acidPatch, slides: false, accents: false }),
    { legato: false, tie: false, accent: false });
  assert.throws(() => parseAcidPattern(". ."));
  assert.throws(() => parseAcidPattern("20 ".repeat(16)));
});

test("clock range and soft clipping are bounded", () => {
  assert.equal(sixteenth(120) * 16, 2);
  assert.equal(sixteenth(1000), 15 / 180);
  assert.equal(sixteenth(-80), 15 / 60);
  const curve = driveCurve(6);
  assert.equal(curve[512], 0);
  assert.ok(curve.every(value => Math.abs(value) <= 0.62));
});

test("live graph schedules glide endpoints and bounds filter and output", async () => {
  const { createAcid } = await import("../dist/acid.js");
  const param = () => ({
    value: 0,
    events: [],
    setValueAtTime(value, time) { this.events.push(["set", value, time]); },
    exponentialRampToValueAtTime(value, time) { this.events.push(["ramp", value, time]); },
    setTargetAtTime(value, time, constant) { this.events.push(["target", value, time, constant]); },
  });
  const node = () => ({ connect(next) { return next; }, start() {} });
  const oscillators = [];
  const shapers = [];
  const gainNodes = [];
  const offset = param();
  const filter = { ...node(), frequency: param(), detune: param(), Q: param() };
  const audio = {
    createOscillator() {
      const oscillator = { ...node(), frequency: param() };
      oscillators.push(oscillator);
      return oscillator;
    },
    createGain() {
      const gain = { ...node(), gain: param() };
      gainNodes.push(gain);
      return gain;
    },
    createBiquadFilter: () => filter,
    createConstantSource: () => ({ ...node(), offset }),
    createWaveShaper() {
      const shaper = node();
      shapers.push(shaper);
      return shaper;
    },
    createAnalyser: node,
  };
  const patch = { ...acidPatch, resonance: 99 };
  const steps = parseAcidPattern("45~ 57! . . . . . . . . . . . . . .");
  const voice = createAcid(audio, node(), patch, 1);
  voice.schedule(steps, 0, patch, 1, 0.125);
  voice.schedule(steps, 1, patch, 1.125, 0.125);
  for (const { frequency } of oscillators) {
    assert.deepEqual(frequency.events, [
      ["set", 110, 1], ["set", 110, 1.125], ["ramp", 220, 1.125 + patch.glide],
    ]);
  }
  assert.equal(filter.Q.value, 18);
  assert.ok(gainNodes.some(({ gain }) =>
    gain.events[0]?.[1] === .38 && gain.events[1]?.[1] === .68));
  assert.deepEqual(offset.events, [
    ["target", 1, 1, .002],
    ["target", 0, 1.006, patch.decay * .4],
    ["target", 1.33, 1.125, .002],
    ["target", 0, 1.125 + .006, patch.decay * .27],
  ]);
  assert.ok(shapers.at(-1).curve.every(sample => Math.abs(sample) <= 0.24));
});
