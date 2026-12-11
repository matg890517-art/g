import assert from "node:assert/strict";
import { TreasureRoom, inputs } from "../src/treasure/room";
import type { CharInput, Who } from "../src/sim/types";

const active = (world: TreasureRoom, count: number, who: Who = 0, keys: Partial<CharInput> = {}) => {
  for (let frame = 0; frame < count; frame++) {
    const pair = inputs();
    Object.assign(pair[who], keys);
    world.step(pair);
  }
};
const until = (world: TreasureRoom, done: () => boolean, who: Who, keys: Partial<CharInput>, max = 180) => {
  for (let frame = 0; frame < max && !done(); frame++) active(world, 1, who, keys);
  assert.ok(done(), JSON.stringify({ who, keys, chars:world.s.chars.map(c=>[c.x,c.y,c.grounded]), crate: world.s.boxes[0].x, switched:world.switched }));
};

const room = new TreasureRoom();
const [toto,milo] = room.s.chars;
const crate = room.s.boxes[0];
active(room, 5);
const start = crate.x;
active(room, 37, 0, {R:true});
assert.equal(crate.x,start,"Toto must not move the heavy crate");
assert.equal(room.linkActive("exit-gate"),false);
until(room,()=>room.seated,1,{R:true});
assert.ok(crate.x > start,"Milo seats the heavy crate");
assert.equal(room.linkActive("exit-gate"),false,"crate alone must not open the gate");
until(room,()=>toto.x >= 322 && toto.grounded && toto.y+toto.h===192,0,{R:true,J:true},80);
active(room,8);
until(room,()=>room.switched,0,{R:true,J:true});
assert.equal(room.linkActive("exit-gate"),true);
until(room,()=>room.starCount()===1,0,{R:true});
until(room,()=>milo.inExit,1,{L:true});
assert.equal(room.s.status,"play","one character isn't enough");
until(room,()=>room.s.status==="won",0,{L:true},300);
assert.ok(toto.inExit && milo.inExit);
const fake = new TreasureRoom();
fake.s.switched[0]=true;
assert.equal(fake.linkActive("exit-gate"),false,"switch alone must not open the gate");
assert.equal(new TreasureRoom().s.status,"play","restart makes a new playable room");
console.log("Milo & Toto: only Milo moves the crate; Toto reaches the switch; both must exit; reset works.");
