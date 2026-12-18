import { test } from "node:test";
import assert from "node:assert/strict";
import { packPatch, readPatch } from "../dist/patch-library.js";
import { newRack, packRack, readRack, trackFromPatch } from "../dist/rack-session.js";
import { readSampler, samplerSettings, samplerZone, zoneSelector } from "../dist/sampler-settings.js";
import { createSampler } from "../dist/sampler.js";

const sample = { name: "test impulse", rate: 8000, data: Float32Array.of(0, .5, 0, -.5, 0) };
const settings = { ...samplerSettings(), recordings: [sample], zones: [samplerZone(0, 5)] };

test("sampler key and velocity boundaries and deterministic per-instance cycling", () => {
  const quiet = { ...settings.zones[0], low: 48, high: 60, loud: 63 };
  const hard = { ...quiet, quiet: 64, loud: 127, cycle: 1 };
  const alternate = { ...hard, root: 62 };
  const select = zoneSelector([quiet, hard, alternate]);
  assert.equal(select(47, 63), undefined);
  assert.equal(select(60, 63), quiet);
  assert.equal(select(60, 64), hard);
  assert.equal(select(60, 127), alternate);
  assert.equal(select(60, 127), hard);
  assert.equal(zoneSelector([hard, alternate])(60, 127), hard);
});

test("sampler patch and Rack round trips preserve audio and isolate mappings", () => {
  const patch = { version: 2, id: "sampler", name: "Recorded", instrument: "sampler", settings };
  const portable = readPatch(JSON.parse(JSON.stringify(packPatch(patch))));
  assert.deepEqual(portable, patch);
  const a = trackFromPatch(patch, 1);
  const b = trackFromPatch(patch, 2);
  a.native.settings.zones[0].root = 61;
  assert.equal(b.native.settings.zones[0].root, 60);
  assert.equal(a.native.settings.recordings[0], b.native.settings.recordings[0]);
  const restored = readRack(JSON.stringify(packRack({ ...newRack(), tracks: [a, b] })));
  assert.deepEqual(restored.tracks.map(track => track.native), [a.native, b.native]);
  assert.throws(() => readSampler({ ...settings, zones: [{ ...settings.zones[0], loop: { start: 4, end: 5 } }] }));
  assert.throws(() => readSampler({ ...settings, recordings: [{ ...sample, data: [NaN] }] }));
});

test("sampler adjusts pitch, sustains a loop through note-off and steals the oldest voice", () => {
  const sources = [];
  const param = () => ({
    setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {},
  });
  const node = () => ({ connect(next) { return next; }, disconnect() {} });
  const audio = {
    currentTime: 0,
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), frequency: {}, Q: {} }),
    createBuffer: (_, length) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource() {
      const source = { ...node(), playbackRate: {}, start(...args) { this.started = args; }, stop(time) { this.stopped = time; } };
      sources.push(source);
      return source;
    },
  };
  const voice = createSampler(audio, node(), { ...settings, polyphony: 1,
    zones: [{ ...settings.zones[0], start: 1, loop: { start: 2, end: 4 } }] });
  voice.noteOn("one", 72);
  assert.equal(sources[0].playbackRate.value, 2);
  for (let i = 0; i < 128; i++) voice.scheduleNote(60, 0, .4, .5);
  assert.equal(sources.length, 1);
  assert.deepEqual(sources[0].started, [0, 1 / 8000]);
  assert.equal(sources[0].loopEnd, 4 / 8000);
  audio.currentTime = .2;
  voice.noteOff("one");
  assert.equal(sources[0].stopped, .36);
  voice.scheduleNote(60, .25, .5, .5);
  assert.equal(sources[0].stopped, .25);
  assert.equal(sources[1].stopped, .91);
  voice.dispose();
  assert.equal(sources[1].stopped, .2);
});

test("sampler recording lineage survives JSON transport", async () => {
  const { recordingAsset, samplerRecording } = await import("../dist/sampler-settings.js");
  const { soundAsset } = await import("../dist/workspace.js");
  const original = soundAsset("whistle", sample.data, sample.rate, "microphone");
  const derived = soundAsset("trimmed whistle", sample.data, sample.rate, "experiment", original, "Trim a whistle");
  const sampler = { ...settings, recordings: [samplerRecording(derived)] };
  const patch = { version: 2, id: "whistle", name: "Whistle", instrument: "sampler", settings: sampler };
  const saved = readPatch(JSON.parse(JSON.stringify(packPatch(patch))));
  assert.deepEqual(recordingAsset(saved.settings.recordings[0]), derived);
});
