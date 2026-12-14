import { strict as assert } from "node:assert";
import { World } from "../src/sim/world";
import { TILE } from "../src/sim/types";
import { OpeningCoconut, type CoconutPose } from "../src/treasure/opening-coconut";
import { sunlitLevel, sunlitSites } from "../src/treasure/opening-sunlit";

const [tx,ty]=sunlitSites.target;
const target={x:(tx+.5)*TILE,y:ty*TILE-18};
const [sx,sy]=sunlitSites.launch;
function prepare(center:number,room=new World(sunlitLevel)) {
  const toto=room.s.chars[0];
  Object.assign(toto,{x:center-toto.w/2,y:sy*TILE-toto.h,grounded:true});
  return {room,toto};
}
for(const offset of [-22,0,22]){
  const {room,toto}=prepare((sx+.5)*TILE+offset),coconut=new OpeningCoconut();
  const events:unknown[]=[],heights:number[]=[];
  assert(coconut.start(toto,target));
  assert(!coconut.start(toto,target));
  assert.equal(coconut.pose?.phase,"windup");
  for(let tick=1;tick<=64;tick++){
    const event=coconut.step(toto,room);
    if(event)events.push([tick,event]);
    const visible=coconut.pose as CoconutPose | undefined;
    if(visible?.phase==="flight"){
      heights.push(visible.y);
      if(tick===30)assert(Math.abs(visible.angle)>1);
    }
    if(event==="switch"){
      assert.equal(coconut.pose?.phase,"impact");
      assert.equal(coconut.pose?.x,target.x);
      assert.equal(coconut.pose?.y,target.y);
      assert((coconut.pose?.scaleX??0)>1&&(coconut.pose?.scaleY??1)<1);
    }
  }
  assert.deepEqual(events,[[10,"release"],[43,"switch"]]);
  assert(Math.min(...heights)<target.y-16);
  assert(coconut.start(toto,target));
}
const wallTiles=sunlitLevel.tiles.map((row,i)=>i>=4&&i<=5?row.slice(0,10)+"#"+row.slice(11):row);
for(const aim of [undefined,target]){
  const {room,toto}=prepare((sx+.5)*TILE,new World({...sunlitLevel,tiles:wallTiles}));
  const coconut=new OpeningCoconut(),events:unknown[]=[];
  assert(coconut.start(toto,aim));
  for(let tick=1;tick<=64;tick++){
    const event=coconut.step(toto,room);
    if(event)events.push(event);
  }
  assert.deepEqual(events,["release","impact"]);
}
console.log("Opening coconuts: arc, impact, cooldown and obstructed shots passed");
