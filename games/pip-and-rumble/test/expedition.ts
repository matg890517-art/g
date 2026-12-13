import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TILE, type Who } from "../src/sim/types";
import { condition, expeditions, type Expedition } from "../src/treasure/expedition";
import { TreasureRoom, inputs } from "../src/treasure/room";
import { mergeExpeditionProgress } from "../src/treasure/expedition-progress";

type Action = [who:Who,kind:"walk"|"act",column:number];
type State = { p:[number,number]; memory:number; actions:Action[] };
const bits=(name:string)=>1<<(name.charCodeAt(0)-65);
const doorsOpen = (map:Expedition,who:Who,a:number,b:number,active:ReadonlySet<string>) =>
  map.gates.every(d=>d.lane!==(who===map.top?0:1)||d.x<=Math.min(a,b)||d.x>=Math.max(a,b)||condition(d.needs,active));
function solve(map:Expedition, silent?:Who) {
  const init:State={p:[map.level.spawns.small[0],map.level.spawns.big[0]],memory:0,actions:[]};
  const seen=new Set<string>(), queue=[init];
  const getFlags=(s:State)=>{
    const active=new Set<string>();
    if(map.counter&&silent!==1)active.add("H");
    for(const p of map.panels)if(s.memory&bits(p.key))active.add(p.key);
    for(const p of map.panels)if(p.mode==="hold"&&p.x===s.p[p.owner]&&condition(p.needs,active))active.add(p.key);
    return active;
  };
  const push=(p:[number,number],memory:number,actions:Action[])=>{
    const key=p.join(",")+":"+memory;if(seen.has(key))return;seen.add(key);queue.push({p,memory,actions});
  };
  const wait=map.reverse?5:15;
  for(let i=0;i<queue.length;i++){
    const s=queue[i],active=getFlags(s);
    if(condition(map.finish,active)&&[0,1].every(k=>doorsOpen(map,k as Who,s.p[k],map.reverse?0:20,active)))return s.actions;
    for(const who of [0,1] as const){
      if(who===silent)continue;
      for(const node of map.panels){
        if(node.owner!==who)continue;
        if(node.x!==s.p[who])continue;
        if(node.mode==="hold"||!condition(node.needs,active))continue;
        const mem=node.mode==="toggle"?s.memory^bits(node.key):s.memory|bits(node.key);
        if(mem!==s.memory)push(s.p,mem,[...s.actions,[who,"act",node.x]]);
      }
      for(const b of new Set([...map.panels.filter(p=>p.owner===who).map(p=>p.x),wait,
        map.reverse?18:2,s.p[who]+1,s.p[who]-1])){
        if(b<1||b>19||b===s.p[who])continue;
        if(map.reverse?b<5:b>15)continue;
        if(map.gates.some(d=>d.lane===(who===map.top?0:1)&&d.x===b))continue;
        if(!doorsOpen(map,who,s.p[who],b,active))continue;
        const p:[number,number]=[...s.p];p[who]=b;push(p,s.memory,[...s.actions,[who,"walk",b]]);
      }
    }
  }
  return null;
}
function replay(map:Expedition,actions:Action[],idle:number,relic:boolean){
  const world=new TreasureRoom(1,map), center=(who:Who)=>world.s.chars[who].x+world.s.chars[who].w/2;
  const settle=(ticks:number)=>{for(let j=0;j<ticks;j++)world.step(inputs());};
  const walk=(who:Who,target:number)=>{
    settle(45);
    const from=center(who),dir=from<target?"R":"L";
    for(let i=0;i<390&&world.s.status==="play"&&Math.abs(center(who)-target)>2.6;i++){
      const keys=inputs();keys[who][dir]=true;world.step(keys);
      if(dir==="L"?center(who)<=target:center(who)>=target)break;
    }
    settle(idle);
    assert.ok(world.s.status==="won"||Math.abs(center(who)-target)<16, JSON.stringify({room:map.level.name,who,target,at:center(who),flags:[...world.trial!.flags],action:"walk"}));
  };
  settle(idle+5);
  if(map.counter){
    const block=world.s.boxes[0],start=block.x;
    assert.ok(!world.stoneParked);
    for(let j=0;j<190&&!world.stoneParked;j++){
      const input=inputs();input[1][map.reverse?"R":"L"]=true;world.step(input);
    }
    settle(idle+4);
    assert.ok(world.stoneParked&&start!==block.x,map.level.name+" requires Milo to move the physical stone");
    walk(1,(map.level.spawns.big[0]+.5)*TILE);
  }
  for(const [who,kind,col] of actions){
    if(kind==="walk")walk(who,(col+.5)*TILE);
    else {
      settle(idle+4);
      const key=inputs();key[who].K=true;
      world.step(key);settle(idle+3);
    }
  }
  assert.ok(world.switched,map.level.name+" finished logical route");
  if(relic){
    const star=map.level.stars[0],owner=star.y===map.shelf-1?map.top:1-map.top as Who;
    walk(owner,(star.x+.5)*TILE);
    assert.equal(world.starCount(),1,map.level.name+" optional relic");
  }
  const far=map.reverse?0:1,lower=1-map.top as Who;
  if(map.lift){
    const lift=world.s.lifts[0];
    walk(lower, lift.x+lift.w*.5);
    assert.ok(world.liftUnder(world.s.chars[lower]));
    settle(130);
    assert.equal(lift.y,lift.y1,"Waiting does not send the lift away");
    const key=inputs();key[lower].K=true;world.step(key);
    settle(175);
    assert.ok(world.liftDocked,"Explicit action docks the lift above");
  }else{
    const finishX=(far?.968:.032)*world.W;
    walk(lower,finishX);
  }
  assert.equal(world.s.status,"play",map.level.name+" cannot clear with one explorer");
  const close=(far?.907:.093)*world.W;
  walk(map.top,close);
  settle(70);
  assert.equal(world.s.status,"won",map.level.name+" reaches actual treasure chest");
}

assert.equal(expeditions.length,24);
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
assert.match(html,/\.\/src\/treasure\/main\.ts/);
assert.deepEqual([...html.matchAll(/data-room="(\d+)"/g)].map(m=>Number(m[1])),expeditions.map((_,i)=>i+1));
assert.deepEqual(mergeExpeditionProgress({cleared:[1,2,25],relics:[24,"1"]}),{cleared:[1,2,24],relics:[24]});
let idx=0;
for(const map of expeditions){
  idx++;
  if(map.opening)continue; // Authored opening routes are replayed in opening.ts.
  const actions=solve(map);
  assert.ok(actions, map.level.name+" has a logical solution");
  assert.equal(solve(map,0),null,map.level.name+" cannot be powered without Toto");
  assert.equal(solve(map,1),null,map.level.name+" cannot be powered without Milo");
  replay(map,actions,6,true);
  replay(map,actions,75,false);
  console.log(String(idx).padStart(2,"0"),map.level.name,actions.length+" decisions; directions + action only, both explorers required, no time limit");
}
