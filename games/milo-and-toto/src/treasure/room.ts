import { guardRect, rectHit, T, World } from "../sim/world";
import { TILE, type Body, type BoostState, type CharState, type CharInput, type LevelDef, type Who } from "../sim/types";

import { BOOST, grip, templeBoost, totoTrack, type BoostSite } from "./boost";
import type { MotionContext } from "./choreography";

import { stackPair } from "./stack";
import { TempleRelay, type Expedition } from "./expedition";
import { OpeningPlay } from "./opening";

export const inputs = (): [CharInput, CharInput] => [
  { L:false, R:false, J:false, K:false }, { L:false, R:false, J:false, K:false },
];

export type RoomId=1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|16;
type Point={x:number;y:number};
type Socket=Point & { stop:number };
type Puzzle={
  level:LevelDef;
  first:Who;
  intro:string;
  palette:readonly [string,string,string];
  accent:string;
  socket?:Socket;
  boost?:BoostSite;
  kick?:"door"|"box"|"guardian";
  plateBox?:readonly (number|undefined)[];
  goals:readonly [string,string,string];
  hints:readonly [string,string,string];
};

function tiles(solid:(x:number,y:number)=>boolean,ledge:(x:number,y:number)=>boolean=()=>false,glass:(x:number,y:number)=>boolean=()=>false){
  return Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>
    y>=8||solid(x,y)?"#":ledge(x,y)?"=":glass(x,y)?"%":"."
  ).join(""));
}

export const firstRoom: LevelDef = {
  id:"MT01", name:"Temple Trail",
  tiles:tiles((x,y)=>(y>=5&&x>=12)||(y===3&&x>=13)),
  spawns:{small:[7,7],big:[5,7]},
  boxes:[{x:8,y:6,big:true}],

  switches:[{x:15,y:4,links:[]}],
  exit:{x:0,y:5,w:3,h:3}, stars:[{x:17,y:4}],
  hint:"Milo pushes the stone. Toto finds the switch. Both return to the treasure.", solve:[],
};

