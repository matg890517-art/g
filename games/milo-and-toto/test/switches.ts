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
  const w=game(2),o=w.opening!;
  sit(w,0,8,6);special(w,0);idle(w,82);
  assert.equal(o.sunShot,true);assert.equal(w.s.doors[0].open,0);
  sit(w,0,12,6);idle(w,40);assert.equal(o.sunlight,true);assert.equal(w.s.doors[0].open,w.s.doors[0].h);
  sit(w,0,11,6);idle(w,5);sit(w,0,12,6);idle(w,82);
  assert.equal(o.sunlight,false);assert.equal(w.s.doors[0].open,0);
}
console.log("Sunlit Ruins: coconut enables the floor lever, which opens and closes the gate");
