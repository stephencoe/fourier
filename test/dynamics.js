import assert from "node:assert/strict";
import {compressor,duck,reduction} from "../dist/dynamics.js";
import {readEffect} from "../dist/effects.js";
for(const p of [duck,compressor]) {
  assert.deepEqual(readEffect(p),p);
  assert.equal(reduction(0,p),0);
  assert.equal(reduction(.01,p),0);
  assert.equal(reduction(1,{...p,ratio:1}),0);
  assert.throws(()=>readEffect({...p,ratio:0}));
}
assert.ok(Math.abs(20*Math.log10(1-reduction(1,compressor))+21)<1e-6);
