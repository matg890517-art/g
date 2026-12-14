import assert from "node:assert/strict";
import { expeditions } from "../src/treasure/expedition";
import { inputs, TreasureRoom } from "../src/treasure/room";
import type { Who } from "../src/sim/types";
const game=(id:number)=>new TreasureRoom(1,expeditions[id-1]);
const sit=(w:TreasureRoom,who:Who,x:number,y:number,face:1|-1=1)=>{
  const c=w.s.chars[who];Object.assign(c,{x:32*(x+.5)-c.w/2,y:32*y-c.h,vx:0,vy:0,rx:0,ry:0,face,grounded:true});
};
const idle=(w:TreasureRoom,n:number)=>{for(let i=0;i<n;i++)w.step(inputs());};
const special=(w:TreasureRoom,who:Who)=>{const p=inputs();p[who].A=true;w.step(p);};
{
  const w=game(7),r=w.opening!.route!;
  const lit=()=>r.isLit("root");
  sit(w,0,13,9);idle(w,45);assert.equal(lit(),true,"first touch, no retrigger while standing");
  sit(w,0,14,9);idle(w,4);sit(w,0,13,9);idle(w,3);assert.equal(lit(),false,"second touch");
  sit(w,0,19,9,1);special(w,0);idle(w,70);assert.equal(lit(),false,"coconut miss");
  sit(w,0,16,9);special(w,0);assert.equal(lit(),false,"do not toggle when the key is pressed");
  idle(w,70);assert.equal(lit(),true,"first coconut toggles on");
  special(w,0);idle(w,70);assert.equal(lit(),false,"second coconut toggles off");
  sit(w,0,13,9);idle(w,4);assert.equal(lit(),true,"touch can turn it back on after a shot");
}
{
  const w=game(8),r=w.opening!.route!;
  sit(w,1,5,9);idle(w,3);assert.equal(r.isLit("reed"),true);
  sit(w,1,6,9);idle(w,3);assert.equal(r.isLit("reed"),false,"hold plate is not a toggle");
}
{
  const w=game(2),o=w.opening!;
  sit(w,0,8,6);special(w,0);idle(w,82);
  assert.equal(o.sunShot,true);assert.equal(w.s.doors[0].open,0);
  sit(w,0,12,6);idle(w,40);assert.equal(o.sunlight,true);assert.equal(w.s.doors[0].open,w.s.doors[0].h);
  sit(w,0,11,6);idle(w,5);sit(w,0,12,6);idle(w,82);
  assert.equal(o.sunlight,false);assert.equal(w.s.doors[0].open,0);
}
console.log("Switches: touch on/off, no repeat, coconut impact and miss, reversible gate, and momentary plate");
