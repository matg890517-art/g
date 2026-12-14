import type { LevelDef } from "../sim/types";
export const archway={stone:[8,8], launch:[12,6], landing:[16,6], gong:[17,5], gapFrom:14,gapTo:15} as const;
export const archwayLevel:LevelDef={
  id:"JT06",name:"Mossy Archway",
  tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>
    y>=8?"#":y===4&&x<=6?"=":
      y===6&&((x>=1&&x<=5)||(x>=10&&x<=13)||x>=16)?"=":
      y===7&&(x<=2)?"=":".").join("")),
  spawns:{small:[2,7],big:[1,7]},
  boxes:[{x:4,y:2,big:true}],
  doors:[{id:"mossy-stone",x:10,y:4,h:3},{id:"mossy-arch",x:18,y:4,h:2}],
  exit:{x:19,y:4,w:2,h:2},
  stars:[{x:4,y:1},{x:15,y:3},{x:8,y:7}],
  hint:"Toto head-steps to the middle ledge and helps Milo head-step to the upper balcony. Milo pushes the cube onto the floor plate. From the pillar he throws Toto. Toto presses ↓ in flight to hit the gong and open the final iron gate.",
  solve:[],
};
