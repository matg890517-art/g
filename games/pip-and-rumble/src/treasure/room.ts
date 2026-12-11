import { rectHit, World } from "../sim/world";
import { TILE, type BoostState, type CharState, type CharInput, type LevelDef, type Who } from "../sim/types";

import { BOOST, grip, templeBoost, totoTrack, type BoostSite } from "./boost";

export const inputs = (): [CharInput, CharInput] => [
  { L:false, R:false, J:false, K:false }, { L:false, R:false, J:false, K:false },
];

export type RoomId=1|2|3|4;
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
  goals:readonly [string,string,string];
  hints:readonly [string,string,string];
};

function tiles(solid:(x:number,y:number)=>boolean,ledge:(x:number,y:number)=>boolean=()=>false){
  return Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>
    y>=8||solid(x,y)?"#":ledge(x,y)?"=":"."
  ).join(""));
}

export const firstRoom: LevelDef = {
  id:"MT01", name:"Temple Gate",
  tiles:tiles((x,y)=>(y>=5&&x>=12)||(y===3&&x>=13)),
  spawns:{small:[7,7],big:[5,7]},
  boxes:[{x:8,y:6,big:true}],
  doors:[{id:"exit-gate",x:3,y:0,h:8}],
  switches:[{x:15,y:4,links:[]}],
  exit:{x:0,y:5,w:3,h:3}, stars:[{x:17,y:4}],
  hint:"Milo pushes the stone. Toto finds the switch. Both return to the gate.", solve:[],
};

export const rooms: Record<RoomId,Puzzle>={
  1:{
    level:firstRoom, first:1, intro:"The trail ends here.",
    palette:["#807258","#8a7a61","#756950"], accent:"#ffd27b",
    socket:{x:10,y:6,stop:12},
    goals:["Seat the stone","Flip the seal","Exit together"],
    hints:["Milo: push the heavy stone right into the gold socket.",
      "Toto: jump onto the stone, then up into the low passage. Touch the seal.",
      "Gate open! Bring Milo and Toto back to the exit on the left."],
  },
  2:{
    level:{
      id:"MT02", name:"Canopy Passage",
      tiles:tiles((x,y)=>(y===5&&x>=7&&x<=13)||(y===3&&x>=9&&x<=13),(x,y)=>y===6&&x>=4&&x<=5),
      spawns:{small:[3,7],big:[1,7]},
      doors:[{id:"exit-gate",x:15,y:0,h:8}],
      switches:[{x:11,y:4,links:[]}],
      exit:{x:18,y:5,w:3,h:3},stars:[{x:13,y:4}],hint:"Toto goes high so Milo can take the lower route.",solve:[],
    },
    first:0,intro:"Toto takes the high road.",
    palette:["#547b70","#5f887a","#4b6d65"],accent:"#8ff1d5",
    goals:["Reach the ledge","Open Milo’s route","Exit together"],
    hints:["Toto: jump right onto the hanging shelf, then up to the passage.",
      "Toto: follow the low passage and touch the turquoise seal.",
      "The lower route is open. Bring both explorers to the exit on the right."],
  },
  3:{
    level:{
      id:"MT03", name:"Sunstone Relay",
      tiles:tiles((x,y)=>(y===5&&x>=6&&x<=8)||(y===3&&x>=7&&x<=8)||(y>=5&&x>=16)||(y===3&&x>=17),(x,y)=>y===6&&x>=4&&x<=5),
      spawns:{small:[3,7],big:[4,7]},
      boxes:[{x:11,y:6,big:true}],
      doors:[{id:"exit-gate",x:2,y:0,h:8},{id:"stone-gate",x:9,y:0,h:8}],
      switches:[{x:8,y:4,links:[]},{x:18,y:4,links:[]}],
      exit:{x:0,y:5,w:2,h:3},stars:[{x:20,y:4}],hint:"Toto frees the stone; Milo seats it; Toto opens the way home.",solve:[],
    },
    first:0,intro:"Two seals. One way home.",
    palette:["#886845","#937550","#7b5d43"],accent:"#ffba79",
    socket:{x:14,y:6,stop:16},
    goals:["Free the stone","Seat the stone","Seal & exit"],
    hints:["Toto: take the hanging shelf to the first seal. It frees Milo’s stone.",
      "Milo: follow Toto through the open gate and push the stone into its socket.",
      "Toto: jump from the stone into the far passage to open the exit on the left."],
  },
  4:{
    level:{
      id:"MT04", name:"The Helping Hand",
      tiles:tiles(()=>false,(x,y)=>y===5&&x>=10&&x<=14),
      spawns:{small:[9,7],big:[8,7]},
      doors:[{id:"exit-gate",x:16,y:0,h:8}],
      switches:[{x:12,y:4,links:[]}],
      exit:{x:18,y:5,w:3,h:3},stars:[{x:14,y:4}],
      hint:"Milo lifts Toto to the high ledge. Toto opens the golden exit.",solve:[],
    },
    first:1,intro:"A little help goes a long way.",
    palette:["#607450","#768361","#535e43"],accent:"#ffe297",boost:templeBoost,
    goals:["Reach the high ledge","Touch the sun seal","Exit together"],
    hints:["With Milo on the carved marker and Toto beside him, press E or tap Boost.",
      "Toto: walk right along the balcony to touch the sun seal.",
      "Gate open! Bring both explorers to the exit on the right."],
  },
};

