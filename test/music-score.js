import test from "node:test";
import assert from "node:assert/strict";
import { emptyScore, readScore, scoreGrid, scorePhrase, scoreTime, soundingNotes, pitchName } from "../dist/music-score.js";
import { readMidi, scoreFromMidi, writeMidi } from "../dist/midi.js";
import { newRack, packRack, readRack } from "../dist/rack-session.js";
import { scoreRack } from "../dist/score-player.js";
import { rackScoreTimeline, scoreWindows } from "../dist/rack-score.js";
import { presetPatch } from "../dist/synth-presets.js";
import { fmDefault } from "../dist/fm.js";

function fixture() {
  const score = emptyScore("Timing", 120, 1);
  score.phrases[0] = {
    id: "opening", name: "Opening", length: 1920,
    notes: [
      { tick: 120, duration: 720, pitch: 60, velocity: 52 },
      { tick: 120, duration: 240, pitch: 64, velocity: 101 },
      { tick: 240, duration: 840, pitch: 60, velocity: 84 },
      { tick: 1440, duration: 360, pitch: 79, velocity: 94 },
    ],
    pedal: [{ tick: 300, down: true }, { tick: 960, down: false }, { tick: 1600, down: true }],
    expression: [{ tick: 0, value: 127 }, { tick: 119, value: 87 }],
  };
  score.tempos.push({ tick: 480, us: 1000000 });
  score.meters = [{ tick: 0, beats: 3, unit: 4 }, { tick: 1440, beats: 6, unit: 8 }];
  return score;
}

test("schema rejects unknown versions, invalid maps, bounds and missing phrases", () => {
  for (const corrupt of [
    score => score.version = 2,
    score => score.ppq = 0,
    score => score.tempos[0].tick = 1,
    score => score.meters[0].unit = 3,
    score => score.phrases.push(score.phrases[0]),
    score => score.phrases[0].notes[0].duration = 1920,
    score => score.phrases[0].notes[0].velocity = 0,
    score => score.sections.push({ name: "Outro", phrase: "missing", repeat: 1 }),
  ]) {
    const score = fixture();
    corrupt(score);
    assert.throws(() => readScore(score));
  }
  assert.deepEqual(readScore(fixture()), fixture());
  assert.equal(pitchName(60), "C4");
  assert.equal(pitchName(0), "C-1");
});

test("interprets overlapping notes, repeated sections, pedal and clipped loop edges deterministically", () => {
  const score = fixture();
  score.sections = [{ name: "Repeat", phrase: "opening", repeat: 2 }];
  const flat = scorePhrase(readScore(score));
  assert.equal(flat.length, 3840);
  assert.deepEqual(soundingNotes(flat).map(n => [n.tick, n.duration, n.pitch, n.velocity]), [
    [120, 840, 60, 52], [120, 840, 64, 101], [240, 840, 60, 84], [1440, 480, 79, 94],
    [2040, 840, 60, 52], [2040, 840, 64, 101], [2160, 840, 60, 84], [3360, 480, 79, 94],
  ]);
  assert.deepEqual(soundingNotes(flat, 370, 480).map(n => [n.tick, n.duration]), [[370, 110], [370, 110], [370, 110]]);
  assert.deepEqual(soundingNotes(flat, 370, 480, true).map(n => n.velocity), [80, 80]);
  assert.deepEqual(scoreGrid(score, 1920).map(e => [e.tick, e.bar, e.beat]), [
    [0, 1, 1], [480, 1, 2], [960, 1, 3], [1440, 2, 1], [1680, 2, 2],
  ]);
});

test("a new phrase's initial pedal cannot hold a note from the preceding section", () => {
  const score = fixture();
  const phrase = score.phrases[0];
  phrase.pedal = [{ tick: 0, down: true }];
  phrase.notes = [{ tick: 0, duration: phrase.length, pitch: 60, velocity: 52 }];
  score.sections = [{ name: "Repeat", phrase: phrase.id, repeat: 2 }];
  const flat = scorePhrase(readScore(score));
  assert.deepEqual(soundingNotes(flat).map(n => [n.tick, n.duration]), [[0, 1920], [1920, 1920]]);
});

