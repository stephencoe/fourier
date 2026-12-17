import assert from "node:assert/strict";
import { spectralFixture, renderSpectrum, spectralSizes } from "../dist/spectral.js";

const rate = 24000;
const room = { from: 0, to: 1, low: 410, high: 470, operation: "attenuate", amount: -72, shift: 0 };
const measure = (data, hz) => {
  let re = 0, im = 0;
  for (let i = rate * .3; i < rate * .7; i++) {
    re += data[i] * Math.cos(2 * Math.PI * hz * i / rate);
    im += data[i] * Math.sin(2 * Math.PI * hz * i / rate);
  }
  return Math.hypot(re, im) * 2 / (.4 * rate);
};
const original = Float32Array.from({ length: rate }, (_, i) =>
  .4 * Math.sin(2 * Math.PI * 440 * i / rate) + .27 * Math.sin(2 * Math.PI * 1000 * i / rate));

for (const size of spectralSizes) {
  for (const length of [1, 21, size / 2 - 1, size, size + 27, rate - 3]) {
    const input = original.slice(0, length);
    input[0] = .83;
    if (length > 1) input[length - 1] = -.72;
    const output = await renderSpectrum(input, rate, { size, upper: 6000, regions: [] });
    assert.equal(output.data.length, length);
    for (let i = 0; i < length; i++) assert.ok(Math.abs(output.data[i] - input[i]) <= 2e-7);
  }
}
const config = { size: 4096, upper: 6000, regions: [room] };
const attenuated = await renderSpectrum(original, rate, config);
assert.ok(measure(attenuated.data, 440) < .001);
assert.ok(Math.abs(measure(attenuated.data, 1000) - .27) < .001);
const isolated = await renderSpectrum(original, rate, { ...config, regions: [{ ...room, operation: "isolate" }] });
assert.ok(measure(isolated.data, 1000) < .001);
assert.ok(Math.abs(measure(isolated.data, 440) - .4) < .001);
const shifted = await renderSpectrum(original, rate, { ...config,
  regions: [{ ...room, operation: "shift", shift: 32 * rate / 4096 }] });
assert.ok(measure(shifted.data, 627.5) > .39);
assert.ok(measure(shifted.data, 440) < .001);
const frozen = await renderSpectrum(original, rate, { ...config, regions: [{ ...room, from: .2, operation: "freeze" }] });
assert.ok(measure(frozen.data, 440) > .39);

const silence = await renderSpectrum(new Float32Array(rate), rate, config);
assert.ok(silence.data.every(x => x === 0));
const long = new Float32Array(rate * 30);
let chunks = 0;
assert.equal(await renderSpectrum(long, rate, { ...config, size: 512 }, () => chunks < 2, async () => { chunks++; }), undefined);
assert.equal(chunks, 2);
await assert.rejects(renderSpectrum(new Float32Array(rate * 30 + 1), rate, config), /budget/);
await assert.rejects(renderSpectrum(original, rate, { ...config, regions: Array(9).fill(room) }), /budget/);
for (const kind of ["chord", "chirp", "voice"]) {
  const x = spectralFixture(kind);
  assert.deepEqual(x, spectralFixture(kind));
  assert.ok(x.every(sample => Number.isFinite(sample) && Math.abs(sample) <= 1));
}
