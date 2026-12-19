import { test } from "node:test";
import assert from "node:assert/strict";
import { namedSound, soundColour } from "../dist/context-sound-picker.js";
import { assignPad, padNotes, starterBeat } from "../dist/builder-settings.js";
import { packPatch, readPatch, samplePatch } from "../dist/patch-library.js";
import { parseRackPattern } from "../dist/rack-instruments.js";
import { samplerSettings, zoneSelector } from "../dist/sampler-settings.js";
import { soundAsset } from "../dist/workspace.js";

const original = soundAsset("Pan", Float32Array.of(0, .4, -.3, .2, 0), 8000, "microphone");
const recording = { name: original.name, data: original.data, rate: original.rate };

test("builder replaces a mapping while preserving untrimmed original audio", () => {
  const empty = { ...samplerSettings(), builderView: "pads" };
  const kit = assignPad(empty, padNotes[2], recording, 1, 4);
  assert.equal(kit.recordings[0].data, original.data);
  const selected = zoneSelector(kit.zones);
  assert.equal(selected(padNotes[1], 90), undefined);
  assert.equal(selected(padNotes[2], 90).root, padNotes[2]);
  assert.deepEqual([kit.zones[0].start, kit.zones[0].end], [1, 4]);
  const replacement = assignPad(kit, padNotes[2], { ...recording, name: "Spoon" }, 0, 5);
  assert.equal(replacement.recordings[0].data, original.data);
  assert.equal(replacement.recordings[replacement.zones[0].recording].name, "Spoon");
  assert.equal(kit.zones[0].recording, 0);
  assert.equal(replacement.zones.length, 1);
});

test("audition octave round trips independently from pitch, pad mapping and beat", () => {
  const initial = assignPad({ ...samplerSettings(), builderView: "keyboard" }, padNotes[0], recording, 0, 5);
  const settings = { ...initial, performanceView: "pads", auditionOctave: 6, zones: [{ ...initial.zones[0], root: 58, tune: -100 }] };
  const patch = { version: 2, name: "Kitchen Drum Kit", id: "kitchen", instrument: "sampler", settings };
  const restored = readPatch(JSON.parse(JSON.stringify(packPatch(patch))));
  assert.deepEqual(restored, patch);
  assert.equal(restored.settings.builderView, "keyboard");
  assert.equal(restored.settings.performanceView, "pads");
  assert.deepEqual(readPatch(packPatch({ ...patch, settings: { ...settings, performanceView: "future" } })).settings,
    readPatch(packPatch({ ...patch, settings: { ...settings, performanceView: undefined } })).settings);
  assert.equal(starterBeat(settings), starterBeat(initial));
  assert.deepEqual(parseRackPattern("sampler", starterBeat(settings)).filter(step => step.note !== null).map(step => step.note),
    Array(4).fill(padNotes[0]));
  assert.throws(() => readPatch(packPatch({ ...patch, settings: { ...settings, auditionOctave: 12 } })), /out of range/);
});

test("old single-sample patches still open and an added audition octave survives export", () => {
  const legacy = samplePatch("Pan", original);
  assert.deepEqual(readPatch(packPatch(legacy)), legacy);
  const edited = { ...legacy, auditionOctave: 3 };
  assert.deepEqual(readPatch(packPatch(edited)), edited);
});

test("friendly names preserve the audio, source identity and a legacy filename", () => {
  const raw = soundAsset("desk_snap_01.wav", original.data, original.rate, "file");
  const friendly = namedSound(raw);
  assert.equal(friendly.name, "Desk snap 01");
  assert.equal(friendly.id, raw.id);
  assert.equal(friendly.data, raw.data);
  assert.equal(soundColour(friendly.id), soundColour(raw.id));
  assert.deepEqual(namedSound(friendly, "Desk snap").history, ["Imported file: desk_snap_01.wav"]);
});

test("pads share immutable audio with independent portable display names and shaping", async () => {
  const { assignSoundToPad } = await import("../dist/builder-settings.js");
  const { trackFromPatch, newRack, packRack, readRack } = await import("../dist/rack-session.js");
  let settings = assignSoundToPad({ ...samplerSettings(), builderView: "pads" }, padNotes[0], original, 0, 5);
  settings = assignSoundToPad(settings, padNotes[1], original, 1, 4);
  assert.equal(settings.recordings.length, 1);
  const patch = { version: 2, instrument: "sampler", id: "clank", name: "Clank", settings };
  const first = trackFromPatch(patch, 1);
  const second = trackFromPatch(patch, 2);
  first.native.settings.zones[0] = { ...first.native.settings.zones[0], name: "Low clank", tune: -1200, gain: .5 };
  assert.equal(first.native.settings.recordings[0].data, second.native.settings.recordings[0].data);
  const rack = readRack(JSON.stringify(packRack({ ...newRack(), tracks: [first, second] })));
  assert.equal(rack.tracks[0].native.settings.zones[0].name, "Low clank");
  assert.equal(rack.tracks[0].native.settings.zones[0].root, padNotes[0]);
  assert.equal(rack.tracks[0].native.settings.zones[1].name, undefined);
  assert.equal(rack.tracks[1].native.settings.zones[0].tune, undefined);
  assert.equal(patch.settings.zones[0].tune, undefined);
  assert.equal(rack.tracks[0].native.settings.recordings[0].source.originId, original.id);
});

