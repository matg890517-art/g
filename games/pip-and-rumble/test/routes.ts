import assert from "node:assert/strict";
import { expeditions } from "../src/treasure/expedition";
import { inputs, TreasureRoom } from "../src/treasure/room";
import type { CharInput,Who } from "../src/sim/types";
type RouteTest=(b:ReturnType<typeof bench>)=>void;
const tile=(x:number)=>32*(x+.5);
function bench(id:number,wait:number){
  const map=expeditions[id-1], w=new TreasureRoom(1,map),r=w.opening!.route!;
  const pos=(who:Who)=>{const c=w.s.chars[who];return c.x+c.w/2;};
  const floor=(who:Who)=>{const c=w.s.chars[who];return (c.y+c.h)/32;};
  const visited=new Set<number>();let left=672,right=0; const range=[[672,0],[672,0]];
  const tick=(who:Who=0,k:Partial<CharInput>={})=>{
    const p=inputs();Object.assign(p[who],k);w.step(p);
    for(const c of w.s.chars){
      if(c.grounded)visited.add(floor(c.who));
      left=Math.min(left,pos(c.who));right=Math.max(right,pos(c.who));
      const span=range[c.who];span[0]=Math.min(span[0],pos(c.who));span[1]=Math.max(span[1],pos(c.who));
    }
    assert.ok(w.s.status==="play"||w.s.status==="won",where("failure"));
  };
  const idle=(n=18)=>{for(let i=0;i<n;i++)tick();};
  const where=(action:string)=>JSON.stringify({id,name:w.lv.name,action,toto:[pos(0),floor(0)],milo:[pos(1),floor(1)],state:[...r.active],box:w.s.boxes.map(b=>[b.x,b.y])});
  const go=(who:Who,x:number)=>{
    const goal=tile(x),dir=pos(who)<=goal?"R":"L";
    for(let i=0;i<440&&w.s.status==="play"&&(dir==="R"?pos(who)<goal:pos(who)>goal);i++)tick(who,{[dir]:true});
    idle();
    assert.ok(w.s.status==="won"||Math.abs(pos(who)-goal)<=10,where("go "+who+" "+x));
  };
  const act=(name:string)=>{
    const p=r.map.stations.find(p=>p.id===name)!;
    if(p.kind==="seal"&&r.isLit(name))return;
    go(p.who,p.at[0]);assert.equal(floor(p.who),p.at[1],where("floor "+name));
    if(!r.isLit(name)&&(p.kind==="shot"||p.kind==="ride"))tick(p.who,{A:true});
    idle((p.kind==="ride"?105:65)+wait);
    assert.ok(r.isLit(name),where("activate "+name));
  };
  const climb=(who:Who,x:number,row:number)=>{
    const plan=r.map.ladders.find(z=>z.at===x&&z.to===row);
    if(plan)assert.ok(r.canUse(plan.needs),where("unlocked ladder"));
    go(who,x);
    for(let i=0;i<100&&floor(who)>row;i++)tick(who,{J:true});
    idle(20+wait);
    assert.equal(floor(who),row,where("climb "+who+" "+x+" "+row));
  };
  const rock=(name:string,dir:"L"|"R")=>{
    for(let i=0;i<450&&!r.active.has(name);i++)tick(1,{[dir]:true});
    idle(24+wait);
    assert.ok(r.active.has(name),where("push "+name));
  };
  const kick=(dir:"L"|"R")=>{
    for(let i=0;i<140;i++)tick(1,{[dir]:true});
    idle(20);tick(1,{A:true});idle(40+wait);
    assert.ok(w.s.breaks.some(b=>b.broken),where("kick"));
  };
  const hop=(who:Who,x:number,row:number)=>{ const goal=tile(x),dir=pos(who)<=goal?"R":"L"; for(let i=0;i<80&&(dir==="R"?pos(who)<goal:pos(who)>goal);i++)tick(who,{[dir]:true,J:true});idle(30+wait);assert.equal(floor(who),row,where("gap hop")); };
  const finish=(first:Who,rightward:boolean)=>{
    assert.ok(r.ready,where("ready before reunion"));
    const x=w.lv.exit.x, far=rightward?x+3:x+.62, near=rightward?x+.55:x+2.5;
    go(first,far);
    assert.equal(w.s.status,"play",where("both needed"));
    go((1-first) as Who,near);idle();
    assert.equal(w.s.status,"won",where("finish"));
    assert.ok(left<112&&right>560&&visited.has(w.lv.exit.y+w.lv.exit.h)&&visited.has(6)&&visited.has(9)&&range.every(([lo,hi])=>hi-lo>=(id===7?280:320)),where("whole map"));
  };
  const boost=(x:number,to:number,row:number)=>{
    go(0,x+1);
    let highest=floor(0);
    for(let n=0;n<50;n++){tick(0,{J:true});highest=Math.min(highest,floor(0));}
    idle(15);assert.ok(highest>row,where("solo jump cannot reach the ledge"));
    go(1,x);go(0,x+1);tick(0,{A:true});
    assert.equal(w.s.chars[0].y+w.s.chars[0].h,w.s.chars[1].y,where("partner head-step"));
    for(let n=0;n<70&&pos(0)<tile(to);n++)tick(0,{J:true,R:true});
    idle(25+wait);assert.equal(floor(0),row,where("boost landing"));
  };
  idle(20);
  return {w,r,go,act,climb,rock,kick,finish,boost,hop};
}
const tests:RouteTest[]=[
  ({act,climb,go,kick,rock,finish})=>{
    act("root");rock("fern","R");climb(0,18,4);act("span");go(0,19);climb(1,2,6);kick("R");climb(1,12,4);finish(0,true);
  },
  ({act,climb,go,kick,finish})=>{
    kick("L");act("reed");act("water");act("car");go(0,3);climb(1,3,6);climb(1,5,3);finish(0,false);
  },
  ({act,climb,go,rock,finish})=>{
    act("split");act("root");rock("stone","R");go(0,18);climb(0,5,3);go(0,2);
    climb(1,15,6);climb(1,5,3);finish(0,false);
  },
  ({act,climb,go,rock,kick,finish})=>{
    go(0,7);act("leaf");kick("L");rock("deck","L");act("canopy");go(0,19);
    climb(1,8,6);finish(0,true);
  },
  ({act,climb,go,kick,finish})=>{
    act("shaft");kick("R");act("moon");act("lamp");climb(0,3,3);go(0,16);
    climb(1,19,6);climb(1,15,3);finish(0,true);
  },
  ({act,climb,go,rock,finish,boost})=>{
    rock("bank","L");go(0,12);boost(10,12,5);act("moor");act("return");climb(0,18,3);go(0,13);climb(1,19,6);climb(1,18,3);finish(0,false);
  },
  ({act,climb,go,rock,finish,boost})=>{
    rock("counter","L");go(0,11);boost(10,12,6);act("sluice");climb(0,18,3);act("lock");
    go(0,14);go(0,3);climb(1,19,6);finish(0,false);
  },
  ({act,climb,go,rock,kick,finish})=>{
    go(0,12);act("kite");kick("L");rock("tail","L");climb(0,5,3);act("return");go(0,15);
    climb(1,2,6);climb(1,5,3);finish(0,true);
  },
  ({act,climb,go,rock,finish,hop})=>{
    go(0,9);hop(0,12,6);act("cage");rock("weight","R");act("roof");climb(0,17,3);go(0,13);climb(1,13,6);climb(1,17,3);finish(0,false);
  },
  ({act,climb,go,kick,finish})=>{
    kick("L");act("ridge");go(0,19);act("ivory");climb(1,16,6);act("return");finish(1,false);
  },
  ({act,climb,go,rock,finish})=>{
    act("sun");rock("weight","L");act("beam");climb(0,18,3);go(0,14);climb(1,19,6);climb(1,18,3);finish(0,false);
  },
  ({act,climb,go,finish})=>{
    act("rain");act("glass");act("spill");climb(0,2,3);go(0,13);climb(1,18,6);climb(1,8,3);finish(0,true);
  },
  ({act,climb,go,kick,finish})=>{
    act("bloom");kick("R");act("seed");go(0,19);climb(1,17,6);go(1,13);act("garden");finish(1,false);
  },
  ({act,climb,go,rock,finish})=>{
    act("bay");rock("bend","R");climb(0,3,3);act("star");go(0,9);climb(1,2,6);climb(1,3,3);finish(0,true);
  },
  ({act,climb,go,finish,hop})=>{
    go(0,7);hop(0,9,6);act("one");act("moon");climb(0,2,3);act("two");go(0,15);climb(1,19,6);climb(1,2,3);finish(0,true);
  },
  ({act,climb,go,rock,kick,finish,hop})=>{
    kick("L");go(0,13);hop(0,11,6);act("drain");rock("stone","L");climb(0,3,3);act("join");go(0,14);climb(1,6,6);climb(1,3,3);finish(0,true);
  },
  ({act,climb,go,finish})=>{
    go(0,2);act("bank");act("east");climb(1,19,6);act("join");finish(0,false);
  },
  ({act,climb,go,rock,kick,finish})=>{
    kick("R");act("lane");rock("weight","R");climb(0,2,3);go(0,6);climb(1,3,6);climb(1,2,3);act("sun");act("vault");finish(0,true);
  },
];
assert.equal(tests.length,18);
assert.equal(new Set(expeditions.slice(6).map(r=>r.level.tiles.join(""))).size>=12,true,"rooms use varied geometry");
for(let i=0;i<tests.length;i++){
  const id=i+7;
  if(process.env.ROOM&&+process.env.ROOM!==id)continue;
  for(const delay of [0,127])tests[i](bench(id,delay));
  console.log(id,expeditions[id-1].level.name,"two untimed clears");
}
