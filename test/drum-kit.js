import assert from "node:assert/strict";
import test from "node:test";
import { createDrums, defaultDrumKit, drumAmplitude, drumFrequency, drumPatterns, renderDrum } from "../dist/drum-kit.js";
import { packPatch, readPatch } from "../dist/patch-library.js";
import { parseRackPattern } from "../dist/rack-instruments.js";
import { newRack, packRack, readRack, trackFromPatch } from "../dist/rack-session.js";

test("original drum patches produce reproducible, finite and bounded signals", () => {
  for (const [i, voice] of defaultDrumKit.voices.entries()) {
    const pcm = renderDrum(voice, i + 1);
    assert.deepEqual(pcm, renderDrum(voice, i + 1));
    assert.ok(pcm.every(sample => Number.isFinite(sample) && Math.abs(sample) <= .32));
    assert.ok(pcm.some(sample => Math.abs(sample) > .01));
    assert.equal(Math.abs(pcm.at(-1)), 0);
    assert.equal(drumAmplitude(voice, voice.decay), 0);
    assert.equal(drumFrequency(voice, 0), voice.tuning + voice.sweep);
    assert.ok(Math.abs(drumFrequency(voice, 1) - voice.tuning) < .001);
  }
  assert.notDeepEqual(renderDrum(defaultDrumKit.voices[1], 1), renderDrum(defaultDrumKit.voices[1], 2));
});

test("overlapping drum hits follow mask and swing, recache edited voices, and stop pending sources", () => {
  const sources = [];
  const shapers = [];
  const node = () => ({ connect(destination) { return destination; }, disconnect() {} });
  const audio = {
    createWaveShaper() { const shaper = node(); shapers.push(shaper); return shaper; },
    createGain: () => ({ ...node(), gain: { value: 0 } }),
    createBuffer: (_, length) => { const data = new Float32Array(length); return { getChannelData: () => data }; },
    createBufferSource() {
      const source = { ...node(), start(time) { this.onset = time; }, stop(time) { this.end = time; } };
      sources.push(source);
      return source;
    },
  };
  const kit = structuredClone(defaultDrumKit);
  kit.swing = .25;
  const drums = createDrums(audio, node());
  drums.trigger(kit, 5, 0, 1, .125);
  drums.trigger(kit, 1, 1, 1.125, .125);
  assert.deepEqual(sources.map(source => source.onset), [1, 1, 1.15625]);
  assert.equal(sources[2].buffer, sources[0].buffer);
  kit.voices[0] = { ...kit.voices[0], tuning: 82 };
  drums.trigger(kit, 1, 15, 2.875, .125);
  drums.trigger(kit, 1, 0, 3, .125);
  assert.deepEqual(sources.slice(-2).map(source => source.onset), [2.90625, 3]);
  assert.notEqual(sources[3].buffer, sources[0].buffer);
  assert.ok(shapers[0].curve.every(sample => Math.abs(sample) <= .32));
  drums.dispose(1.2);
  assert.ok(sources.every(source => source.end === 1.2));
});

test("drum kits and multi-hit arrangements round trip with independent Rack patches", () => {
  const patch = { version: 2, id: "kit", name: "Kit", instrument: "drums", settings: defaultDrumKit };
  assert.deepEqual(readPatch(packPatch(patch)), patch);
  assert.throws(() => readPatch({ ...patch, settings: { ...patch.settings, swing: .9 } }));
  const tracks = [trackFromPatch(patch, 1), trackFromPatch(patch, 2)];
  tracks[1].native.settings.voices[0].tuning = 82;
  tracks[1].pattern = drumPatterns[1].text;
  const restored = readRack(JSON.stringify(packRack({ ...newRack(), tracks })));
  assert.equal(restored.tracks[0].native.settings.voices[0].tuning, 49);
  assert.equal(restored.tracks[1].native.settings.voices[0].tuning, 82);
  for (const example of drumPatterns) assert.equal(parseRackPattern("drums", example.text).length, 16);
  assert.equal(parseRackPattern("drums", drumPatterns[0].text)[0].note, 5);
  assert.throws(() => parseRackPattern("drums", "56 23"));
});