declare const __MILO_PLAYER__:boolean;
const jungleTemple:Record<Exclude<RoomId,13|14|15|16>,Puzzle>={
  1:{
    level:firstRoom, first:1, intro:"The trail ends here.",
    palette:["#807258","#8a7a61","#756950"], accent:"#ffd27b",
    socket:{x:10,y:6,stop:12},
    goals:["Seat the stone","Flip the seal","Claim treasure"],
    hints:["Toto: jump onto the stone to clear the way. Milo: push it into the gold socket.",
      "Toto: jump onto the stone, then up into the low passage. Touch the seal.",
      "Treasure ready! Bring Milo and Toto back to the treasure on the left."],
  },
  2:{
    level:{
      id:"MT02", name:"Canopy Passage",
      tiles:tiles((x,y)=>(y===5&&x>=7&&x<=13)||(y===3&&x>=9&&x<=13),(x,y)=>y===6&&x>=4&&x<=5),
      spawns:{small:[3,7],big:[1,7]},

      switches:[{x:11,y:4,links:[]}],
      exit:{x:18,y:5,w:3,h:3},stars:[{x:13,y:4}],hint:"Toto goes high so Milo can take the lower route.",solve:[],
    },
    first:0,intro:"Toto takes the high road.",
    palette:["#547b70","#5f887a","#4b6d65"],accent:"#8ff1d5",
    goals:["Reach the ledge","Touch the canopy seal","Claim treasure"],
    hints:["Toto: jump right onto the hanging shelf, then up to the passage.",
      "Toto: follow the low passage and touch the turquoise seal.",
      "Treasure ready. Bring both explorers to the treasure on the right."],
  },
  3:{
    level:{
      id:"MT03", name:"Sunstone Relay",
      tiles:tiles((x,y)=>(y===5&&x>=6&&x<=8)||(y===3&&x>=7&&x<=8)||(y>=5&&x>=16)||(y===3&&x>=17),
        (x,y)=>(y===6&&x>=4&&x<=5)||(y===4&&x>=13&&x<=15)||(y===3&&x>=9&&x<=12)),
      spawns:{small:[3,7],big:[4,7]},
      boxes:[{x:11,y:6,big:true}],
      buttons:[{x:4,y:7,heavy:true,links:[]}],
      doors:[{id:"stone-gate",x:9,y:0,h:8}],
      switches:[{x:8,y:4,links:[]},{x:18,y:4,links:[]}],
      exit:{x:0,y:5,w:2,h:3},stars:[{x:10,y:2}],hint:"Toto frees the stone; Milo seats it and powers the east seal from the west.",solve:[],
    },
    first:0,intro:"Two seals. One way home.",
    palette:["#886845","#937550","#7b5d43"],accent:"#ffba79",
    socket:{x:14,y:6,stop:16},
    goals:["Free the stone","Seat the stone","Seal & claim"],
    hints:["Toto: take the hanging shelf to the first seal. It frees Milo’s stone.",
      "Milo: seat the stone on the east side, then return to the west gold plate.",
      "Toto: reach the far seal while Milo holds the west plate. Then meet at the treasure on the left."],
  },
  4:{
    level:{
      id:"MT04", name:"The Helping Hand",
      tiles:tiles(()=>false,(x,y)=>y===5&&x>=10&&x<=14),
      spawns:{small:[9,7],big:[8,7]},

      switches:[{x:12,y:4,links:[]}],
      exit:{x:18,y:5,w:3,h:3},stars:[{x:14,y:4}],
      hint:"Milo lifts Toto to the high ledge. Toto unlocks the golden treasure.",solve:[],
    },
    first:1,intro:"A little help goes a long way.",
    palette:["#607450","#768361","#535e43"],accent:"#ffe297",boost:templeBoost,
    goals:["Reach the high ledge","Touch the sun seal","Claim treasure"],
    hints:["With Milo on the carved marker and Toto beside him, press E.",
      "Toto: walk right along the balcony to touch the sun seal.",
      "Treasure ready! Bring both explorers to the treasure on the right."],
  },
  5:{
    level:{
      id:"MT05",name:"Moon Plate",
      tiles:tiles((x,y)=>x===11&&y===7,(x,y)=>(y===7&&((x>=4&&x<=5)||(x>=7&&x<=8)))||(y===5&&x>=6&&x<=8)||(y===6&&x>=11&&x<=14)),
      spawns:{small:[4,7],big:[2,7]},boxes:[{x:8,y:6,big:true}],
      buttons:[{x:5,y:7,links:[]},{x:10,y:7,heavy:true,links:[]}],
      doors:[{id:"moon-shutter",x:6,y:5,h:3}],exit:{x:18,y:5,w:3,h:3},
      stars:[{x:14,y:5}],hint:"Toto holds the west shutter open. Milo moves the heavy stone. Toto uses the high route to catch up.",solve:[],
    },
    first:0,intro:"Hold the way, then take the high road.",
    palette:["#65784e","#8a9f76","#4d6142"],accent:"#caed91",plateBox:[undefined,0],
    goals:["Hold the west shutter","Anchor the east plate","Reunite past the shutter"],
    hints:["Toto: hold the west green plate. Milo: hop past Toto and cross the open shutter.",
      "Milo: push the heavy stone onto the east gold plate. Toto can rejoin over the high shelf.",
      "Keep the heavy stone on the gold plate. Take the two shelves for the relic, then claim the treasure together."],
  },

  6:{
    level:{
      id:"MT06",name:"The Cracked Barrier",tiles:tiles((x,y)=>x===10&&y<5),
      spawns:{small:[6,7],big:[8,7]},breaks:[{x:10,y:5,h:3}],
      exit:{x:18,y:5,w:3,h:3},
      stars:[{x:13,y:7}],hint:"Only Milo’s kick can break the cracked stone door.",solve:[],
    },
    first:1,intro:"That stone doesn’t look so solid.",
    palette:["#846a4d","#8f7958","#674f38"],accent:"#ffcb83",kick:"door",
    goals:["Approach the crack","Kick the door open","Claim treasure"],
    hints:["Milo: get close to the cracked door and face it.",
      "Press S. Toto can’t break the door.",
      "The route is open. Bring both explorers to the treasure."],
  },
  7:{
    level:{
      id:"MT07",name:"Stone Across the Gap",
      tiles:tiles((x,y)=>(x<=9&&y>=5)||(x===17&&y===7)),
      spawns:{small:[6,4],big:[7.875,4]}, boxes:[{x:9,y:4}],
      buttons:[{x:16,y:7,links:[]}],
      exit:{x:18,y:5,w:3,h:3},
      stars:[{x:17,y:6}],hint:"Kick the small stone off the upper ledge and onto the plate below.",solve:[],
    },
    first:1,intro:"A long way for a little stone.",
    palette:["#725d48","#8a765b","#5c4f42"],accent:"#ffc76d",kick:"box",plateBox:[0],
    goals:["Launch the stone","Land it on the plate","Claim treasure"],
    hints:["Milo: face the small stone and press S to send it over the gap.",
      "The stone needs to rest on the orange plate below. You can nudge it if it falls short.",
      "Both explorers: drop down, jump over the low step, and head to the treasure."],
  },
  8:{
    level:{
      id:"MT08",name:"Two Stones, One Treasure",tiles:tiles((x,y)=>x===14&&y===7,(x,y)=>(y===7&&x>=10&&x<=11)||(y===6&&x>=12&&x<=15)),
      spawns:{small:[4,7],big:[2,7]},boxes:[{x:6,y:7},{x:10,y:6,big:true}],
      buttons:[{x:8,y:7,links:[]},{x:13,y:7,heavy:true,links:[]}],
      exit:{x:18,y:5,w:3,h:3},
      stars:[{x:15,y:5}],hint:"Small and large stones can hold the two plates down together.",solve:[],
    },
    first:1,intro:"Two plates. Two kinds of weight.",
    palette:["#7d734d","#948159","#5f5f3e"],accent:"#ffe58b",plateBox:[0,1],
    goals:["Hold the light plate","Hold the heavy plate","Claim treasure"],
    hints:["Park the small stone on the green plate. Either explorer can push it.",
      "Milo: push the large stone onto the gold plate. Toto and the small stone are too light on their own.",
      "Keep both plates covered. Use the two shelves above the big stone to pass it."],
  },

  9:{
    level:{
      id:"MT09",name:"Through the Glass",
      tiles:tiles((x,y)=>y===5&&x>=8&&x<=18,
        (x,y)=>(y===7&&x>=3&&x<=5)||(y===6&&x>=5&&x<=7),
        (x,y)=>x===10&&y>=2&&y<=4),
      spawns:{small:[3,7],big:[1,7]},guards:[{x:15,y:4,face:-1}],
      switches:[{x:13,y:7,links:[]}],
      exit:{x:19,y:5,w:2,h:3},stars:[{x:16,y:7}],
      hint:"Glass stops explorers, but a guardian’s beam passes through it. Stay on the lower trail.",solve:[],
    },
    first:0,intro:"The lantern can see through glass.",
    palette:["#526f5b","#6e8b72","#405548"],accent:"#91e9e1",
    goals:["Take the lower trail","Touch the shaded seal","Claim treasure"],
    hints:["Stay low beneath the guardian’s balcony. Glass won’t hide you.",
      "Follow the ground trail to the shaded seal.",
      "Treasure ready. Bring both explorers along the lower trail."],
  },
  10:{
    level:{
      id:"MT10",name:"Behind the Lantern",tiles:tiles(()=>false),
      spawns:{small:[4,7],big:[10,7]},guards:[{x:12,y:7,x2:14,face:1,wait:1.0}],
      exit:{x:18,y:5,w:3,h:3},stars:[{x:16,y:7}],
      hint:"Approach from behind while the guardian faces right. Milo can knock it out with one kick.",solve:[],
    },
    first:1,intro:"Watch where the lantern points.",
    palette:["#706b4e","#89805d","#58563e"],accent:"#ffd18a",kick:"guardian",
    goals:["Get behind the patrol","Knock it out","Claim treasure"],
    hints:["Milo: approach from behind while the lantern faces away. Stay out of its beam.",
      "Press S from behind. A kick from the front won’t work.",
      "The guardian is asleep. Guide both explorers to the treasure."],
  },
  11:{
    level:{
      id:"MT11",name:"Rising Steps",tiles:tiles((x,y)=>x>=13&&y>=4),
      spawns:{small:[8,7],big:[7,7]},lifts:[{id:"temple-lift",x:9,y:8,w:4,y2:4,stopFrames:100,guardedShaft:true}],
      switches:[{x:15,y:3,links:[]}],
      exit:{x:18,y:1,w:3,h:3},stars:[{x:16,y:3}],
      hint:"Ride the lift, step onto the upper balcony, and unlock the treasure for both explorers.",solve:[],
    },
    first:1,intro:"This temple has another floor.",
    palette:["#79774b","#8d8a66","#626044"],accent:"#e8d98b",
    goals:["Board the lift","Unlock the upper treasure","Claim treasure"],
    hints:["Step onto the carved lift at floor level. It cycles up and down.",
      "Ride to the upper balcony and touch the seal. Bring your partner up on the next ride.",
      "Both explorers must reach the upper treasure."],
  },
  12:{
    level:{
      id:"MT12",name:"Sunstone Vault",tiles:tiles((x,y)=>(x>=18&&y>=4)||(x<=12&&y===4)||(x===7&&y===7),(x,y)=>(y===2&&x>=7&&x<=11)||(x===13&&y===4)),
      spawns:{small:[3,7],big:[8.25,7]},boxes:[{x:5,y:7}],
      guards:[{x:10,y:7,x2:12,face:1,wait:.8}],
      buttons:[{x:6,y:7,links:[]},{x:20,y:3,heavy:true,links:[]}],
      lifts:[{id:"vault-lift",x:14,y:8,w:4,y2:4,stopFrames:130,guardedShaft:true}],
      doors:[{id:"lift-route",x:13,y:5,h:3}],
      breaks:[{x:18,y:2,h:2}],switches:[{x:8,y:1,links:[]}],
      exit:{x:0,y:1,w:3,h:3},stars:[{x:7,y:1}],
      hint:"Clear the lower patrol to reach the lift, then split up to open the upper vault.",solve:[],
    },
    first:1,intro:"One vault, two floors. Open it from both sides.",
    palette:["#8d7147","#a18554","#6c5537"],accent:"#ffdb7e",kick:"guardian",plateBox:[0],
    goals:["Open the lower lift route","Light the high seal","Reunite at the west vault"],
    hints:["Milo: reach the guardian from behind and press F. Toto: park the little stone on its green plate.",
      "Ride up. Milo: kick the cracked door in the east and stand on the gold plate. Toto: jump up to the west seal.",
      "The seal is lit and the lift is docked. Milo: cross west; both enter the vault."],
  },

} as const;

