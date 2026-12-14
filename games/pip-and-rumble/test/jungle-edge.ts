import assert from "node:assert/strict";
import { expeditions } from "../src/treasure/expedition";
import { inputs, TreasureRoom } from "../src/treasure/room";
import type {CharInput,Who} from "../src/sim/types";
function bench(id:number){
 const w=new TreasureRoom(1,expeditions[id-1]),o=w.opening!;
 const c=(who:Who)=>w.s.chars[who],x=(who:Who)=>c(who).x+c(who).w/2,foot=(who:Who)=>c(who).y+c(who).h;
 const frames=(who:Who,n:number,k:Partial<CharInput>={})=>{for(let i=0;i<n;i++){const p=inputs();Object.assign(p[who],k);w.step(p);}};
 const wait=(n=15)=>frames(0,n);
 const loc=()=>JSON.stringify({id,t:[x(0),foot(0)],m:[x(1),foot(1)],box:w.s.boxes.map(b=>[b.x,b.y]),status:w.s.status});
 function go(who:Who,target:number,max=350){
   const dir=x(who)<target?"R":"L";
   for(let i=0;i<max&&w.s.status==="play"&&(dir==="R"?x(who)<target:x(who)>target);i++)frames(who,1,{[dir]:true});
   wait();
   assert.ok(Math.abs(x(who)-target)<12||w.s.status==="won",loc()+" go "+who+" "+target);
 }
 wait();return {w,o,x,foot,frames,wait,go,loc};
}
const run=(id:number)=>!process.env.ROOM||Number(process.env.ROOM)===id;
if(run(3)){
 const {w,o,go,wait,frames,foot,loc}=bench(3);
 go(1,143);frames(1,1,{A:true});assert.ok(o.braced);
 go(0,183);frames(1,1,{A:true});wait(9);assert.ok(o.carried,loc());
 frames(1,13,{R:true});wait(5); // Carry the payload away from the shooter.
 frames(1,1,{A:true});wait(75);assert.ok(o.totemVine,loc());
 assert.equal(foot(0),192,loc());
 go(0,394);frames(0,1,{A:true});wait(120);assert.ok(o.totemSafe,loc());
 go(1,556);frames(1,1,{A:true});wait(50);assert.ok(o.totemChest,loc());
 go(1,652);go(0,624);assert.equal(w.s.status,"won",loc());
}
if(run(4)){
 const {w,o,go,wait,frames,foot,loc}=bench(4);
 frames(0,34,{J:true,R:true});wait(130);assert.equal(foot(0),256,"without Milo the right platform stays low");
 go(1,198);wait(145);assert.equal(foot(0),128,loc());assert.equal(foot(1),256,loc());
 go(0,591);frames(0,1,{A:true});wait();assert.ok(o.overgrownLadder,loc());
 frames(1,32,{J:true,L:true});wait(100);assert.equal(w.s.lifts[1].y,224,loc());
 go(1,249);frames(1,37,{J:true,R:true});wait();assert.equal(foot(1),224,loc());
 go(1,407);frames(1,38,{J:true,R:true});wait();assert.equal(foot(1),224,loc());
 go(1,526);frames(1,1,{A:true});wait(24);assert.ok(w.s.breaks[0].broken,loc());
 go(0,650);go(1,622);frames(1,68,{J:true});wait();assert.equal(w.s.status,"won",loc());
}
if(run(5)){
 const {w,o,go,wait,frames,loc}=bench(5);
 go(0,112);frames(0,1,{A:true});wait(95);
 assert.equal(w.s.doors[0].open,128);assert.equal(w.s.doors[1].open,0);
 wait(330);assert.equal(w.s.doors[0].open,0,"timed gate recloses");
 frames(0,1,{A:true});wait(25);go(1,385);
 assert.equal(w.s.doors[1].open,0);
 go(0,336);frames(0,1,{A:true});wait(25);go(1,612);go(0,650);
 assert.equal(w.s.status,"won",loc());
}
if(run(6)){
 const {w,o,go,wait,frames,loc,foot}=bench(6);
 go(1,85);go(0,111);frames(0,1,{A:true});assert.ok(o.archTotoStep,loc());
 frames(0,7,{J:true});wait(38);assert.equal(foot(0),192,loc());
 go(1,52);frames(1,22,{J:true});wait();assert.equal(foot(1),224,loc());
 frames(1,22,{J:true});wait();assert.equal(foot(1),192,loc());
 go(0,90);go(1,56);frames(1,1,{A:true});assert.ok(o.archHead,loc());
 frames(1,13,{J:true,L:true});wait();assert.equal(foot(1),128,loc());
 go(1,80);frames(1,135,{R:true});wait();assert.ok(o.archStone,loc());
 go(1,398);go(0,241);frames(0,34,{J:true,R:true});wait();frames(0,40,{J:true,R:true});wait();go(0,439);wait(22);
 frames(1,1,{A:true});wait(9);assert.ok(o.carried,loc());
 frames(1,7,{R:true});wait(7);
 frames(1,1,{A:true});wait(19);frames(0,1,{A:true});wait(90);
 assert.ok(o.archBridge&&o.archGong,loc());
 go(0,658);go(1,629);assert.equal(w.s.status,"won",loc());
}
console.log("Jungle Edge cooperative replays passed",process.env.ROOM||"3–6");
