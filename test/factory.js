import { test } from "node:test";
import assert from "node:assert/strict";
import { remix, hit, slices, sequence, transform } from "../dist/kit.js";
import { recorder } from "../dist/record.js";
test("seeded rows, slicing and bounded drum levels", () => {
  assert.deepEqual(remix(32), remix(32));
  assert.notDeepEqual(remix(31), remix(32));
  const x = new Float32Array(8000);
  x[1200] = 1;
  const kit = slices(x, 8000).map((start, r) =>
    hit(x, 8000, start, r, "Clean", 0, 100, 100),
  );
  for (const drum of kit) assert.equal(Math.max(...drum.map(Math.abs)), 1);
  const bar = sequence(kit, remix(32).rows, 8000, 120);
  assert.equal(bar.length, 16000);
  assert.ok(bar.every((v) => Math.abs(v) <= 1));
});
test("sixteenth notes and wraparound", () => {
  const bar = sequence([Float32Array.of(1)], ["0100000000000001"], 8000, 120);
  assert.ok(bar[1000] > 0 && bar[15000] > 0);
  assert.equal(bar[0], 0);
});
test("voice effects alter speed, order, amplitude or timing", () => {
  const x = Float32Array.of(1, 0, 0, 0);
  assert.deepEqual(transform(x, 100, "Reverse"), x.slice().reverse());
  assert.ok(transform(x, 100, "Echo")[16] > 0.29);
  assert.ok(transform(x, 100, "Monster").length > 4);
  assert.ok(transform(x, 100, "Chipmunk").length < 4);
  for (const f of ["Alien", "Robot"])
    assert.notDeepEqual(
      transform(x.slice().reverse(), 100, f),
      x.slice().reverse(),
    );
});
test("late microphone grant is released after cancellation", async (t) => {
  let grant,
    stopped = false;
  for (const [key, value] of Object.entries({
    MediaRecorder: class {},
    navigator: {
      mediaDevices: { getUserMedia: () => new Promise((r) => (grant = r)) },
    },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() =>
      original
        ? Object.defineProperty(globalThis, key, original)
        : delete globalThis[key],
    );
  }
  const mic = recorder(assert.fail, assert.fail, () => {});
  const request = mic.start();
  mic.cancel();
  grant({
    getTracks: () => [
      {
        stop() {
          stopped = true;
        },
      },
    ],
  });
  await request;
  assert.ok(stopped);
});

test("recorder falls back on startup and releases tracks before decoding", async t => {
  let instance;
  let stopped = false;
  const phases = [];
  class Capture {
    static isTypeSupported() { return true; }
    constructor(_stream, options) {
      this.mimeType = options?.mimeType;
      if (this.mimeType.includes("webm")) throw new DOMException("Unavailable", "NotSupportedError");
      instance = this;
      this.state = "inactive";
    }
    start() { this.state = "recording"; }
    stop() { this.state = "inactive"; }
  }
  const stream = { getTracks: () => [{ stop() { stopped = true; } }] };
  for (const [key, value] of Object.entries({
    MediaRecorder: Capture,
    navigator: { mediaDevices: { getUserMedia: async () => stream } },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => original
      ? Object.defineProperty(globalThis, key, original)
      : delete globalThis[key]);
  }
  let decoded = false;
  const mic = recorder(async bytes => {
    assert.ok(stopped);
    assert.equal(bytes.byteLength, 1);
    return { sampleRate: 48000, getChannelData: () => Float32Array.of(0.4) };
  }, () => { decoded = true; }, phase => phases.push(phase));
  await mic.start();
  assert.equal(instance.mimeType, "audio/ogg;codecs=opus");
  mic.finish();
  assert.ok(stopped);
  instance.ondataavailable({ data: new Blob(["x"]) });
  await instance.onstop();
  assert.ok(decoded);
  assert.deepEqual(phases, ["waiting", "recording", "processing", "processing", "idle"]);
});