// Compiled out of every player build, but still exercised by source tests.
const prototypes:Partial<Record<13|14|15|16,Puzzle>>=
  typeof __MILO_PLAYER__!=="undefined"&&__MILO_PLAYER__?{}:{
  13:{
    level:{
      id:"MT13",name:"Crystal Steps",
      tiles:tiles((x,y)=>(x<=3&&y>=5)||(x===14&&y===7),(x,y)=>y===5&&x>=4&&x<=6),
      spawns:{small:[2,4],big:[0.25,4]},boxes:[{x:5,y:4}],
      buttons:[{x:13,y:7,links:["exit-gate"]}],doors:[{id:"exit-gate",x:17,y:0,h:8}],
      exit:{x:18,y:5,w:3,h:3},stars:[{x:16,y:7}],
      hint:"Push the pale stone from the upper shelf onto the lower floor, then park it on the blue plate.",solve:[],
    },
    first:0,intro:"Welcome to the Crystal Caves.",
    palette:["#445387","#5b6ba1","#353754"],accent:"#98efff",plateBox:[0],
    goals:["Lower the small stone","Park it on the plate","Exit together"],
    hints:["Either explorer can push the small stone down the steps.",
      "Drop down, get to the left of the stone, and push it onto the blue plate.",
      "Leave the stone on the plate. Jump the low step and exit together."],
  },
  14:{
    level:{
      id:"MT14",name:"Counterweight",
      tiles:tiles((x,y)=>(x===12&&y===7)||(x>=16&&y>=6),(x,y)=>(y===7&&x>=8&&x<=9)||(y===6&&x>=10&&x<=15)),
      spawns:{small:[4,7],big:[5,7]},boxes:[{x:7,y:6,big:true}],
      buttons:[{x:11,y:7,heavy:true,links:[]}],doors:[{id:"exit-gate",x:16,y:0,h:6}],
      exit:{x:18,y:3,w:3,h:3},stars:[{x:14,y:5}],
      hint:"Milo parks a large stone on the heavy plate. Use the shelves to reach the upper gate.",solve:[],
    },
    first:1,intro:"A heavy gate needs a heavy stone.",
    palette:["#514e87","#6861a8","#3f3c66"],accent:"#dbb1ff",plateBox:[0],
    goals:["Move the counterweight","Open the upper gate","Exit together"],
    hints:["Milo: push the large stone into the gold heavy plate.",
      "Jump from the low shelf to the upper walkway above the stone.",
      "Keep the stone parked and bring both explorers to the upper exit."],
  },
  15:{
    level:{
      id:"MT15",name:"Twin Gates",
      tiles:tiles((x,y)=>y===7&&(x===7||x===14)),
      spawns:{small:[2,7],big:[1,7]},boxes:[{x:4,y:7},{x:10,y:7}],
      buttons:[{x:6,y:7,links:["cave-gate"]},{x:13,y:7,links:["exit-gate"]}],
      doors:[{id:"exit-gate",x:16,y:0,h:8},{id:"cave-gate",x:8,y:0,h:8}],
      exit:{x:18,y:5,w:3,h:3},stars:[{x:15,y:7}],
      hint:"Leave a stone on each plate. Each plate opens a different gate.",solve:[],
    },
    first:0,intro:"One plate per gate.",
    palette:["#4e5880","#6573a3","#363d62"],accent:"#a8dcff",plateBox:[0,1],
    goals:["Hold the first gate","Hold the second gate","Exit together"],
    hints:["Leave the first stone on the blue plate, then hop over it.",
      "Push the second stone onto the far plate. Both gates need to stay open.",
      "Cross both gates together. Leave the two stones behind."],
  },
  16:{
    level:{
      id:"MT16",name:"Glass Watch",
      tiles:tiles((x,y)=>(x===8&&y>=6)||(x===18&&y>=5)||(y===5&&x>=9&&x<=10)||(y===4&&x>=11&&x<=17),
        (x,y)=>(y===7&&x>=4&&x<=6)||(y===6&&x>=6&&x<=7)||(y===5&&x===8),
        (x,y)=>x===10&&y>=6&&y<=7),
      spawns:{small:[3,7],big:[1,7]},guards:[{x:14,y:7,x2:16,face:1,wait:.8}],
      switches:[{x:15,y:3,links:[]}],doors:[{id:"exit-gate",x:18,y:0,h:8}],
      exit:{x:19,y:5,w:2,h:3},stars:[{x:17,y:3}],
      hint:"The moving lantern sees through glass. Climb the solid ledges and cross above the patrol.",solve:[],
    },
    first:0,intro:"Crystal glass won’t hide you.",
    palette:["#3b5e84","#517b9c","#30475c"],accent:"#87f4ea",
    goals:["Climb above the glass","Touch the upper seal","Exit together"],
    hints:["Climb the left-hand shelves. Don’t take the lantern-lit glass corridor.",
      "Cross above the patrol and activate the turquoise seal.",
      "Bring both explorers over the bridge and down the far side."],
  },

};

