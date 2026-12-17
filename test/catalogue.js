import test from "node:test";
import assert from "node:assert/strict";
import { arrangement, arrangements } from "../dist/arrangements.js";
import { readRack, packRack } from "../dist/rack-session.js";
for (const id of Object.keys(arrangements)) test(id+" editable library copy", () => {
  const a = arrangement(id);
  const b = readRack(JSON.stringify(packRack(a)));
  assert.equal(b.arrangement,id);
  if (!a.tracks.length) return;
  a.tracks[0].pattern = "";
  assert.equal(arrangement(id).tracks[0].pattern,b.tracks[0].pattern);
});
