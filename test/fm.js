import assert from "node:assert/strict";
import test from "node:test";
import { createFM, fmDefault, fmPresets, fmTuning } from "../dist/fm.js";
import { createInstrument, parseRackPattern } from "../dist/rack-instruments.js";
import { newRack, packRack, readRack, trackFromPatch } from "../dist/rack-session.js";
import { packPatch, readPatch } from "../dist/patch-library.js";

function audioGraph() {
  const parameter = () => ({
    value: 0, events: [],
    cancelScheduledValues() {},
    cancelAndHoldAtTime(time) { this.events.push(["hold", time]); },
    setValueAtTime(value, time) { this.events.push(["set", value, time]); },
    linearRampToValueAtTime(value, time) { this.events.push(["ramp", value, time]); },
  });
  const node = () => ({ connect(next) { this.destination = next; return next; } });
  const oscillators = [], gains = [];
  const audio = {
    currentTime: 0,
    createOscillator() {
      const osc = { ...node(), frequency: parameter(),
        start(time) { this.started = time; }, stop(time) { this.stopped = time; } };
      oscillators.push(osc);
      return osc;
    },
    createGain() {
      const gain = { ...node(), gain: parameter() };
      gains.push(gain);
      return gain;
    },
  };
  return { audio, oscillators, gains };
}

test("FM tracks notes in ratio mode and preserves absolute vibrato rate in fixed mode", () => {
  const patch = { ...fmDefault, ratio: 2.75 };
  assert.deepEqual(fmTuning(patch, 69), { carrier: 440, modulator: 1210 });
  assert.deepEqual(fmTuning(patch, 57), { carrier: 220, modulator: 605 });
  assert.deepEqual(fmTuning({ ...patch, mode: "fixed" }, 57), { carrier: 220, modulator: 5 });
});

test("FM envelopes drive separate gain nodes and zero index schedules no deviation", () => {
  const { audio, oscillators, gains } = audioGraph();
  createFM(audio, {}).scheduleNote(69, fmDefault, 1, .125);
  assert.deepEqual(oscillators.map(o => o.frequency.value), [440, 440]);
  assert.equal(oscillators[1].destination.destination, oscillators[0].frequency);
  assert.deepEqual(gains[0].gain.events.at(-3), ["hold", 1.125]);
  assert.deepEqual(gains[0].gain.events.at(-1), ["ramp", 0, 1.325]);
  assert.ok(gains[1].gain.events.every(event => event[0] === "hold" || event[1] === 0));
});

test("FM steals the oldest held voice after six notes and cancels scheduled starts on stop", () => {
  const { audio, oscillators, gains } = audioGraph();
  const engine = createFM(audio, {});
  for (let i = 0; i < 7; i++) engine.noteOn(String(i), 60 + i, fmDefault);
  assert.equal(oscillators[0].stopped, .008);
  assert.equal(oscillators[12].started, .008);
  assert.ok(gains.filter((_, i) => i % 2 === 0)
    .every(gain => gain.gain.events.find(event => event[0] === "ramp")[1] <= .18 / 6));
  engine.dispose(0);
  assert.equal(oscillators[12].stopped, 0);

  const scheduled = audioGraph();
  const rackEngine = createFM(scheduled.audio, {});
  rackEngine.scheduleNote(60, fmDefault, .1, .2);
  rackEngine.scheduleNote(60, fmDefault, 1, .2);
  rackEngine.dispose(.2);
  assert.equal(scheduled.oscillators[0].stopped, .2 + .008);
  assert.equal(scheduled.oscillators[2].stopped, .2);
});

test("FM patches round trip through the library and Rack with independent clocks and settings", () => {
  const native = { version: 2, id: "bell", name: "Bell", instrument: "fm", settings: fmPresets[1].settings };
  assert.deepEqual(readPatch(packPatch(native)), native);
  assert.throws(() => readPatch({ ...native, settings: { ...native.settings, ratio: Infinity } }));
  const config = { ...newRack(), tracks: [trackFromPatch(native, 1), trackFromPatch(native, 2)] };
  config.tracks[1].native.settings.ratio = 1.75;
  const restored = readRack(JSON.stringify(packRack(config)));
  assert.equal(restored.tracks[0].native.settings.ratio, 2.76);
  assert.equal(restored.tracks[1].native.settings.ratio, 1.75);
  const { audio, oscillators } = audioGraph();
  for (const [i, state] of restored.tracks.entries()) {
    const instrument = createInstrument(audio, state, 0);
    instrument.schedule(parseRackPattern("fm", state.pattern), 0, 1 + i * .125, .125);
  }
  assert.deepEqual(oscillators.map(o => o.started), [1, 1, 1.125, 1.125]);
  assert.notEqual(oscillators[1].frequency.value, oscillators[3].frequency.value);
});
