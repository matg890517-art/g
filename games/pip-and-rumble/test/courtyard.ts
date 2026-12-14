import assert from "node:assert/strict";
import { expeditions } from "../src/treasure/expedition";
import { TreasureRoom,inputs } from "../src/treasure/room";
import type {CharInput,Who} from "../src/sim/types";
const w=new TreasureRoom(1,expeditions[0]),o=w.opening!;
const [t,m]=w.s.chars, center=(who:Who)=>w.s.chars[who].x+w.s.chars[who].w/2;
const tick=(who:Who=0,k:Partial<CharInput>={},n=1)=>{for(let i=0;i<n;i++){const p=inputs();Object.assign(p[who],k);w.step(p);}};
const idle=(n=15)=>tick(0,{},n);
function go(who:Who,x:number,max=210){
  const dir=center(who)<x?"R":"L";
  for(let i=0;i<max&&w.s.status==="play"&&(dir==="R"?center(who)<x:center(who)>x);i++)tick(who,{[dir]:true});
  idle();assert.ok(Math.abs(center(who)-x)<12||w.s.status==="won",JSON.stringify({who,x,actual:center(who)}));
}
idle();
go(1,171);go(0,149);
tick(1,{J:true,R:true},58);idle();assert.equal(m.y+m.h,256,"Milo cannot jump the bank alone");
go(1,168);tick(1,{A:true});assert.equal(m.y+m.h,t.y);
tick(1,{J:true,R:true},25);idle();assert.equal(m.y+m.h,192);
go(1,222);assert.equal(o.courtyardPhase,2);
tick(0,{J:true,R:true},29);idle();assert.equal(t.y+t.h,192);
tick(0,{J:true,R:true},33);idle();go(0,426);go(1,398);
tick(1,{A:true});idle(9);assert.ok(o.carried);
tick(1,{R:true},7);idle(7);
tick(1,{A:true});idle(65);
assert.ok(center(0)>=512&&t.y+t.h===192);
assert.equal(o.courtyardBridge,false,"landing alone does not operate the lever");
go(0,560);tick(0,{A:true});idle();assert.equal(o.courtyardBridge,true);
go(1,540);tick(1,{A:true});idle(24);
assert.ok(w.s.breaks[0].broken,"the crate is after the bridge");
go(0,654);assert.equal(w.s.status,"play");
go(1,632);assert.equal(w.s.status,"won");
console.log("Jungle Courtyard: head-step, throw, lever, smash, and shared chest.");
{
  const room=new TreasureRoom(1,expeditions[0]), [toto,milo]=room.s.chars;
  // The other head-step direction is available on the same courtyard, not just the flat movement fixture.
  toto.x=124-10;milo.x=158-20;
  for(let i=0;i<3;i++)room.step(inputs());
  const head=inputs();head[0].A=true;room.step(head);
  assert.equal(toto.y+toto.h,milo.y);
  for(let i=0;i<36;i++){const p=inputs();p[0].J=p[0].R=true;room.step(p);}
  for(let i=0;i<20;i++)room.step(inputs());
  assert.equal(toto.y+toto.h,192);
  assert.equal(room.opening!.courtyardPhase,2);
}
