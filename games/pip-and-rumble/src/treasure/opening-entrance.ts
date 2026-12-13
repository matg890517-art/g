import type { LevelDef } from "../sim/types";

export const entranceVine = [16, 5] as const;
export const entranceSteps = [[8, 7], [9, 7], [10, 6], [11, 6], [12, 5], [13, 5]] as const;
export const entranceLevel:LevelDef = {
  id:"JT01",name:"Jungle Entrance",
  tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>
    y>=8||(x>=14&&y>=5)||(x>=17&&x<=18&&y===2)?"#":".").join("")),
  spawns:{big:[2,7],small:[4,7]},
  breaks:[{x:6,y:6,h:2}],
  stars:[{x:15,y:4},{x:18,y:4},{x:18,y:1}],
  exit:{x:18,y:3,w:3,h:2},solve:[],
  hint:"Milo breaks the cracked block with F. Stand under the upper ledge and let Toto use ↓ to step onto his head, then ↑ to jump. Pull the vine with ↓ to give Milo a route to the chest.",
};
