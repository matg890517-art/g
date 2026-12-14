import type { LevelDef } from "../sim/types";

export const courtyard = {
  upperSwitch:[9,3],
  throwMark:[12,6],
  landing:[16,6],
  gapFrom:14,gapTo:15,bankRow:6,
} as const;
export const entranceLevel:LevelDef = {
  id:"JT01",name:"Jungle Courtyard",
  tiles:[
    ".....................",
    ".....................",
    ".....................",
    "........###..........",
    ".....................",
    ".....................",
    "......########..#####",
    "......########..#####",
    "#####################",
    "#####################",
  ],
  spawns:{big:[2,7],small:[1,7]},
  breaks:[{x:4,y:6,h:2}],
  doors:[{id:"courtyard-launch",x:11,y:4,h:2}],
  stars:[{x:2,y:7},{x:9,y:2},{x:18,y:5}],
  exit:{x:18,y:4,w:3,h:2},solve:[],
  hint:"Milo breaks the crate with S. Give Milo a head-step onto the bank. Then Toto head-steps onto Milo to reach the upper switch. On the launch ledge, Milo uses S twice to pick up and throw Toto across. The landing lowers the bridge.",
};
