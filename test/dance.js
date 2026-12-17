import assert from "node:assert/strict";
import { nightRack, spark } from "../dist/dance.js";
import { packRack, readRack } from "../dist/rack-session.js";
for (let stage = 0; stage <= 4; stage++) {
  const original = nightRack(stage,96);
  const lead = readRack(JSON.stringify(packRack(original))).tracks[4];
  assert.deepEqual(lead.native,original.tracks[4].native);
  assert.deepEqual(lead.pattern.split(" ").map(n => n==="." ? null : +n),spark);
  assert.equal(lead.insert,stage===4 ? "Delay" : "Off");
}
