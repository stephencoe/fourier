import assert from "node:assert/strict";
import { previewQueue } from "../dist/preview-queue.js";

const controller = new AbortController();
const queue = previewQueue(controller.signal, 1);
const started = Promise.withResolvers();
const finish = Promise.withResolvers();
const latest = Promise.withResolvers();
const rendered = [];

queue(async current => {
  rendered.push("first");
  started.resolve();
  await finish.promise;
  assert.equal(current(), false);
});
await started.promise;
queue(async () => rendered.push("superseded"));
queue(async current => {
  assert.equal(current(), true);
  rendered.push("latest");
  latest.resolve();
});
assert.deepEqual(rendered, ["first"]);
finish.resolve();
await latest.promise;

queue(async () => rendered.push("aborted"));
controller.abort();
await new Promise(resolve => setTimeout(resolve, 20));
assert.deepEqual(rendered, ["first", "latest"]);
