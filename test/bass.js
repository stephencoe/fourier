import assert from "node:assert/strict";
import { basses,bassRack,beating,monitorPatch } from "../dist/bass.js";
import { packRack,readRack } from "../dist/rack-session.js";
import { noteFrequency } from "../dist/synth-voice.js";
assert.equal(noteFrequency(33),55);
assert.equal(beating(33,0),0);
assert.ok(Math.abs(beating(33,32)-2.052)<.001);
for (const preset of basses) {
  const rack=bassRack(preset);
  const tracks=readRack(JSON.stringify(packRack(rack))).tracks;
  assert.deepEqual(tracks.map(t=>t.native),rack.tracks.map(t=>t.native));
  assert.equal(tracks[1].effect.drive,preset.drive);
}

for (const preset of basses) {
  assert.deepEqual(monitorPatch(preset,false,true),monitorPatch(preset,false,false));
  const normal=monitorPatch(preset,true,false);
  const phone=monitorPatch(preset,true,true);
  assert.deepEqual(phone.oscillators.map(o=>o.octave),[2,2]);
  assert.ok(phone.filter.cutoff>=600);
  assert.equal(phone.detune,normal.detune);
  assert.deepEqual(bassRack(preset).tracks[1].native.settings,normal);
}