export const rooms={...jungleTemple,...prototypes} as Record<RoomId,Puzzle>;

export function parseRoom(value:string|null):RoomId{
  return roomIds.find(id=>String(id)===value)??1;
}
export const roomIds=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16] as const
// Launch release scope: only Jungle Temple. Future rooms remain testable as source prototypes.
export const launchRoomIds=[1,2,3,4,5,6,7,8,9,10,11,12] as const;
export function parseLaunchRoom(value:string|null):RoomId{
  return launchRoomIds.find(id=>String(id)===value)??1;
}
export const roomWorld=(id:RoomId)=>id>=13?2:1;;

export class TreasureRoom extends World {
  readonly trial?:TempleRelay;
  readonly opening?:OpeningPlay;
  liftCalled=false;
  private liftRider:Who|undefined;
  private seals:boolean[]=[];
  private ledgeReached=false;
  private boostHeld=false;
  private discovered=false;
  private launched=false;
  private lofty=false;
  private wallBraces:[MotionContext["wallBrace"],MotionContext["wallBrace"]]=[undefined,undefined];

  private trackWallBraces(pair:[CharInput,CharInput]){
    for(const hero of this.s.chars){
      const input=pair[hero.who],dir=(input.R?1:0)-(input.L?1:0);
      const probe=dir>0?hero.x+hero.w:hero.x-1;
      // Probe the hand-height strip, not a foot-level ledge, hero, or crate.
      const touches=!!dir&&this.solidIn(probe,hero.y+Math.floor(hero.h*.40),1,3);
      const prev=this.wallBraces[hero.who];
      this.wallBraces[hero.who]=touches&&this.s.status==="play"&&hero.grounded
        &&!this.boost&&!hero.kickT&&!hero.pushing&&Math.abs(hero.vx)<1
        && this.s.partnerContact?.mover!==hero.who
        ? {dir:dir as 1|-1,ticks:prev?.dir===dir?Math.min(30,prev.ticks+1):1}:undefined;
    }
  }
  get guardianDown(){return this.s.guards.some(g=>g.mode==="ko");}
  liftUnder(c:CharState){
    return this.s.lifts.find(l=>c.grounded&&c.y+c.h===l.y&&c.x<l.x+l.w&&c.x+c.w>l.x);
  }
  get targetedBox(){return this.puzzle.kick==="box";}
  get kickReachable(){
    const milo=this.s.chars[1],x=milo.face===1?milo.x+milo.w:milo.x-T.kickReach;
    return this.s.breaks.some(b=>!b.broken&&rectHit(x,milo.y+14,T.kickReach,milo.h-14,b.x,b.y,b.w,b.h))
      ||this.s.boxes.some(b=>!b.gone&&!b.big&&rectHit(x,milo.y+14,T.kickReach,milo.h-14,b.x,b.y,b.w,b.h))
      ||this.s.guards.some(g=>{
        if(g.mode==="ko"||g.face!==milo.face)return false;
        const drift=g.mode==="walk"&&g.x1!==g.x2?Math.ceil(T.guard.speed*T.kickHitFrame/60)+1:0;
        const b=guardRect({x:g.x+drift*g.face,feet:g.feet});return rectHit(x,milo.y+14,T.kickReach,milo.h-14,b.x,b.y,b.w,b.h);
      });
  }
  get relayEastReady(){
    const milo=this.s.chars[1];
    return this.id===3&&this.sealActive(0)&&this.seated&&!!this.s.pressed[0]&&milo.grounded&&milo.y+milo.h===8*TILE&&milo.x<5*TILE-4&&milo.x+milo.w>4*TILE+4;
  }
  get vaultLowerReady(){return this.id===12&&this.guardianDown&&this.boxOnPlate(0);}
  get vaultUpperReady(){
    const milo=this.s.chars[1];
    return this.vaultLowerReady&&!!this.s.breaks[0]?.broken&&!!this.s.pressed[1]
      &&milo.grounded&&milo.y+milo.h===4*TILE&&milo.x+milo.w>20*TILE+4;
  }
  private boxOnPlate(i:number){
    const plate=this.lv.buttons?.[i], index=this.puzzle.plateBox?.[i];
    const b=index===undefined?undefined:this.s.boxes[index];
    return !!(plate&&b&&!b.gone&&b.grounded&&b.y+b.h===(plate.y+1)*TILE
      &&b.x<(plate.x+1)*TILE-4&&b.x+b.w>plate.x*TILE+4);
  }
  private bothStones(){return this.boxOnPlate(0)&&this.boxOnPlate(1);}