test("tempo changes affect both edges, independent of the Rack instrument, and persist", () => {
  const document = readScore(fixture());
  const selection = { document, phrase: "opening" };
  const time = scoreTime(document);
  assert.equal(time.at(120), .125);
  assert.equal(time.at(960), 1.5);
  assert.equal(time.tick(1.5), 960);
  const meta = { version: 2, name: "Test", id: "abcdef" };
  const rack = scoreRack(selection, { ...meta, instrument: "synth", settings: presetPatch(0) });
  const fm = scoreRack(selection, { ...meta, instrument: "fm", settings: fmDefault });
  const plan = scoreWindows(rack.tracks[0].score, rack.scoreClock);
  assert.deepEqual(plan, scoreWindows(fm.tracks[0].score, fm.scoreClock));
  assert.equal(plan[1].notes[0].offset, 0);
  assert.equal(plan[1].notes[0].duration, 1.375);
  assert.equal(plan[1].notes[0].velocity, 52 / 127);
  assert.equal(plan[0].expression[1].offset, 119 / 960);
  const timing = rackScoreTimeline(rack.scoreClock);
  assert.equal(timing.stepCount, 16);
  assert.equal(timing.duration(3), .125);
  assert.equal(timing.duration(4), .25);
  const saved = packRack(rack);
  assert.equal(saved.version, 4);
  const restored = readRack(JSON.stringify(saved));
  assert.deepEqual(restored.scoreClock, rack.scoreClock);
  assert.deepEqual(restored.tracks[0].score.document, document);
  assert.deepEqual(readRack(JSON.stringify(packRack(newRack()))).tracks, newRack().tracks);
});

test("a partial score window changes the loop length while delay follows the tempo", () => {
  const timeline = rackScoreTimeline({ ...fixture(), from: 0, to: 500, speed: 2 });
  assert.equal(timeline.stepCount, 5);
  assert.ok(Math.abs(timeline.duration(4) - 1 / 48) < 1e-12);
  assert.equal(timeline.effectStep(3), .0625);
  assert.equal(timeline.effectStep(4), .125);
});

test("MIDI preserves PPQN, meter, tempo, note edges, velocities, pedal and expression", () => {
  const original = readScore(fixture());
  const restored = scoreFromMidi(readMidi(writeMidi(original)), original.title);
  assert.deepEqual(restored.tempos, original.tempos);
  assert.deepEqual(restored.meters, original.meters);
  const phrase = original.phrases[0], replay = restored.phrases[0];
  for (const key of ["length", "notes", "pedal", "expression"]) assert.deepEqual(replay[key], phrase[key]);
  assert.equal(restored.ppq, original.ppq);
  phrase.notes[2].duration = 1;
  assert.throws(() => writeMidi(original), /nested notes/);
});

test("pitched presets use supported velocity and stop PCM allocation when slots are full", async () => {
  const { createPhysical, physicalDefault } = await import("../dist/physical.js");
  let allocated = 0, stopped = 0;
  const node = () => ({
    connect(next) { return next; }, disconnect() {},
    gain: { cancelScheduledValues() {}, setTargetAtTime() {} },
  });
  const context = {
    currentTime: 0,
    createGain: node,
    createWaveShaper: node,
    createBuffer() { allocated++; return { duration: 3, copyToChannel() {} }; },
    createBufferSource() { return { ...node(), start() {}, stop() { stopped++; } }; },
  };
  const instrument = createPhysical(context, node());
  for (let i = 0; i < 100; i++) instrument.scheduleNote(i, physicalDefault, 1, 1, .7);
  assert.equal(allocated, 8);
  instrument.dispose();
  assert.equal(stopped, 16);
});
