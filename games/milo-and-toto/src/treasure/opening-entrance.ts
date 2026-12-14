import type { LevelDef } from "../sim/types";

export const courtyard = {
  lever:[17,6],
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
    "..................#..",
    ".....................",
    "...=.................",
    "......########..#####",
    "......########..#####",
    "#####################",
    "#####################",
  ],
  spawns:{big:[2,7],small:[1,7]},
  breaks:[{x:18,y:5,h:1}],
  stars:[{x:3,y:4},{x:15,y:3},{x:19,y:5}],
  exit:{x:19,y:4,w:2,h:2},solve:[],
  hint:"Head-step onto the terrace. Milo uses S to pick up and throw Toto over the gap. Toto uses ↓ at the far floor lever to extend the bridge. Then Milo crosses and smashes the crate in front of the treasure.",
};