  get boost(){return this.s.boost;}
  get boostReady(){return !!this.boostCandidate();}
  get hand(){return this.boost&&this.puzzle.boost?grip(this.puzzle.boost,this.boost):undefined;}

  private boostCandidate():BoostState|null{
    const site=this.puzzle.boost,[t,m]=this.s.chars;
    if(!site||this.boost||this.s.status!=="play"||!m.grounded||!t.grounded||t.y+t.h!==m.y+m.h
      ||m.inExit||t.inExit||m.kickT||m.face!==site.face||Math.abs(m.x+m.w/2-site.stand)>5)return null;
    const miloX=m.x+m.w/2, floor=m.y+m.h, startX=t.x+t.w/2;
    const side=(startX-miloX)*site.face;
    if(side<22||side>46||floor-site.top<70||floor-site.top>132)return null;
    const setup={tick:0,miloX,floor,startX,face:site.face,returning:false};
    if(!this.landingValid(site,t))return null;
    let last={x:t.x,y:t.y};
    for(let tick=1;tick<=BOOST.land;tick++){
      const p=totoTrack(site,{...setup,tick}),x=Math.round(p.x-t.w/2),y=Math.round(p.y-t.h);
      if(!this.clearPath(t,last.x,last.y,x,y))return null;
      last={x,y};
    }
    return setup;
  }

  private landingValid(site:BoostSite,t:CharState){
    const x=site.edge+site.face*16-t.w/2,y=site.top-t.h;
    const row=site.top/TILE;
    for(let tx=Math.floor(x/TILE);tx<=Math.floor((x+t.w-1)/TILE);tx++){
      if(!this.tileAt(tx,row))return false;
    }
    return this.clearPath(t,x,y,x,y);
  }

  private clearPath(t:CharState,x0:number,y0:number,x1:number,y1:number){
    const n=Math.max(1,Math.abs(x1-x0),Math.abs(y1-y0));
    for(let i=1;i<=n;i++){
      const x=Math.round(x0+(x1-x0)*i/n),y=Math.round(y0+(y1-y0)*i/n);
      if(this.solidIn(x,y,t.w,t.h)||this.s.boxes.some(b=>!b.gone&&rectHit(x,y,t.w,t.h,b.x,b.y,b.w,b.h)))return false;
    }
    return true;
  }

