import assert from "node:assert/strict";
import { library, librarySound } from "../dist/library.js";

assert.equal(new Set(library.map(sound => sound.id)).size, 10);
for (const [index, sound] of library.entries()) {
  const clip = librarySound(index);
  assert.equal(clip.id, sound.id);
  assert.equal(clip.data.length, Math.round(clip.rate * clip.duration));
  assert.equal(Math.abs(clip.data[0]), 0);
  assert.equal(Math.abs(clip.data.at(-1)), 0);
  assert.ok(clip.data.every(x => Number.isFinite(x) && Math.abs(x) <= 0.65));
  assert.ok(clip.data.some(x => Math.abs(x) > 0.02));
  assert.deepEqual(clip.data, librarySound(index).data);
}
