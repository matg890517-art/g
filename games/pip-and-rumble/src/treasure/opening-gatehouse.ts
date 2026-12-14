import type { LevelDef } from "../sim/types";
export const gatehouse = {
  launch:[4,4], target:[9,4], release:[16,8], ticks:195,
} as const;
export const gatehouseLevel:LevelDef = {
  id:"JT05", name:"Sunken Gatehouse",
  tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>
    y>=8?"#":y===4&&x<=17?"=":
      y===7&&x===17?"=":y===6&&x===16?"=":y===5&&x===15?"=":".").join("")),
  spawns:{small:[2,3],big:[7,7]},
  doors:[{id:"timed-shutter",x:12,y:4,h:4}],
  stars:[{x:2,y:3},{x:10,y:7},{x:15,y:3}],
  exit:{x:18,y:6,w:3,h:2},solve:[],
  hint:"Toto: press ↓ at the mossy throw mark to hit the hanging target. Milo: run under the gate before its light runs out, then touch the far plate to lock it open. Toto can drop off the upper ledge afterward.",
};
