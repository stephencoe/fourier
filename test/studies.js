import test from "node:test";
import assert from "node:assert/strict";
import { arrangement } from "../dist/arrangements.js";
import { scorePhrase } from "../dist/music-score.js";
import { packRack, readRack } from "../dist/rack-session.js";
import { listeningCandidates, studies, studyArrangement, studyScores } from "../dist/studies.js";

for (const [id, item] of Object.entries(studies)) test(id + " score and candidate round trips", () => {
  const document = studyScores[id];
  const first = document.phrases[0];
  const selection = { document, phrase: first.id };
  const original = arrangement(id);
  for (const patch of listeningCandidates(id)) {
    if (id === "dream" && patch.instrument === "synth") {
      assert.throws(() => studyArrangement(id, selection, patch), /available Rack lanes/);
      continue;
    }
    const rack = studyArrangement(id, selection, patch);
    const copy = readRack(JSON.stringify(packRack(rack)));
    assert.deepEqual(copy.tracks[item.lead].native, patch);
    assert.deepEqual(copy.tracks[item.lead].score.document, document);
    assert.equal(rack.scoreClock.to, 16 * document.ppq);
    assert.equal(rack.tracks.length, original.tracks.length);
    assert.equal(rack.tracks[item.lead].layer, original.tracks[item.lead].layer);
    for (const [i, track] of rack.tracks.entries()) if (i !== item.lead)
      assert.equal(track.pattern, original.tracks[i].pattern);
    const score = copy.tracks[item.lead].score;
    assert.equal(scorePhrase(score.document, score.phrase).notes.length, document.sections.length ? first.notes.length * 4 : first.notes.length);
  }
  assert.equal(packRack(original).version, original.tracks.some(track => track.patch) ? 3 : 2);
});

test("Children's expressiveness exercise shares the opening pitches with the original study", () => {
  const [original, expressive] = studyScores.dream.phrases;
  assert.deepEqual(expressive.notes.map(n => [n.pitch, n.tick]),
    original.notes.slice(0, expressive.notes.length).map(n => [n.pitch, n.tick]));
  assert.ok(expressive.pedal.length);
  assert.ok(expressive.expression.length);
  assert.deepEqual(listeningCandidates("dream").map(p => p.instrument), ["physical", "fm", "synth"]);
});

test("dry level matching reaches a shared bounded RMS without using the ceiling for normalisation", async () => {
  const { matchedMonitor } = await import("../dist/study-audition.js");
  const levels = [{ rms: .0009, peak: .006 }, { rms: .002, peak: .026 }];
  const a = matchedMonitor(levels, 0), b = matchedMonitor(levels, 1);
  assert.ok(a <= 12 && b <= 12);
  assert.equal(levels[0].rms * a, levels[1].rms * b);
  assert.ok(levels[1].peak * b <= .105);
});
