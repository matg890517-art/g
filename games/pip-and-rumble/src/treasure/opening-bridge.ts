import type { LevelDef } from "../sim/types";
export const overgrown={ladderDrop:[18,4],ladder:19} as const;
export const overgrownLevel:LevelDef={
  id:"JT04",name:"Overgrown Bridge",
  tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>{
    if(y>=9)return "#";
    if(y===7&&(x<=4||x>=14))return "#";
    if(y===4&&x>=13)return "=";
    if(y===8&&(x===8||x===14))return "=";
    return ".";
  }).join("")),
  spawns:{small:[8,7],big:[2,6]},
  lifts:[{id:"counter-left",x:5,y:7,w:3,y2:8},{id:"counter-right",x:9,y:8,w:4,y2:4}],
  breaks:[{x:17,y:5,h:2}],
  exit:{x:17,y:1,w:4,h:3},
  stars:[{x:5,y:4},{x:9,y:5},{x:20,y:3}],
  solve:[],
  hint:"Toto rides the right platform. Milo steps onto the left counterweight to hoist him. Toto presses ↓ at the rolled ladder. Milo steps off to level the lifts, jumps across, and smashes the stone barrier before climbing.",
};
