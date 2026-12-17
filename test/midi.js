import test from "node:test";
import assert from "node:assert/strict";
import { readMidi, midiPatterns, midiLimit } from "../dist/midi.js";
const end=[0,255,47,0];
function file(...tracks) {
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,tracks.length,0,96,
    ...tracks.flatMap(t=>[77,84,114,107,0,0,0,t.length+4,...t,...end])]);
}
test("tempo changes across tracks, running status and simultaneous pitches",()=>{
  const data=file([96,255,81,3,15,66,64],[0,144,60,90,0,64,100,96,60,0,96,64,0,0,145,67,50,48,67,0]);
  const {notes,division}=readMidi(data);
  assert.deepEqual(notes.map(n=>[n.channel,n.note,n.velocity,n.at,n.duration]),[[1,60,90,0,.5],[1,64,100,0,1.5],[2,67,50,1.5,.5]]);
  const {patterns}=midiPatterns(notes,division);
  assert.equal(patterns.length,2);
  assert.ok(patterns[1].startsWith("64!"));
  for (let i=0;i<data.length;i++) assert.throws(()=>readMidi(data.slice(0,i)));
});
test("reject malformed status, lengths, missing releases and oversized input",()=>{
  for (const data of [file([0,60,0]),file([0,144,60,100]),file([128,128,128,128,0]),file([0,255,1,127]),new Uint8Array(midiLimit+1)])
    assert.throws(()=>readMidi(data));
});
