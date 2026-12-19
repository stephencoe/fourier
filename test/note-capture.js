import assert from "node:assert/strict";
import test from "node:test";
import { assignSoundToPad } from "../dist/builder-settings.js";
import { captureMatches, captureTiming } from "../dist/note-capture.js";
import { packPatch, readPatch, samplePatch } from "../dist/patch-library.js";
import { newRack, packRack, readRack, trackFromPatch } from "../dist/rack-session.js";
import { samplerSettings } from "../dist/sampler-settings.js";
import { defaultSampleShape } from "../dist/sample-shape.js";
import { createSampler } from "../dist/sampler.js";
import { soundAsset } from "../dist/workspace.js";

const clank = soundAsset("Clank", new Float32Array(8000), 8000, "microphone");
const patch = samplePatch("Clank", clank, clank, 57);

test("capture transforms the actual MIDI note and bounds the authored gate and tail", () => {
  const high = captureTiming(patch, 88);
  assert.equal(high.speed, 2 ** (31 / 12));
  assert.equal(high.duration, 1 / high.speed);
  assert.equal(captureTiming(patch, 57).speed, 1);
  assert.equal(captureTiming(patch, 45).duration, 2);
  const shaped = { ...patch, shape: defaultSampleShape };
  assert.deepEqual(captureTiming(shaped, 57, .2), { speed: 1, duration: .23, gate: .2, early: true });
  assert.equal(captureTiming(shaped, 57, .99).duration, 1);
  assert.equal(captureMatches(shaped, { ...shaped, auditionOctave: 6 }), true);
  assert.equal(captureMatches(shaped, { ...shaped, root: 56 }), false);
  assert.equal(captureMatches(shaped, { ...shaped, shape: { ...defaultSampleShape, cutoff: 400 } }), false);
  assert.equal(captureMatches(shaped, { ...shaped, sound: { ...clank } }), false);
  assert.deepEqual(readPatch(packPatch(patch)), patch);
});

test("capture pads retain one-shot pitch, timing and original through patch and Rack recall", () => {
  const hit = soundAsset("Snare 01", Float32Array.from({ length: 2400 }, (_, i) => Math.sin(i / 10) / 2),
    8000, "experiment", clank, "Captured note · Clank · A3 → E6 (+31 semitones)");
  const empty = { ...samplerSettings(), builderView: "pads" };
  assert.throws(() => assignSoundToPad(empty, 60, hit, 0, hit.data.length), /original recording/);
  const first = assignSoundToPad(empty, 60, hit, 0, hit.data.length, clank);
  const settings = assignSoundToPad(first, 62, hit, 0, hit.data.length, clank);
  const kit = { version: 2, id: "capture-kit", instrument: "sampler", name: "Kit", settings };
  assert.deepEqual(readPatch(JSON.parse(JSON.stringify(packPatch(kit)))), kit);
  assert.equal(settings.recordings.filter(item => item.source.id === clank.id).length, 1);
  const track = trackFromPatch(kit, 1);
  track.pattern = "60+62" + " .".repeat(15);
  const restored = readRack(JSON.stringify(packRack({ ...newRack(), tracks: [track] }))).tracks[0];
  const sources = [];
  const node = () => ({ connect(next) { return next; }, disconnect() {} });
  const audio = {
    createBuffer: (_, length) => ({ getChannelData: () => new Float32Array(length) }),
    createBiquadFilter: () => ({ ...node(), frequency: {}, Q: {} }),
    createGain: () => ({ ...node(), gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } }),
    createBufferSource() {
      const source = { ...node(), playbackRate: {}, start(...args) { this.started = args; }, stop(time) { this.end = time; } };
      sources.push(source);
      return source;
    },
  };
  const voice = createSampler(audio, node(), restored.native.settings);
  voice.scheduleNote(60, 1, .06, .62);
  voice.scheduleNote(62, 1, .06, .62);
  assert.deepEqual(sources.map(source => [source.playbackRate.value, source.started, source.end]),
    [[1, [1, 0], 1.3], [1, [1, 0], 1.3]]);
  assert.equal(restored.pattern, track.pattern);
  assert.deepEqual(restored.native.settings, kit.settings);
});
