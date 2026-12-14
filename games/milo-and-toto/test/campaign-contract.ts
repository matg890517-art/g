import assert from "node:assert/strict";
import { expeditions } from "../src/treasure/expedition";
import { TreasureRoom,inputs } from "../src/treasure/room";
import type {Who} from "../src/sim/types";
const make=(id:number)=>new TreasureRoom(1,expeditions[id-1]);
const idle=(w:TreasureRoom,n=24)=>{for(let i=0;i<n;i++)w.step(inputs());};
const seat=(w:TreasureRoom,who:Who,x:number,y:number)=>{
 const c=w.s.chars[who];Object.assign(c,{x:32*(x+.5)-c.w/2,y:32*y-c.h,vx:0,vy:0,rx:0,ry:0,grounded:true});
};
const action=(w:TreasureRoom,i:Who)=>{const p=inputs();p[i].A=true;w.step(p);};
{
 const w=make(9),r=w.opening!.special!;
 seat(w,1,18,9);seat(w,0,16,6);idle(w);action(w,1);
 assert.equal(r.has("latch"),false,"a partner on the plate is not enough without the boulder");
 const rock=w.s.boxes[0];Object.assign(rock,{x:14*32,y:224,grounded:true,vx:0,vy:0});idle(w);
 assert.ok(r.has("stone"));seat(w,0,12,6);idle(w);action(w,1);
 assert.equal(r.has("latch"),false,"a stone alone is not enough without the partner");
 seat(w,0,16,6);idle(w);action(w,1);assert.ok(r.has("latch"),"joint gate is earned only when both pressures overlap");
}
{
 const w=make(14);seat(w,0,8,9);idle(w,25);
 assert.equal(w.s.status,"caught","Toto cannot run across the water alone");
}
{
 const w=make(16),r=w.opening!.special!;seat(w,0,6,6);idle(w);action(w,0);idle(w,75);
 assert.ok(r.has("west"));assert.equal(w.s.doors[1].open,0,"the first lever does not also open the far shutter");
 idle(w,330);assert.equal(w.s.doors[0].open,0,"timed doors close and can be retried");
}
{
 const w=make(21),r=w.opening!.special!;seat(w,1,10,9);idle(w);action(w,1);seat(w,0,9,3);idle(w,21);
 assert.equal(r.tile(9,3),0,"the fragile span really drops away");
 seat(w,0,3,9);idle(w,180);assert.equal(r.tile(9,3),2,"a wrong jump is recoverable without restarting");
}
{
 const w=make(22);w.s.breaks.forEach(b=>{b.broken=true;});w.s.stars[0]=w.s.stars[1]=true;idle(w);
 assert.equal(w.opening!.ready,false,"two gems cannot finish the vault");
 w.s.stars[2]=true;idle(w);assert.equal(w.opening!.ready,true);
}
{
 const w=make(24);seat(w,0,20,3);seat(w,1,18,3);idle(w);
 assert.equal(w.s.status,"play","standing together cannot skip the final relay");
}
console.log("Co-op guardrails: dual pressure, water, timers, collapse recovery, three-gem lock and final relay.");
