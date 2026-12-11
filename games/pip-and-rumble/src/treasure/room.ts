import { World } from "../sim/world";
import { TILE, type CharState, type CharInput, type LevelDef, type Who } from "../sim/types";

export const inputs = (): [CharInput, CharInput] => [
  { L:false, R:false, J:false, K:false }, { L:false, R:false, J:false, K:false },
];

export type RoomId=1|2|3;
type Point={x:number;y:number};
type Socket=Point & { stop:number };
type Puzzle={
  level:LevelDef;
  first:Who;
  intro:string;
  palette:readonly [string,string,string];
  accent:string;
  socket?:Socket;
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
};

export function parseRoom(value:string|null):RoomId{
  return value==="2"?2:value==="3"?3:1;
}
export const roomIds=[1,2,3] as const;

export class TreasureRoom extends World {
  private seals:boolean[]=[];
  private ledgeReached=false;
  constructor(readonly id:RoomId=1){super(rooms[id].level);}
  get puzzle(){return rooms[this.id];}
  override step(pair:[CharInput,CharInput]){
    super.step(pair);
    const toto=this.s.chars[0];
    this.ledgeReached ||= this.id===2&&toto.grounded&&toto.y+toto.h<=6*TILE&&toto.x>=4*TILE-16;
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
      :this.id===2?[this.ledgeReached||this.switched,this.switched,won]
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
    return {edge,loaded:pair&&c.who===1,onPartner:pair&&c.who===0};
  }
  inLowPassage(x:number,y:number,w:number,feet:number){
    const row=Math.round(feet/TILE);
    if(Math.abs(feet-row*TILE)>1||y<(row-1)*TILE)return false;
    const a=Math.floor((x+1)/TILE),b=Math.floor((x+w-1)/TILE);
    return this.tileAt(a,row-2)===1||this.tileAt(b,row-2)===1;
  }
}
