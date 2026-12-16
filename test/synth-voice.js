import assert from "node:assert/strict";
import { test } from "node:test";
import { noteFrequency, selectVoice, tuning, voiceCount } from "../dist/synth-voice.js";

test("chromatic tuning, octaves and cents", () => {
  assert.equal(noteFrequency(69), 440);
  assert.equal(noteFrequency(57), 220);
  assert.equal(tuning({ octave: -1, semitone: 7, fine: -5 }), -505);
});

test("bounded allocator prefers free slots, then oldest tail, then oldest held note", () => {
  const voices = Array.from({ length: voiceCount }, (_, order) => ({ order, until: 0, token: String(order) }));
  assert.equal(selectVoice(voices, 0), voices[0]);
  voices[5].token = undefined;
  voices[5].until = 2;
  assert.equal(selectVoice(voices, 0), voices[5]);
  voices[6].token = undefined;
  assert.equal(selectVoice(voices, 0), voices[6]);
});
