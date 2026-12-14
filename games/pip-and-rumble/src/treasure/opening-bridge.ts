import type { LevelDef } from "../sim/types";
export const overgrown = {
  plate:[4,8], dock:[10,4], landing:[16,4], ladder:18,
  anchor:[13.5*32,43],radius:106,swingTicks:46,
} as const;
export const overgrownLevel:LevelDef={
  id:"JT04",name:"Overgrown Bridge",
  tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>{
    if(y>=8)return "#";
    if(y===4&&((x>=9&&x<=10)||(x>=16&&x<=20)))return "=";
    return ".";
  }).join("")),
  spawns:{small:[8,7],big:[2,7]},
  lifts:[{id:"overgrown-lift",x:7,y:8,w:2,y2:4}],
  exit:{x:17,y:1,w:4,h:3},
  stars:[{x:5,y:7},{x:10,y:3},{x:20,y:3}],
  solve:[],
  hint:"Milo holds the counterweight plate. Toto takes the lift, grabs the vine with ↓, and swings across. Toto drops the rope ladder. Milo crosses underneath and holds W to climb.",
};
