import assert from "node:assert/strict";
import { canopy } from "../dist/canopy.js";
import { audibleTracks,packRack,readRack } from "../dist/rack-session.js";
for(let i=1;i<=6;i++){
  const rack=readRack(JSON.stringify(packRack(canopy(168,i))));
  assert.equal(rack.tracks.length,i);
  rack.tracks.at(-1).solo=true;
  assert.equal(audibleTracks(rack.tracks).length,1);
  for(const track of rack.tracks) if(track.patch)
    assert.ok(Math.abs(track.patch.sound.duration-240/168)<1/48000);
}
