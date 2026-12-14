import assert from "node:assert/strict";
import { expeditions } from "../src/treasure/expedition";
import { inputs, TreasureRoom } from "../src/treasure/room";
import type {CharInput,Who} from "../src/sim/types";
function bench(id:number){
 const w=new TreasureRoom(1,expeditions[id-1]),o=w.opening!;
 const c=(who:Who)=>w.s.chars[who],x=(who:Who)=>c(who).x+c(who).w/2,foot=(who:Who)=>c(who).y+c(who).h;
 const frames=(who:Who,n:number,k:Partial<CharInput>={})=>{for(let i=0;i<n;i++){const p=inputs();Object.assign(p[who],k);w.step(p);}};
 const wait=(n=15)=>frames(0,n);
 function go(who:Who,target:number,max=350){
   const dir=x(who)<target?"R":"L";
   for(let i=0;i<max&&w.s.status==="play"&&(dir==="R"?x(who)<target:x(who)>target);i++)frames(who,1,{[dir]:true});
   wait();
   assert.ok(Math.abs(x(who)-target)<11||w.s.status==="won",JSON.stringify({id,who,target,x:x(who),foot:foot(who),status:w.s.status}));
 }
 wait();return {w,o,x,foot,frames,wait,go};
}
{
 const {w,o,go,wait,frames,foot}=bench(4);
 wait(145);assert.equal(foot(0),256,"lift requires Milo");
 go(1,144);wait(135);assert.ok(o.overgrownLift);assert.equal(foot(0),128);
 go(0,337);frames(0,1,{A:true});assert.ok(o.overgrownSwing);
 wait(75);assert.equal(foot(0),128);assert.ok(o.overgrownLadder);
 go(0,648);go(1,591);frames(1,75,{J:true});wait();
 assert.equal(foot(1),128);assert.equal(w.s.status,"won");
}
{
 const {w,o,go,wait,frames}=bench(5);
 go(0,144);
 frames(0,1,{A:true});wait(92);assert.ok(o.gatehouseTicks>40);assert.equal(w.s.doors[0].open,128);
 wait(225);assert.equal(o.gatehouseTicks,0);assert.equal(w.s.doors[0].open,0,"the gate recloses");
 frames(0,1,{A:true});wait(26);go(1,529);assert.equal(o.gatehouseLatched,true);
 go(1,612);go(0,650);assert.equal(w.s.status,"won");
}
{
 const {w,o,go,wait,frames,foot,x}=bench(3);
 go(1,111);frames(1,1,{A:true});assert.ok(o.braced);
 go(0,336);assert.ok(o.totemSafe);
 go(1,390);go(0,416);
 frames(1,1,{A:true});wait(9);assert.ok(o.carried);
 frames(1,1,{A:true});wait(64);
 assert.ok(o.totemVine,JSON.stringify([x(0),foot(0),x(1),foot(1)]));
 go(0,495);frames(0,1,{A:true});wait(120);
 assert.ok(o.totemLadder);
 go(0,648);go(1,462);frames(1,64,{J:true});wait(15);assert.equal(foot(1),192);
 go(1,587);assert.equal(w.s.status,"won");
}
{
 const {w,o,go,wait,frames,foot}=bench(6);
 for(let i=0;i<110&&!o.archStone;i++)frames(1,1,{R:true});
 wait();assert.ok(o.archStone);
 go(1,121);go(0,99);frames(1,1,{A:true});assert.ok(o.archHead);
 frames(1,31,{J:true,R:true});wait();
 assert.equal(foot(1),192);
 frames(1,43,{J:true,R:true});wait();assert.equal(foot(1),192);
 frames(0,31,{J:true,R:true});wait();assert.equal(foot(0),192);
 frames(0,37,{J:true,R:true});wait();go(0,312);assert.equal(foot(0),192);
 go(1,398);go(0,426);
 frames(1,1,{A:true});wait(9);assert.ok(o.carried);
 frames(1,7,{R:true});wait(7);
 frames(1,1,{A:true});wait(65);assert.ok(o.archBridge);
 go(0,658);go(1,629);assert.equal(w.s.status,"won");
}
console.log("Jungle Edge: shield, snake, lift, vine, timed return, boulder and final throw");