test("duplicating and branching a pad history preserves its source, root interval and siblings", async () => {
  const { zoneFor, duplicateZone, rememberZone, moveZoneHistory, replaceZone } = await import("../dist/sample-history.js");
  const [first, next, sibling] = padNotes;
  let settings = assignPad({ ...samplerSettings(), builderView: "pads" }, first, recording, 1, 4, true);
  const source = { ...settings.zones[0], root: first - 3, name: "Snap", gain: .5, tune: -400 };
  settings = replaceZone(settings, first, source);
  settings = duplicateZone(settings, source, next);
  settings = duplicateZone(settings, source, sibling);
  const variant = zoneFor(settings, next);
  assert.equal(next - variant.root, first - source.root);
  assert.equal(variant.recording, source.recording);
  assert.equal(settings.recordings.length, 1);
  assert.equal(variant.oneShot, true);
  const history = new Map();
  rememberZone(history, next, undefined, variant);
  const changed = { ...variant, name: "Click", start: 2, tune: 1200 };
  rememberZone(history, next, variant, changed);
  settings = replaceZone(settings, next, changed);
  settings = moveZoneHistory(history, settings, next, "undo");
  assert.equal(zoneFor(settings, next), variant);
  settings = moveZoneHistory(history, settings, next, "redo");
  assert.equal(zoneFor(settings, next), changed);
  settings = moveZoneHistory(history, settings, next, "undo");
  settings = moveZoneHistory(history, settings, next, "undo");
  assert.equal(zoneFor(settings, next), undefined);
  assert.equal(zoneFor(settings, first), source);
  assert.equal(zoneFor(settings, sibling).tune, source.tune);
  assert.equal(settings.recordings[0].data, original.data);
  rememberZone(history, next, undefined, { ...variant, name: "Branch" });
  assert.equal(history.get(next).redo.length, 0);
  for (let tune = 0; tune < 20; tune++) rememberZone(history, next, variant, { ...variant, tune });
  assert.equal(history.get(next).undo.length, 12);
});

test("Keys audition transposes the selected pad without changing its stored mapping", async () => {
  const { keyboardAuditionSettings } = await import("../dist/builder-settings.js");
  const kit = assignPad({ ...samplerSettings(), builderView: "pads" }, padNotes[2], recording, 0, 5, true);
  const pad = { ...kit.zones[0], root: 58, tune: -200 };
  const audition = keyboardAuditionSettings(kit, pad);
  const selected = zoneSelector(audition.zones);
  for (const note of [48, 60, 64, 72]) {
    const key = selected(note, 90);
    assert.equal(note - key.root + key.tune / 100, pad.low - pad.root + pad.tune / 100 + note - 60);
    assert.equal(key.oneShot, true);
  }
  assert.equal(audition.recordings, kit.recordings);
  assert.equal(kit.zones[0].low, 62);
  assert.equal(kit.zones[0].high, 62);
});

test("a pitched voice reuses the captured PCM and retains the heard tuning at its chosen note", async () => {
  const { pitchedPadSettings } = await import("../dist/builder-settings.js");
  const { samplerPitchRatio } = await import("../dist/sampler-settings.js");
  const kit = assignPad({ ...samplerSettings(), builderView: "pads" }, 62, recording, 1, 5, true);
  const pad = { ...kit.zones[0], root: 60, tune: 400 };
  const voice = pitchedPadSettings(kit, pad, 60);
  assert.equal(voice.recordings[0].data, kit.recordings[0].data);
  assert.deepEqual([voice.zones[0].low, voice.zones[0].high, voice.zones[0].start, voice.zones[0].end], [0, 127, 1, 5]);
  assert.equal(voice.builderView, undefined);
  assert.equal(voice.zones[0].oneShot, true);
  assert.equal(kit.zones[0].low, 62);
  const zone = voice.zones[0];
  assert.equal(samplerPitchRatio(zone, 60), samplerPitchRatio(pad, 62));
  assert.equal(samplerPitchRatio(zone, 72), 2 * samplerPitchRatio(zone, 60));
  assert.ok(Math.abs(samplerPitchRatio(zone, 61) / samplerPitchRatio(zone, 60) - 2 ** (1 / 12)) < 1e-12);
  assert.deepEqual(readPatch(JSON.parse(JSON.stringify(packPatch({ version:2, id:"voice", name:"Banana", instrument:"sampler", settings:voice })))).settings, voice);
});
