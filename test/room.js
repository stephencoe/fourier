import assert from "node:assert/strict";
import {room,roomImpulse} from "../dist/room.js";
import {readEffect} from "../dist/effects.js";
assert.deepEqual(readEffect(room),room);
assert.throws(()=>readEffect({...room,decay:100}));
for(const t of [.2,1,3]){
 const ir=roomImpulse(48000,t);
 const energy=x=>x.reduce((n,v)=>n+v*v,0);
 assert.equal(ir.length,t*48000);
 assert.ok(energy(ir)<1.1);
 assert.ok(energy(ir.slice((ir.length+1056)/2))<.002);
 assert.deepEqual(ir,roomImpulse(48000,t));
}
