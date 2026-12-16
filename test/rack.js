import assert from "node:assert/strict";
import test from "node:test";
import { rackSettings, renderRackDrums } from "../dist/rack.js";
import { libraryRate } from "../dist/library.js";

test("rack percussion repeats deterministically at Loop Machine bar length", () => {
  const drums = renderRackDrums(137, rackSettings.drums);
  assert.equal(drums.length, Math.round(240 * libraryRate / 137));
  assert.deepEqual(drums, renderRackDrums(137, rackSettings.drums));
  assert.ok(drums.some(sample => Math.abs(sample) > 0.1));
  assert.ok(drums.every(sample => Math.abs(sample) <= 1));
});

import { instrumentState, parseRackPattern } from "../dist/rack-instruments.js";
import { audibleTracks, canAddInstrument, newRack, readRack } from "../dist/rack-session.js";

test("rack instances own their patches, respect limits and round trip", () => {
  const config = newRack();
  const first = instrumentState("synth", 5);
  const second = instrumentState("synth", 6);
  config.tracks.push(first, second);
  first.parameters.cutoff = 500;
  assert.equal(second.parameters.cutoff, 1400);
  assert.deepEqual(readRack(JSON.stringify(config)), config);
  config.tracks.push(instrumentState("synth", 7));
  assert.equal(canAddInstrument(config.tracks, "synth"), false);
  assert.throws(() => readRack(JSON.stringify({ ...config, tracks: [first, first] })));
  assert.throws(() => parseRackPattern("kick", "1000"));
});

test("solo isolates instances and mute overrides solo", () => {
  const { tracks } = newRack();
  tracks[0].solo = true;
  tracks[2].solo = true;
  tracks[2].mute = true;
  assert.deepEqual(audibleTracks(tracks), [tracks[0]]);
  tracks[0].mute = true;
  assert.deepEqual(audibleTracks(tracks), [tracks[1], tracks[3]]);
});

import { arrangementStep } from "../dist/rack-session.js";

test("one- and two-bar patterns repeat on the same four-bar arrangement grid", () => {
  const one = parseRackPattern("kick", "1000000000000000");
  const two = parseRackPattern("sample", "1000000000000000 | 0100000000000000");
  const onsets = events => Array.from({ length: 64 }, (_, step) => {
    const { barStart, index } = arrangementStep(step, events.length);
    return events[barStart + index].note === null ? -1 : step;
  }).filter(step => step >= 0);
  assert.deepEqual(onsets(one), [0, 16, 32, 48]);
  assert.deepEqual(onsets(two), [0, 17, 32, 49]);
  const { tracks } = newRack();
  tracks[0].layer = 3;
  tracks[0].solo = true;
  assert.deepEqual(audibleTracks(tracks, 2), tracks.slice(1));
  assert.deepEqual(audibleTracks(tracks, 3), [tracks[0]]);
});

import { automationSegment, readLane } from "../dist/rack-automation.js";
import { acidArrangement } from "../dist/rack-demo.js";

test("automation interpolates on beats and holds the last point to loop end", () => {
  const points = [{ beat: 1, value: 200 }, { beat: 5, value: 1000 }];
  const linear = readLane("linear", points, 90, 5000);
  const step = readLane("step", points, 90, 5000);
  assert.deepEqual(automationSegment(linear, 8, 4, 300), [600, 650]);
  assert.deepEqual(automationSegment(linear, 15, 4, 300), [950, 1000]);
  assert.deepEqual(automationSegment(linear, 63, 4, 300), [1000, 1000]);
  assert.deepEqual(automationSegment(linear, 8, 1, 300), [200, 200]);
  assert.deepEqual(automationSegment(step, 15, 4, 300), [200, 200]);
  assert.deepEqual(automationSegment(step, 16, 4, 300), [1000, 1000]);
  assert.throws(() => readLane("step", points.toReversed(), 90, 5000));
  assert.throws(() => readLane("step", [{ beat: 1, value: 5001 }], 90, 5000));
});

test("the original acid arrangement round trips with bounded routing and independent lanes", () => {
  const config = acidArrangement();
  assert.deepEqual(readRack(JSON.stringify(config)), config);
  assert.deepEqual(audibleTracks(config.tracks, 1).map(track => track.type), ["kick"]);
  assert.deepEqual(audibleTracks(config.tracks, 3).map(track => track.type), ["acid", "kick", "hat", "sample"]);
  config.tracks[0].send = 1.01;
  assert.throws(() => readRack(JSON.stringify(config)), /routing/);
});

import { acidBass } from "../dist/reconstruction.js";

test("legacy Rack and Reconstruction settings retain patterns and patch values", () => {
  const config = readRack(JSON.stringify(acidBass));
  const [acid, kick, hat, clap] = config.tracks;
  assert.equal(config.bpm, acidBass.bpm);
  assert.equal(acid.pattern, acidBass.sequence);
  assert.equal(acid.parameters.cutoff, acidBass.patch.cutoff);
  assert.deepEqual([kick.pattern, clap.pattern, hat.pattern], acidBass.mixer.drums);
  assert.ok([kick, hat, clap].every(track => track.mute));
});
