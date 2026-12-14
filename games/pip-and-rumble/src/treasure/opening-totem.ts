import type { LevelDef } from "../sim/types";
export const totemSites={
  brace:[4,8], launch:[6,8], vine:[8,6], toss:[12,6], bait:[16,8], lever:[17,8],
  emitter:[.75*32,7*32], biteMin:14.5*32, biteMax:17.5*32,
} as const;
export const totemLevel:LevelDef={
  id:"JT03", name:"Totem Chamber",
  spawns:{small:[5,7],big:[3,7]},
  tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>
    y>=8?"#":y===6&&x>=10&&x<=13?"=":".").join("")),
  doors:[{id:"totem-lane",x:9,y:6,h:2},{id:"totem-treasure",x:18,y:5,h:3}],
  exit:{x:19,y:6,w:2,h:2},
  stars:[{x:0,y:7},{x:9,y:4},{x:16,y:6}],
  hint:"Milo braces to intercept the darts, then throws Toto to the vine. From the upper ledge Toto lures the snake with a coconut. Milo crosses the quiet lane and pulls the heavy lever; Toto drops to meet him at the chest.",
  solve:[],
};
