import type { LevelDef } from "../sim/types";
export const archway={stone:[5,8], launch:[12,6], landing:[16,6], gapFrom:14,gapTo:15} as const;
export const archwayLevel:LevelDef={
  id:"JT06",name:"Mossy Archway",
  tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>
    y>=8?"#":y===6&&((x>=7&&x<=13)||x>=16)?"=":".").join("")),
  spawns:{small:[0,7],big:[1,7]},
  boxes:[{x:3,y:6,big:true}],
  doors:[{id:"mossy-arch",x:18,y:4,h:2}],
  exit:{x:19,y:4,w:2,h:2},
  stars:[{x:1,y:7},{x:8,y:5},{x:17,y:5}],
  hint:"Milo pushes the boulder onto its plate. Then use Toto as a head-step to jump onto the seated boulder and up to the bank. Rejoin on the bank and throw Toto across the gap to open the mossy gate.",
  solve:[],
};
