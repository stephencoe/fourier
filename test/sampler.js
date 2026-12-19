import { test } from "node:test";
import assert from "node:assert/strict";
import { packPatch, readPatch } from "../dist/patch-library.js";
import { newRack, packRack, readRack, trackFromPatch } from "../dist/rack-session.js";
import { readSampler, samplerSettings, samplerZone, zoneSelector } from "../dist/sampler-settings.js";
import { createInstrument, parseRackPattern } from "../dist/rack-instruments.js";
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

function testAudio() {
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
  return { audio, node, sources };
}

test("sampler adjusts pitch, sustains a loop through note-off and steals the oldest voice", () => {
  const { audio, node, sources } = testAudio();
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


test("Rack sampler hits share an onset and survive arrangement export and recall", () => {
  const { audio, sources } = testAudio();
  const patch = { version: 2, id: "kit", name: "Kitchen kit", instrument: "sampler",
    settings: { ...settings, zones: [{ ...samplerZone(0, 5, 60), low: 60, high: 60 }, { ...samplerZone(0, 5, 61), low: 61, high: 61, start: 1 }] } };
  const track = trackFromPatch(patch, 1);
  const rest = " .".repeat(15);
  track.pattern = "60+61!" + rest + " | 61" + rest;
  const copy = trackFromPatch(patch, 2);
  const { tracks } = readRack(JSON.stringify(packRack({ ...newRack(), tracks: [track, copy] })));
  assert.equal(tracks[0].pattern, track.pattern);
  assert.equal(tracks[1].pattern, copy.pattern);
  const events = parseRackPattern("sampler", tracks[0].pattern);
  const kit = createInstrument(audio, tracks[0], 0);
  kit.schedule(events.slice(0, 16), 0, .25, .15);
  assert.deepEqual(sources.map(source => source.started), [[.25, 0], [.25, 1 / 8000]]);
  assert.equal(events[16].note, 61);
  for (const invalid of ["60+60", "60+.", "60+99", "60+61+62+63+64+65+66+67+68"])
    assert.throws(() => parseRackPattern("sampler", invalid + rest));
  assert.throws(() => parseRackPattern("acid", "60+61" + rest));
});

test("a contextual Rack draft affects only future hits on the selected instrument", async () => {
  const { shapeZone } = await import("../dist/context-sound-editor.js");
  const { audio, sources } = testAudio();
  const zone = { ...settings.zones[0], low: 60, high: 60, oneShot: true };
  const sister = { ...zone, low: 61, high: 61, root: 61 };
  const patch = { version: 2, id: "kit", name: "Clank", instrument: "sampler",
    settings: { ...settings, zones: [zone, sister] } };
  const first = createInstrument(audio, trackFromPatch(patch, 1), 0);
  const second = createInstrument(audio, trackFromPatch(patch, 2), 0);
  const events = parseRackPattern("sampler", "60+61" + " .".repeat(15));
  first.schedule(events, 0, .15, .15);
  const draft = shapeZone(zone, { start: 1, end: 4, gain: .5, tune: -1200 }, sample.data.length);
  first.setSamplerZones([draft, sister]);
  first.schedule(events, 0, .30, .15);
  second.schedule(events, 0, .30, .15);
  first.setSamplerZones([zone, sister]);
  first.schedule(events, 0, .45, .15);
  assert.deepEqual(sources.map(source => source.playbackRate.value), [1, 1, .5, 1, 1, 1, 1, 1]);
  assert.deepEqual(sources.map(source => source.started[1]), [0, 0, 1 / 8000, 0, 0, 0, 0, 0]);
  assert.equal(sources[0].stopped, .15 + 5 / 8000);
  assert.equal(zone.tune, undefined);
  assert.throws(() => shapeZone(zone, { start: 1, end: 6, gain: 1 }, sample.data.length));
  assert.throws(() => shapeZone(zone, { start: 1, end: 4, tune: 1201, gain: 1 }, sample.data.length));
});

test("a one-shot keeps a 0.78-second trim across fast steps, with simultaneous hits and bounded retriggers", () => {
  const { audio, sources } = testAudio();
  const recording = { ...sample, data: new Float32Array(8000) };
  const zone = { ...samplerZone(0, 6420), start: 180, low: 60, high: 61, tune: 400, oneShot: true };
  const voice = createSampler(audio, audio.createGain(), {
    ...settings, recordings: [recording], zones: [zone], polyphony: 2,
  });
  const natural = .78 / 2 ** (4 / 12);
  voice.scheduleNote(60, .05, (60 / 138 / 4) * .82, .62);
  voice.scheduleNote(61, .05, .05, .62);
  voice.noteOff("unrelated");
  assert.equal(sources[0].stopped, .05 + natural);
  assert.deepEqual(sources[0].started, [.05, 180 / 8000]);
  assert.ok(sources[1].stopped > .5);
  voice.scheduleNote(60, .15, .20, .62);
  assert.equal(sources[0].stopped, .15);
  assert.equal(sources[2].stopped, .15 + natural);
});
