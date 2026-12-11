import assert from "node:assert/strict";
import { existsSync } from "node:fs";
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

const { Choreography, poses, sceneSeconds } = await import("../src/treasure/choreography");
for (const hero of ["milo","toto"]) for (const pose of poses) {
  assert.ok(existsSync(new URL(`../src/treasure/art/${hero}-${pose}.webp`,import.meta.url)),`Missing ${hero} / ${pose} artwork`);
}
const motion = new Choreography();
const heavy = { ...new TreasureRoom().s.chars[1], grounded:true };
motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"idle");
heavy.vx=115;
const footfalls = new Set();
for(let i=0;i<28;i++){heavy.x+=2;motion.tick([heavy]);footfalls.add(motion.sample(heavy,i/60,"play",false,false).pose);}
assert.deepEqual([...footfalls].sort(),["contact","passing","recover","reverse"]);
heavy.pushing=true;
motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"land","heavy hero braces before extension");
for(let i=0;i<5;i++)motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"action");
heavy.pushing=false;heavy.grounded=false;heavy.vy=-180;motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"leap");
heavy.vy=0;motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"apex");
heavy.vy=180;motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"drop");
heavy.grounded=true;motion.tick([heavy]);
assert.ok(motion.sample(heavy,0,"play",false,false).sy<1,"ground impact compresses the pose");
const light = new TreasureRoom().s.chars[0];
assert.equal(motion.sample(light,0,"play",true,false).pose,"action");
const crawl=new Set();
light.grounded=true;light.vx=140;
for(let i=0;i<26;i++){light.x+=2.4;motion.tick([light]);crawl.add(motion.sample(light,0,"play",true,false).pose);}
assert.deepEqual([...crawl].sort(),["action","action-step"]);
assert.equal(motion.sample(light,sceneSeconds.intro,"intro",false,false).x,0,"intro settles at the true spawn");
assert.equal(motion.sample(light,1,"outro",false,true).y,0,"reduced-motion results stay planted");
console.log("Milo & Toto animation: gait, brace, launch, landing, crawl, intro and reduced motion verified.");
