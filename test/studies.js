import test from "node:test";
import assert from "node:assert/strict";
import { production, studies } from "../dist/studies.js";
import { packRack, readRack } from "../dist/rack-session.js";
for (const [id,item] of Object.entries(studies)) test(id+" candidate stages",()=>{
  for (let step=0;step<5;step++) for(const alt of [false,true]) {
    const rack=production(id,step,alt,item.bpm);
    const copy=readRack(JSON.stringify(packRack(rack)));
    assert.deepEqual(copy.tracks[item.lead].native,rack.tracks[item.lead].native);
  }
});
