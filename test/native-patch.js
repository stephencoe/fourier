import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";
import { acidPatch } from "../dist/acid.js";
import { packPatch, readPatch } from "../dist/patch-library.js";
import { newRack, packRack, readRack, trackFromPatch } from "../dist/rack-session.js";
import { presetPatch } from "../dist/synth-presets.js";

for (const [instrument, settings] of [["synth", presetPatch(4)], ["acid", acidPatch]]) {
  test(`${instrument} retains its native parameters in the library and in independent Rack tracks`, () => {
    const patch = { version: 2, instrument, id: "test", name: "Native patch", settings };
    const recalled = readPatch(JSON.parse(JSON.stringify(packPatch(patch))));
    deepEqual(recalled, patch);
    const first = trackFromPatch(recalled, 1);
    const second = trackFromPatch(recalled, 2);
    first.parameters.cutoff = 1000;
    equal(second.parameters.cutoff, settings.cutoff ?? settings.filter.cutoff);
    const config = { ...newRack(), tracks: [first, second] };
    deepEqual(readRack(JSON.stringify(packRack(config))), config);
    throws(() => readPatch({ ...patch, settings: {} }), /Invalid|out of range/);
  });
}