  private stepIndependentPlayers(pair:[CharInput,CharInput]){
    super.stepCharacters(pair);
    const [t,m]=this.s.chars;
    if(!t.grounded||!m.grounded||t.kickT||m.kickT||t.inExit&&m.inExit)return;
    const a=t.x<m.x?t:m,b=a===t?m:t;
    if(a.x+a.w!==b.x||a.y>=b.y+b.h||a.y+a.h<=b.y)return;
    const intent=(c:CharState)=>(pair[c.who].R?1:0)-(pair[c.who].L?1:0);
    const aMoves=intent(a)===1,bMoves=intent(b)===-1;
    if(aMoves===bMoves)return; // both press into contact: neither drags the other through.
    const mover=aMoves?a:b,partner=aMoves?b:a,dir=aMoves?1:-1;
    this.s.partnerContact={mover:mover.who,dir,moved:false};
    // One pixel on three frames out of four (45 px/s), independent of running speed.
    // Only move the pair if the receiver has room. Do not chain-push boxes.
    if(this.s.frame%4===0)return;
    const before=partner.x;
    if(!super.stepX(partner,dir,0))return;
    if(!super.stepX(mover,dir,0)){partner.x=before;return;}
    this.s.partnerContact.moved=true;
    for(const c of [mover,partner])if(!this.blockedBelow(c))c.grounded=false;
  }

  override stepX(a:Body,sx:number,strength:number){
    const [t,m]=this.s.chars,other=a===t?m:a===m?t:undefined;
    if(this.opening&&other){
      if(this.opening.carried){
        if(a===m&&!this.opening.canShiftCarry(sx))return false;
        return super.stepX(a,sx,strength);
      }
      if(rectHit(a.x+sx,a.y,a.w,a.h,other.x,other.y,other.w,other.h)
        &&!rectHit(a.x,a.y,a.w,a.h,other.x,other.y,other.w,other.h)){
        if(a!==m||!m.grounded||!t.grounded||Math.abs(m.y+m.h-t.y-t.h)>1||Math.abs(t.vx)>1||
          this.s.frame%2===0||this.solidIn(m.x+sx,m.y,m.w,m.h))return false;
        if(!super.stepX(t,sx,0))return false;
        if(super.stepX(m,sx,strength)){this.s.partnerContact={mover:1,dir:sx as 1|-1,moved:true};return true;}
        t.x-=sx;return false;
      }
    }
    if(other&&rectHit(a.x+sx,a.y,a.w,a.h,other.x,other.y,other.w,other.h)){
      // If scripted movement left a minor overlap, allow motion away from it.
      const toward=(other.x+other.w/2)-(a.x+a.w/2);
      if(!rectHit(a.x,a.y,a.w,a.h,other.x,other.y,other.w,other.h)||toward*sx>0)return false;
    }
    return super.stepX(a,sx,strength);
  }

  protected override stepCharacters(pair:[CharInput,CharInput]){
    if(this.opening){super.stepCharacters(pair);return;}
    const site=this.puzzle.boost;
    if(!site){
      const m=this.s.chars[1],start=!!this.puzzle.kick&&pair[1].K&&(m.grounded||this.blockedBelow(m))&&!m.inExit&&!m.kickCd;
      if(start||m.kickT>0){
        m.vx=0;m.rx=0;m.jumpBuf=0;
        this.stepIndependentPlayers([pair[0],{L:false,R:false,J:false,K:start}]);
      }else this.stepIndependentPlayers([pair[0],{...pair[1],K:false}]);
      return;
    }
    const hit=(pair[1].K||pair[0].K)&&!this.boostHeld;
    this.boostHeld=pair[1].K||pair[0].K;
    const [t,m]=this.s.chars;
    const silenced:[CharInput,CharInput]=pair.map(input=>({...input,K:false})) as [CharInput,CharInput];
    let b=this.boost;
    if(!b&&hit){
      b=this.boostCandidate()??undefined;
      if(b){this.s.boost=b;this.s.events.push("boost_prepare");}
    }else if(b&&hit&&b.tick<BOOST.release&&!b.returning){
      b.returning=true;this.s.events.push("boost_cancel");
    }
    if(!b){this.stepIndependentPlayers(silenced);return;}
    const prev=b.tick;
    b.tick+=b.returning?-Math.min(BOOST.returnStep,b.tick):1;
    const p=totoTrack(site,b),x=Math.round(p.x-t.w/2),y=Math.round(p.y-t.h);
    if((b.tick>=BOOST.reach&&b.tick<BOOST.land&&!this.landingValid(site,t))||!this.clearPath(t,t.x,t.y,x,y)){
      b.tick=prev;
      if(!b.returning&&prev<BOOST.release){b.returning=true;this.s.events.push("boost_cancel");return;}
      // If the retreat is itself obstructed, restore normal gravity at the last valid body.
      delete this.s.boost;
      t.grounded=false;t.coyote=0;t.jumpBuf=0;
      this.s.events.push("boost_abort");
      return;
    }
    Object.assign(m,{vx:0,vy:0,rx:0,ry:0,pushing:false,jumpBuf:0,jumpHeld:pair[1].J});
    Object.assign(t,{x,y,face:b.face,vx:0,vy:0,rx:0,ry:0,coyote:0,jumpBuf:0,jumpHeld:pair[0].J,
      grounded:b.tick<=8||b.tick>=BOOST.land,pushing:false});
    if(!b.returning){
      if(b.tick===BOOST.attach)this.s.events.push("boost_attach");
      if(b.tick===BOOST.release)this.s.events.push("ledge_grab","boost_release");
      if(b.tick===BOOST.land)this.s.events.push("boost_land");
    }
    if(b.tick===0||b.tick>=BOOST.ticks)delete this.s.boost;
  }
  constructor(readonly id:RoomId=1, readonly expedition?:Expedition){
    const room=expedition??rooms[id];
    if(!room)throw new RangeError("Room not available in this campaign.");
    super(room.level);
    if(expedition?.opening){
      this.opening=new OpeningPlay(expedition.opening,this,expedition.campaign);
      for(const lift of this.s.lifts)lift.linked=true;
    }else if(expedition){
      this.trial=new TempleRelay(expedition);
      if(expedition.lift)this.s.lifts[0].linked=true;
    }
  }
  get stoneParked(){
    const rock=this.s.boxes[0];
    return !!(this.expedition?.counter&&rock?.grounded&&(this.expedition.reverse?rock.x+rock.w>=this.W:rock.x<=0));
  }
  get liftDocked(){return !!this.expedition?.lift&&this.s.lifts[0].y===this.expedition.shelf*TILE;}
  protected override canCompleteExit(){return this.switched&&(!this.expedition?.lift||this.liftDocked);}
  override tileAt(x:number,y:number){
    return this.opening?.extraTile(x,y)||super.tileAt(x,y);
  }
  get puzzle():Puzzle{return this.expedition??rooms[this.id];}
  protected override carriesRiderSideways(carrier:Body,rider:Body){
    // Partners support weight from below, but do not carry one another sideways.
    const [toto,milo]=this.s.chars;
    return !((carrier===milo&&rider===toto)||(carrier===toto&&rider===milo));
  }

