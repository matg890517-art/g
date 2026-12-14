import assert from "node:assert/strict";
import { expeditions } from "../src/treasure/expedition";
import { TreasureRoom,inputs } from "../src/treasure/room";
import type {CharInput,Who} from "../src/sim/types";
const make=(id:1|2|3|4|5|6)=>{
  const map=expeditions[id-1];
  if(id!==1)return new TreasureRoom(1,map);
  const fixture={...map.level,spawns:{big:[2,7] as [number,number], small:[4,7] as [number,number]},
    tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>y>=8||x>=14&&y>=5?"#":".").join("")),
    breaks:[{x:6,y:6,h:2}],doors:undefined};
  return new TreasureRoom(1,{...map,level:fixture});
};
function bench(id:1|2|3|4|5|6){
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
  const {w,o,hold,idle,go}=bench(2);
  idle(10);hold(1,100,{R:true});idle(15);assert.equal(w.s.doors[0].open,0);
  go(0,262);hold(0,1,{A:true});
  assert.ok(o.coconut);assert.equal(o.sunlight,false);
  idle(82+wait);assert.ok(o.sunShot&&!o.sunlight);go(0,399);idle(35+wait);assert.ok(o.sunlight&&w.s.doors[0].open===w.s.doors[0].h);
  go(0,301);hold(1,100,{R:true});idle(36+wait);assert.ok(o.bridge,JSON.stringify([w.s.boxes[0],o.sunlight]));
  go(1,638);
  go(0,303);hold(0,40,{R:true,J:true});idle(20);
  go(0,599);
  assert.equal(w.s.status,"won");
}

{
  const {w,o,feet,center,hold,idle,go}=bench(1);
  idle(15);go(1,110);
  hold(1,1,{H:true});assert.equal(feet(1),w.s.chars[0].y,"Milo can use Toto as a stationary step");
  const start=center(1);hold(0,24,{L:true});idle(15);
  assert.equal(center(1),start,"static step never carries the rider sideways");
  assert.equal(feet(1),256);
  assert.equal(o.carried,false);
}
{
  const b=bench(1);b.idle(15);b.go(1,106);
  b.hold(1,1,{C:true});
  assert.ok(b.o.carried);
  assert.equal(b.o.carryMotion?.phase,"pickup");
  b.idle(9);
  assert.equal(b.o.carryMotion?.phase,"hold");
  const t0=b.center(0),m0=b.center(1);
  b.hold(1,8,{R:true});
  assert.ok(b.center(0)>t0&&b.center(1)>m0,"Milo moves with Toto to the right");
  const t1=b.center(0),m1=b.center(1);
  b.hold(1,14,{L:true});
  assert.ok(b.o.carried&&b.center(0)<t1&&b.center(1)<m1,"Milo moves with Toto to the left");
  assert.equal(b.o.carryMotion?.face,-1);
  // Turn back before the throw, then keep walking through wind-up and release.
  b.hold(1,10,{R:true});
  const windStart=b.center(1);
  const firstFeet=b.feet(0);
  b.hold(1,1,{R:true,C:true});
  assert.equal(b.o.carryMotion?.phase,"windup");
  assert.ok(b.o.carried&&!b.o.thrown);
  b.hold(1,10,{R:true});
  assert.equal(b.o.carryMotion?.frame,11);
  assert.ok(b.o.carried&&!b.o.thrown&&b.center(1)>windStart);
  const handX=b.center(0);
  assert.ok(b.feet(0)<firstFeet,"Toto winds up with the throwing hand");
  b.hold(1,1,{R:true});
  assert.equal(b.o.carryMotion?.phase,"release");
  assert.ok(!b.o.carried&&b.o.thrown>0);
  assert.ok(Math.abs(b.center(0)-handX)<10&&b.center(0)>b.center(1),"release comes directly from Milo’s hand");
  const release=b.feet(0);
  b.idle(3);
  assert.ok(b.feet(0)<release);
}
{
  const b=bench(1);b.idle(15);b.go(1,106);
  const t0=b.center(0);
  b.hold(0,1,{C:true});b.idle(9);assert.ok(b.o.totoHolding&&!b.o.carried);
  assert.equal(b.o.carryMotion?.holder,0);
  assert.equal(b.o.carryMotion?.phase,"hold");
  const feet=b.feet(1);
  b.hold(0,20,{L:true,J:true,A:true});b.hold(0,20,{R:true,J:true});
  assert.equal(b.center(0),t0,"Toto cannot walk or jump while holding Milo");
  assert.equal(b.feet(1),feet);assert.equal(b.o.thrown,0);
  b.hold(0,1,{C:true});assert.equal(b.o.carryMotion?.phase,"setdown");
  b.idle(12);
  assert.ok(!b.o.totoHolding&&!b.o.carried&&!b.o.thrown);
  assert.equal(b.feet(1),256,"Milo is back on safe ground, not thrown");
  b.hold(0,10,{R:true});assert.ok(b.center(0)>t0,"Toto can walk again after set-down");
}
{
  const b=bench(1);b.idle(15);b.go(1,106);b.hold(1,1,{C:true});
  b.hold(1,110,{R:true});b.idle(12);
  assert.ok(!b.o.carried&&!b.o.thrown,"a blocked carrying path puts Toto down without throwing");
  const [t,m]=b.w.s.chars;
  assert.ok(t.grounded&&m.grounded);
  assert.ok(!b.w.solidIn(t.x,t.y,t.w,t.h));
}
assert.ok(expeditions.slice(6).every(room=>room.route!==undefined));
console.log("Opening room replays, both stationary head-steps, active holds, and moving throw passed.");
