import type { LevelDef } from "../sim/types";
export const gatehouse = {
  gongs:[{launch:[3,4],target:[7,4]},{launch:[10,4],target:[14,4]}],
  ticks:300,
} as const;
export const gatehouseLevel:LevelDef = {
  id:"JT05", name:"Sunken Gatehouse",
  tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>
    y>=8?"#":y===4&&x<=17||y===3&&x===11?"=":
      y===2&&(x===1||x===2||x===8||x===9)?"#":
      y===7&&x===17?"=":y===6&&x===16?"=":y===5&&x===15?"=":".").join("")),
  spawns:{small:[2,3],big:[4,7]},
  doors:[{id:"timed-shutter-0",x:8,y:4,h:4},{id:"timed-shutter-1",x:14,y:4,h:4}],
  stars:[{x:1,y:7},{x:11,y:2},{x:14,y:7}],
  exit:{x:18,y:6,w:3,h:2},solve:[],
  hint:"Toto hits the first gong and then the second, each with ↓ from its throw mark. Each gate opens for five seconds. Milo sprints through one gate at a time; Toto drops from the end of the balcony to join him.",
};
