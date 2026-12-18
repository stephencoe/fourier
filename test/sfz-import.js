import { test } from "node:test";
import assert from "node:assert/strict";
import { wav } from "../dist/grains.js";
import { importSfz, mapSfz, readSfzWav, sfzRegions } from "../dist/sfz-import.js";

const data = Float32Array.of(0, .25, -.25, .6, 0);
const bytes = wav(data, 24000);
const recording = { name: "test note", rate: 24000, data };

test("SFZ inherits pitch and amplitude maps, translates inclusive ends and orders cycles", () => {
  const regions = sfzRegions(`<control> default_path=Clips/
    <global> ampeg_release=.2
    <group> lokey=C3 hikey=C5 pitch_keycenter=C4 lovel=1 hivel=127
    seq_length=2 loop_mode=loop_continuous loop_start=1 loop_end=3 end=4
    <region> sample=take two.wav seq_position=2
    <region> sample=take one.wav seq_position=1`);
  const settings = mapSfz(regions, new Map([
    ["Clips/take two.wav", recording], ["Clips/take one.wav", recording],
  ]));
  assert.deepEqual(settings.zones.map(z => [z.low, z.root, z.high, z.recording, z.cycle]), [
    [48, 60, 72, 1, 1], [48, 60, 72, 0, 1],
  ]);
  assert.equal(settings.zones[0].end, 5);
  assert.deepEqual(settings.zones[0].loop, { start: 1, end: 4 });
  assert.equal(settings.envelope.release, .2);
});

test("SFZ import reads only selected local PCM and rejects approximated or missing mappings", async () => {
  const signal = new AbortController().signal;
  const samples = new File([bytes], "local.wav");
  const source = new File(["<region> key=A4 sample=local.wav"], "local.sfz");
  const { settings } = await importSfz([source, samples], signal);
  assert.equal(settings.zones[0].root, 69);
  assert.equal(settings.recordings[0].source.provenance, "file");
  assert.ok(Math.abs(settings.recordings[0].data[1] - .25 * .12) < 1 / 16384);
  assert.throws(() => readSfzWav(bytes, 4), /6 MiB/);
  assert.throws(() => sfzRegions("<region> sample=local.wav trigger=release"), /Unsupported/);
  await assert.rejects(importSfz([new File(["<region> sample=../local.wav"], "bad.sfz"), samples], signal), /relative/);
  await assert.rejects(importSfz([source], signal), /Missing SFZ sample/);
  await assert.rejects(importSfz([new File(["<region> sample=local.wav seq_length=2"], "bad.sfz"), samples], signal), /incomplete/);
});
