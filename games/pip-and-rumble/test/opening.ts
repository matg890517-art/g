import assert from "node:assert/strict";
import { expeditions } from "../src/treasure/expedition";
import { TreasureRoom,inputs } from "../src/treasure/room";
import type {CharInput,Who} from "../src/sim/types";
const make=(id:1|2|3)=>new TreasureRoom(1,expeditions[id-1]);
function bench(id:1|2|3){
  const w=make(id),o=w.opening!;
  const center=(who:Who)=>{const c=w.s.chars[who];return c.x+c.w/2;};
  const feet=(who:Who)=>{const c=w.s.chars[who];return c.y+c.h;};
  const hold=(who:Who,n:number,keys:Partial<CharInput>)=>{for(let f=0;f<n;f++){
    const p=inputs();Object.assign(p[who],keys);w.step(p);
  }};
  const idle=(n=20)=>hold(0,n,{});
  const go=(who:Who,target:number,max=360)=>{const dir=center(who)>target?"L":"R";
    for(let j=0;j<max&&(dir==="L"?center(who)>target:center(who)<target);j++)hold(who,1,{[dir]:true});
    idle(13);
    assert.ok(Math.abs(center(who)-target)<=10||w.s.status==="won",
      JSON.stringify({id,who,center:center(who),target,feet:feet(who),status:w.s.status}));
  };
  return {w,o,center,feet,hold,idle,go};
}
for(const wait of [0,140]){
  const {w,o,center,feet,hold,idle,go}=bench(1);
  idle(10);hold(1,100,{R:true});idle(15);
  assert.equal(w.s.breaks[0].broken,false);assert.ok(center(1)<center(0));
  hold(1,1,{K:true});idle(20+wait);assert.ok(w.s.breaks[0].broken);
  go(0,420);go(1,395);
  hold(0,1,{A:true});assert.equal(feet(0),w.s.chars[1].y,"Toto steps on Milo");
  idle(wait);
  hold(0,34,{J:true,R:true});idle(28);
  assert.equal(feet(0),160,"a normal hop from Milo reaches the high platform");
  go(0,528);hold(0,1,{A:true});idle(wait+8);assert.ok(o.vine);
  go(0,640);
  go(1,229);
  for(const stop of [296,360,424,481]){hold(1,33,{R:true,J:true});idle(14);assert.ok(center(1)>=stop-25);}
  go(1,598);
  assert.equal(w.s.status,"won");
}
for(const wait of [0,140]){
  const {w,o,hold,idle,go}=bench(2);
  idle(10);hold(1,100,{R:true});idle(15);assert.equal(w.s.doors[0].open,0);
  go(0,262);hold(0,1,{A:true});
  assert.ok(o.coconut);assert.equal(o.sunlight,false);
  idle(65+wait);assert.ok(o.sunlight&&w.s.doors[0].open===w.s.doors[0].h);
  hold(1,90,{R:true});idle(28+wait);assert.ok(o.bridge);
  go(1,638);
  go(0,303);hold(0,40,{R:true,J:true});idle(20);
  go(0,599);
  assert.equal(w.s.status,"won");
}
for(const wait of [0,140]){
  const {w,o,feet,hold,idle,go}=bench(3);
  idle(20);hold(0,1,{A:true});idle(35);
  assert.ok(!o.quiet&&!o.rising&&!o.ladder);
  go(1,112);hold(1,1,{A:true});idle(wait+65);assert.ok(o.braced);
  go(0,370);hold(0,1,{A:true});idle(wait+12);assert.ok(o.quiet&&!o.braced);
  go(1,240);go(0,428);idle(190+wait);
  assert.ok(o.rising);assert.equal(feet(0),96);
  go(0,335);hold(0,1,{A:true});idle(wait+10);assert.ok(o.ladder);
  go(0,137);hold(1,90,{J:true});assert.equal(feet(1),96);
  go(1,179);assert.equal(w.s.status,"won");
}
{
  const {w,o,feet,center,hold,idle,go}=bench(1);
  idle(15);go(1,110);
  hold(1,1,{H:true});assert.equal(feet(1),w.s.chars[0].y,"Milo can use Toto as a stationary step");
  const start=center(1);hold(0,24,{L:true});idle(15);
  assert.equal(center(1),start,"static step never carries the rider sideways");
  assert.equal(feet(1),256);
  // New round to exercise walking with Toto and throwing, separately from the two-way step.
  const b=bench(1);b.idle(15);b.go(1,106);
  b.hold(1,1,{C:true});assert.ok(b.o.carried);
  const t0=b.center(0);b.hold(1,7,{R:true});assert.ok(b.center(0)>t0);
  b.hold(1,1,{C:true});assert.ok(!b.o.carried&&b.o.thrown>0);
  const release=b.feet(0);b.hold(1,8,{R:true});assert.ok(b.feet(0)<release);
  assert.equal(o.carried,false);
}
console.log("Three authored rooms replayed twice with real controls, including pauses; both head-steps and Milo’s pickup, walk and throw checked.");