  override step(pair:[CharInput,CharInput]){
    delete this.s.partnerContact;
    if(this.opening){
      const plan=this.opening.before(pair);
      super.step(plan);
      this.opening.after();
      for(const hero of this.s.chars)if(hero.grounded&&!this.blockedBelow(hero))hero.grounded=false;
      this.trackWallBraces(pair);
      return;
    }
    if(this.trial){
      this.trial.settle(this.s.chars,this.stoneParked);
      let activated=false;
      for(const hero of this.s.chars){
        if(pair[hero.who].K){
          const lift=this.expedition!.lift?this.liftUnder(hero):undefined;
          if(lift&&this.switched&&!this.liftCalled){
            // Boarding is a choice, not a precision input. The rider settles in
            // the center of the platform and rides without needing another key.
            hero.x=lift.x+(lift.w-hero.w)/2;
            hero.vx=hero.rx=0;
            this.liftRider=hero.who;this.liftCalled=true;activated=true;
          }else activated=this.trial.act(hero)||activated;
          this.trial.settle(this.s.chars,this.stoneParked);
        }
      }
      super.step(pair.map((p,i)=>i===this.liftRider&&!this.liftDocked
        ?{L:false,R:false,J:false,K:false}
        :{...p,J:false,K:false}) as [CharInput,CharInput]);
      this.trial.settle(this.s.chars,this.stoneParked);
      if(activated)this.s.events.push("switch");
      this.trackWallBraces(pair);
      return;
    }
    const wasPerched=stackPair(this.s.chars)?.top===0;
    super.step(pair);
    const toto=this.s.chars[0];
    // Milo moves after Toto within a fixed tick. Clear a lost surface that same tick.
    if(wasPerched&&toto.grounded&&!this.blockedBelow(toto))toto.grounded=false;
    this.trackWallBraces(pair);
    this.discovered ||= this.id===5?!!this.s.pressed[0]||this.boxOnPlate(1):(this.id===6||this.id===10)&&this.kickReachable;
    this.lofty ||= this.s.chars.some(c=>{const l=this.liftUnder(c);return !!l&&l.y!==l.y1;});
    this.launched ||= this.s.events.includes("kick-box");

    this.ledgeReached ||= this.id===2&&toto.grounded&&toto.y+toto.h<=6*TILE&&toto.x>=4*TILE-16;
    this.ledgeReached ||= this.id===4&&toto.grounded&&toto.y+toto.h===this.puzzle.boost?.top;
    for(let i=0;i<this.s.switched.length;i++){
      const unlocked=this.id===1?this.seated:this.id===3&&i===1?this.relayEastReady:this.id===12?this.vaultUpperReady:true;
      if(unlocked&&this.s.onSwitch[i])this.seals[i]=true;
    }
    if(this.id===12&&this.sealActive(0)){
      // Keep the bridge at the upper landing once the co-op seal latches.
      this.s.lifts[0].linked=true;
    }
  }
  get seated(){
    const b=this.s.boxes[0],socket=this.puzzle.socket;
    return !!(socket&&b&&!b.gone&&b.grounded&&b.x+b.w>=socket.stop*TILE-1&&b.y+b.h===8*TILE);
  }
  get switched(){
    if(this.opening)return this.opening.ready;
    if(this.trial)return this.trial.complete;
    if(this.id===5)return this.boxOnPlate(1);
    if(this.id===6)return !!this.s.breaks[0]?.broken;
    if(this.id===7)return this.boxOnPlate(0);
    if(this.id===8)return this.bothStones();
    if(this.id===10)return this.guardianDown;
    if(this.id===12)return this.sealActive(0);
    if(this.id===13||this.id===14)return !!this.s.pressed[0];
    if(this.id===15)return !!this.s.pressed[1];
    return !!this.seals[this.id===3?1:0];
  }
  sealActive(i:number){return !!this.seals[i];}
  sealReady(i:number){return this.id===1?this.seated:this.id===3&&i===1?this.relayEastReady:this.id===12?this.vaultUpperReady:true;}
  get goals():readonly [boolean,boolean,boolean]{
    const won=this.s.status==="won";
    if(this.id===5)return [this.discovered,this.boxOnPlate(1),won];
    if(this.id===6)return [this.discovered||this.switched,this.switched,won];
    if(this.id===7)return [this.launched||this.switched,this.switched,won];
    if(this.id===8)return [this.boxOnPlate(0),this.boxOnPlate(1),won];
    if(this.id===9)return [this.s.chars.some(c=>c.x>8*TILE&&c.y+c.h>6*TILE)||this.switched,this.switched,won];
    if(this.id===10)return [this.discovered||this.switched,this.switched,won];
    if(this.id===11)return [this.lofty||this.switched,this.switched,won];
    if(this.id===12)return [this.vaultLowerReady,this.sealActive(0),won];
    if(this.id===13)return [this.s.boxes[0].y>4*TILE,this.boxOnPlate(0),won];
    if(this.id===14)return [this.s.boxes[0].x>7*TILE,this.boxOnPlate(0),won];
    if(this.id===15)return [this.boxOnPlate(0),this.boxOnPlate(1),won];
    if(this.id===16)return [this.s.chars.some(c=>c.x>=10*TILE&&c.y+c.h<=5*TILE)||this.switched,this.switched,won];
    return this.id===1?[this.seated,this.switched,won]
      :(this.id===2||this.id===4)?[this.ledgeReached||this.switched,this.switched,won]
      :[this.sealActive(0),this.seated,won];
  }
  get hint(){
    if(this.expedition)return this.expedition.note;
    if(this.id>=5)return this.puzzle.hints[this.goals[0]&&this.goals[1]?2:this.goals[0]?1:0];
    if(this.switched)return this.id===3?"Both seals are lit. Bring both explorers back to the treasure on the left.":this.puzzle.hints[2];
    return this.puzzle.hints[this.id===3?(this.goals[1]?2:this.goals[0]?1:0):(this.goals[0]?1:0)];
  }
  override linkActive(id:string){
    if(this.opening)return this.opening.link(id);
    if(this.trial){
      if(id==="relay-lift")return this.liftCalled;
      if(id==="reunion"&&this.expedition?.lift)return this.switched&&this.liftDocked;
      return this.trial.gate(id);
    }
    if(id==="exit-gate")return this.switched;
    if(id==="lift-route")return this.id===12?this.vaultLowerReady:this.switched;
    if(id==="vault-lift"&&this.id===12)return this.sealActive(0);
    if(id==="cave-gate")return !!this.s.pressed[0];
    if(id==="moon-shutter")return !!this.s.pressed[0];
    if(id==="stone-gate")return this.sealActive(0);
    return super.linkActive(id);
  }
  totoPlate():MotionContext["totoPlate"]{
    const [t,m]=this.s.chars;
    if(!t.grounded)return;
    const index=(this.lv.buttons??[]).findIndex((b,i)=>!b.heavy&&this.s.pressed[i]
      &&t.y+t.h===(b.y+1)*TILE&&t.x+t.w>b.x*TILE+4&&t.x<(b.x+1)*TILE-4);
    if(index<0)return;
    return {index,towardMilo:m.x+m.w/2<t.x+t.w/2?-1:1};
  }
  motionContext(c:CharState):MotionContext{
    const pair=stackPair(this.s.chars);
    const feet=c.y+c.h;
    const supported=(x:number)=>this.tileAt(Math.floor(x/TILE),Math.floor(feet/TILE))>0;
    const edge=c.grounded&&feet%TILE===0&&(supported(c.x+2)!==supported(c.x+c.w-3));
    const pushed=c.pushing?this.s.boxes.find(b=>!b.gone&&(c.face===1?c.x+c.w===b.x:c.x===b.x+b.w)
      &&c.y<b.y+b.h&&c.y+c.h>b.y):undefined;
    const plate=(this.lv.buttons??[]).findIndex((b,i)=>this.s.pressed[i]&&c.grounded&&feet===(b.y+1)*TILE
      &&c.x+c.w>b.x*TILE+4&&c.x<(b.x+1)*TILE-4);
    const mate=this.s.chars[c.who===1?0:1];
    const exitWait=this.switched&&c.inExit&&!mate.inExit?(mate.x+mate.w/2<c.x+c.w/2?-1:1) as 1|-1:undefined;
    const nut=this.opening?.coconut;
    const coconutToss=c.who===0&&nut&&(nut.phase==="windup"||(nut.phase==="flight"&&nut.progress<.30))
      ?{face:nut.face,winding:nut.phase==="windup",progress:nut.progress}:undefined;
    return {edge,exitWait,activeCarry:this.opening?.carried,stationaryHold:this.opening?.totoHolding,coconutToss,wallBrace:this.wallBraces[c.who],totoPlate:c.who===0?this.totoPlate():undefined,boost:this.boost,caught:this.s.caught?.who===c.who,lift:!!this.liftUnder(c),kick:this.opening&&this.s.breaks.length?"door":this.id===12&&feet<=4*TILE+1?"door":this.puzzle.kick,pushSmall:!!pushed&&!pushed.big,partnerContact:this.s.partnerContact,plate:plate<0?undefined:this.lv.buttons![plate].heavy?"heavy":"light",stack:pair,loaded:pair?.base===c.who,onPartner:pair?.top===c.who};
  }
  inLowPassage(x:number,y:number,w:number,feet:number){
    const row=Math.round(feet/TILE);
    if(Math.abs(feet-row*TILE)>1||y<(row-1)*TILE)return false;
    const a=Math.floor((x+1)/TILE),b=Math.floor((x+w-1)/TILE);
    return this.tileAt(a,row-2)===1||this.tileAt(b,row-2)===1;
  }
}