export function parseRoom(value:string|null):RoomId{
  return value==="2"?2:value==="3"?3:value==="4"?4:1;
}
export const roomIds=[1,2,3,4] as const;

export class TreasureRoom extends World {
  private seals:boolean[]=[];
  private ledgeReached=false;
  private boostHeld=false;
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

  protected override stepCharacters(pair:[CharInput,CharInput]){
    const site=this.puzzle.boost;
    if(!site){super.stepCharacters(pair);return;}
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
    if(!b){super.stepCharacters(silenced);return;}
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
  constructor(readonly id:RoomId=1){super(rooms[id].level);}
  get puzzle(){return rooms[this.id];}
  override step(pair:[CharInput,CharInput]){
    super.step(pair);
    const toto=this.s.chars[0];
    this.ledgeReached ||= this.id===2&&toto.grounded&&toto.y+toto.h<=6*TILE&&toto.x>=4*TILE-16;
    this.ledgeReached ||= this.id===4&&toto.grounded&&toto.y+toto.h===this.puzzle.boost?.top;
    for(let i=0;i<this.s.switched.length;i++){
      const unlocked=this.id===1?this.seated:this.id===3&&i===1?this.seals[0]&&this.seated:true;
      if(unlocked&&this.s.onSwitch[i])this.seals[i]=true;
    }
  }
  get seated(){
    const b=this.s.boxes[0],socket=this.puzzle.socket;
    return !!(socket&&b&&!b.gone&&b.grounded&&b.x+b.w>=socket.stop*TILE-1&&b.y+b.h===8*TILE);
  }
  get switched(){return !!this.seals[this.id===3?1:0];}
  sealActive(i:number){return !!this.seals[i];}
  sealReady(i:number){return this.id===1?this.seated:this.id===3&&i===1?this.sealActive(0)&&this.seated:true;}
  get goals():readonly [boolean,boolean,boolean]{
    const won=this.s.status==="won";
    return this.id===1?[this.seated,this.switched,won]
      :(this.id===2||this.id===4)?[this.ledgeReached||this.switched,this.switched,won]
      :[this.sealActive(0),this.seated,won];
  }
  get hint(){
    if(this.switched)return this.id===3?"Both seals are lit. Bring both explorers back to the exit on the left.":this.puzzle.hints[2];
    return this.puzzle.hints[this.id===3?(this.goals[1]?2:this.goals[0]?1:0):(this.goals[0]?1:0)];
  }
  override linkActive(id:string){
    if(id==="exit-gate")return this.switched;
    if(id==="stone-gate")return this.sealActive(0);
    return super.linkActive(id);
  }
  motionContext(c:CharState){
    const [toto,milo]=this.s.chars;
    const pair=toto.grounded&&toto.y+toto.h===milo.y&&toto.x<milo.x+milo.w&&toto.x+toto.w>milo.x;
    const feet=c.y+c.h;
    const supported=(x:number)=>this.tileAt(Math.floor(x/TILE),Math.floor(feet/TILE))>0;
    const edge=c.grounded&&feet%TILE===0&&(supported(c.x+2)!==supported(c.x+c.w-3));
    return {edge,boost:this.boost,loaded:pair&&c.who===1,onPartner:pair&&c.who===0};
  }
  inLowPassage(x:number,y:number,w:number,feet:number){
    const row=Math.round(feet/TILE);
    if(Math.abs(feet-row*TILE)>1||y<(row-1)*TILE)return false;
    const a=Math.floor((x+1)/TILE),b=Math.floor((x+w-1)/TILE);
    return this.tileAt(a,row-2)===1||this.tileAt(b,row-2)===1;
  }
}
