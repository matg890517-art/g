import type { LevelDef } from "../sim/types";

export const totemSites={
  brace:[3,8], safe:[10,8], launch:[12,8], vine:[15,6], bait:[18,6],
  emitter:[.75*32,7*32], biteMin:16.5*32, biteMax:19.5*32, ladder:14,
} as const;
export const totemLevel:LevelDef={
  id:"JT03",name:"Totem Chamber",
  spawns:{small:[5,7],big:[2,7]},
  tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>
    y>=8?"#":y===6&&x>=14?"=":".").join("")),
  doors:[{id:"totem-lane",x:7,y:5,h:3}],
  exit:{x:17,y:4,w:4,h:2},
  stars:[{x:5,y:7},{x:15,y:5},{x:20,y:5}],
  hint:"Milo braces with S to shield the tunnel. Toto reaches the safety switch. Then Milo throws Toto to the upper vine. Toto throws a coconut to lure the snake onto its plate and lower Milo's ladder.",
  solve:[],
};
