import { TILE, type CharState, type LevelDef, type Who } from "../sim/types";

import { entranceLevel } from "./opening-entrance";
import { sunlitLevel } from "./opening-sunlit";
import { totemLevel } from "./opening-totem";
import { galleryLevel } from "./opening-gallery";
import { canopyLevel } from "./opening-canopy";
import { vaultLevel } from "./opening-vault";
import type { OpeningId } from "./opening";

type Mode = "seal" | "toggle" | "hold";
type PanelSpec = readonly [key:string, lane:0|1, col:number, mode?:Mode, needs?:string];
type DoorSpec = readonly [lane:0|1, col:number, needs:string];
type Sketch = {
  name:string; note:string; panels:readonly PanelSpec[]; gates?:readonly DoorSpec[];
  finish:string; top?:Who; reverse?:boolean; low?:boolean; relic?:readonly [0|1,number];
  starts?:readonly [number,number]; lift?:boolean; counter?:boolean;
};
export type RoomPanel = { key:string; owner:Who; x:number; floor:number; mode:Mode; needs:string };
export type RoomGate = { id:string; needs:string; lane:0|1; x:number };
export type Expedition = {
  opening?:OpeningId;
  level:LevelDef; note:string; panels:RoomPanel[]; gates:RoomGate[]; finish:string;
  top:Who; reverse:boolean; shelf:number; lift:boolean; counter:boolean; accent:string; palette:readonly [string,string,string]; intro:string;
  first:Who; goals:readonly [string,string,string]; hints:readonly [string,string,string];
};

// All coordinates describe real stone corridors. Slots are manually placed: a gate
// changes where a hero can walk, and each seal shows the symbol of what powers it.
const rooms: readonly Sketch[] = [
  {name:"The First Relay",note:"Use Milo’s E and Toto’s ↓ at the seals. Open Milo’s shutter, then meet at the chest.",panels:[["A",0,5],["B",1,12]],gates:[[1,8,"A"]],finish:"AB",relic:[0,14]},
  {name:"Hold the Sun",note:"A floor plate opens the matching shutter only while its explorer is standing on it.",panels:[["A",1,5,"hold"],["B",0,12],["C",1,14]],gates:[[0,8,"A"],[1,10,"B"]],finish:"BC",reverse:true,relic:[1,15]},
  {name:"A Door from Both Sides",note:"Neither explorer can get past their second shutter without the other.",panels:[["A",1,4],["B",0,4],["C",1,10,"seal","B"],["D",0,12,"seal","A"]],gates:[[0,8,"A"],[1,7,"B"],[0,14,"C"],[1,14,"D"]],finish:"CD",top:1},
  {name:"The Wrong-Way Seal",note:"The Sun lever is reversible. A crossed symbol means the lever must be off.",panels:[["A",0,6,"toggle"],["B",1,12],["C",0,13,"seal","Ba"]],gates:[[1,8,"A"]],finish:"BC",reverse:true,relic:[1,13]},
  {name:"Borrowed Weight",note:"Milo pushes the heavy stone into its socket, then stands on A. Toto finds a route that stays open.",panels:[["A",1,5,"hold","H"],["B",0,12,"seal","A"],["C",1,11,"seal","B"]],gates:[[0,8,"A"],[1,7,"B"]],finish:"BC",low:true,counter:true,starts:[2,5]},
  {name:"The Return Ticket",note:"The far seal needs the first lever switched off. Think about who needs to come back.",panels:[["A",0,5,"toggle"],["B",1,10],["C",1,14,"seal","aB"],["D",0,14,"seal","C"]],gates:[[1,7,"A"],[0,11,"B"]],finish:"CD",top:1,reverse:true,lift:true},
  {name:"Lantern from the East",note:"Start with the near lever, but use the far tablet to keep the route open.",panels:[["A",1,6,"toggle"],["B",0,4],["C",0,12,"seal","AB"],["D",1,14,"seal","Ca"]],gates:[[0,8,"A"],[1,9,"B"]],finish:"CD",starts:[2,4],relic:[0,10]},
  {name:"Moonlight Handoff",note:"The two plates are safe to stand on for as long as your partner needs.",panels:[["A",0,5,"hold"],["B",1,10],["C",1,12,"hold"],["D",0,13,"seal","BC"]],gates:[[1,7,"A"],[0,9,"B"]],finish:"BD",reverse:true},
  {name:"The Glass Screen",note:"Look through the glass. Follow the matching letters to see which lever opens each shutter.",panels:[["A",0,5],["B",1,4,"toggle"],["C",1,12,"seal","AB"],["D",0,14,"seal","Cb"]],gates:[[1,8,"A"],[0,9,"B"]],finish:"CD",low:true,relic:[1,14]},
  {name:"The Long Way Back",note:"A seal behind the starting point becomes useful after the far plate is pressed.",panels:[["A",1,3,"hold"],["B",0,12],["C",1,12,"seal","B"],["D",0,3,"seal","C"]],gates:[[0,10,"A|B"],[1,9,"B"]],finish:"BCD",top:1,starts:[6,5],reverse:true,relic:[0,5]},
  {name:"Two Keys, One Shutter",note:"A shutter with two symbols only opens when both conditions are met.",panels:[["A",0,4],["B",1,4],["C",0,12,"seal","AB"],["D",1,13,"seal","C"]],gates:[[0,8,"AB"],[1,9,"AC"]],finish:"CD",low:true},
  {name:"The Split Causeway",note:"Use the two levers and cross while the matching route is open. The seals remember progress.",panels:[["A",0,4,"toggle"],["B",1,4,"toggle"],["C",1,12,"seal","AB"],["D",0,13,"seal","Cb"]],gates:[[1,7,"A"],[0,9,"B"],[0,12,"C"]],finish:"CD",reverse:true,relic:[0,15],lift:true},
  {name:"Under the Watermarks",note:"Open the stone sluice for Milo’s route, then close it to power the far seal.",panels:[["A",0,4,"toggle"],["B",1,11,"seal","A"],["C",0,12,"seal","Ba"],["D",1,4,"seal","C"]],gates:[[1,8,"A"],[0,8,"B"]],finish:"BCD",top:1,relic:[1,14]},
  {name:"Counterflow",note:"When the first shutter closes, the far seal stays lit. Look for the symbol that opens the return route.",panels:[["A",1,4,"toggle"],["B",0,12,"seal","A"],["C",0,5,"seal","Ba"],["D",1,13,"seal","C"]],gates:[[0,8,"A|B"],[1,9,"C"]],finish:"CD",reverse:true},
  {name:"The Lantern Ledger",note:"The far seal needs the Sun on and the Moon off. You may change either lever as often as needed.",panels:[["A",0,3,"toggle"],["B",1,5,"toggle"],["C",0,11,"seal","AB"],["D",1,13,"seal","ACb"]],gates:[[0,7,"B"],[1,9,"C"]],finish:"CD",starts:[5,3],relic:[0,15]},
  {name:"Weights on Both Banks",note:"Milo parks the heavy stone first. Then trade who is holding the route open.",panels:[["A",0,4,"hold"],["B",1,11,"seal","AH"],["C",1,13,"hold","B"],["D",0,12,"seal","BC"],["E",1,15,"seal","D"]],gates:[[1,8,"A|B"],[0,9,"B"]],finish:"DE",reverse:true,counter:true,starts:[2,5]},
  {name:"The Lock That Remembers",note:"A lit seal remembers its state; a lever doesn’t. Which shutters can stay open permanently?",panels:[["A",1,5,"toggle"],["B",0,11,"seal","A"],["C",1,11,"seal","B"],["D",0,3,"seal","Ca"],["E",1,14,"seal","D"]],gates:[[0,8,"A|B"],[1,8,"B"]],finish:"DE",starts:[5,3],low:true,lift:true},
  {name:"A Choice of Routes",note:"The lower shutter accepts either lever, but the final pair of seals asks for different combinations.",panels:[["A",0,4,"toggle"],["B",1,4,"toggle"],["C",1,12,"seal","Ab"],["D",0,12,"seal","aBC"]],gates:[[1,8,"A|B|C"],[0,8,"B"]],finish:"CD",top:1,reverse:true},
  {name:"Watchkeeper’s Rest",note:"The Temple is still. Use the reversible lever to direct the watch doors; there is no patrol to race.",panels:[["A",0,5,"toggle"],["B",1,10,"seal","A"],["C",1,14,"seal","Ba"],["D",0,12,"seal","C"],["E",1,3,"seal","D"]],gates:[[1,8,"A|B"],[0,9,"C"]],finish:"CDE",relic:[0,15]},
  {name:"The Remote Release",note:"Toto can release Milo’s route, but Milo must walk back to the first controls afterward.",panels:[["A",1,5,"toggle"],["B",0,10,"seal","A"],["C",0,14,"seal","Ba"],["D",1,3,"seal","C"],["E",1,13,"seal","D"]],gates:[[0,7,"A|B"],[1,9,"D"]],finish:"CE",reverse:true,starts:[3,6]},
  {name:"The Four Hands Trial",note:"The far plate powers the upper seal. One explorer must go back for the final release.",panels:[["A",0,4,"hold"],["B",1,10,"seal","A"],["C",1,12,"hold","B"],["D",0,12,"seal","C"],["E",0,3,"seal","D"],["F",1,15,"seal","E"]],gates:[[1,7,"A|B"],[0,8,"B"]],finish:"DEF",top:1,starts:[5,3]},
  {name:"Sun, Moon, and Shadow",note:"One chamber wants both levers on, another wants both off. Light the seals in an order that lets both explorers leave.",panels:[["A",0,4,"toggle"],["B",1,4,"toggle"],["C",0,12,"seal","AB"],["D",1,11,"seal","abC"],["E",0,15,"seal","D"]],gates:[[0,8,"B|C"],[1,8,"C"]],finish:"CDE",reverse:true,top:1,lift:true},
  {name:"The Vault Antechamber",note:"Leave the heavy stone in its socket. Next, before Toto leaves the plate, latch a way back.",panels:[["A",0,4,"hold"],["B",1,11,"seal","AH"],["C",0,10,"toggle","B"],["D",1,4,"seal","C"],["E",1,15,"seal","cD"],["F",0,14,"seal","E"]],gates:[[1,8,"A|B"],[0,7,"B"],[0,12,"E"]],finish:"DEF",starts:[5,6],counter:true},
  {name:"The Sunstone Vault",note:"Every mechanism stays where you leave it. Plan the handoffs, let both heroes rejoin, and open the chest together.",panels:[["A",0,4,"toggle"],["B",1,5,"toggle"],["C",1,11,"seal","AB"],["D",0,12,"seal","Cb"],["E",1,14,"seal","Da"],["F",0,6,"seal","E"],["G",0,15,"seal","F"]],gates:[[1,8,"A|C"],[0,9,"C"],[1,13,"D"]],finish:"DEFG",top:1,reverse:true,relic:[1,15],lift:true},
];

export const expeditionIds = rooms.map((_,i)=>i+1);
export const expeditionId=(value:string|null)=>expeditionIds.find(id=>String(id)===value)??1;
const palette = ["#f2cc76","#b8e3a3","#9ddcd3","#ffbf8e","#d6c4fa","#f7d786"];
const mirror=(x:number,reversed:boolean)=>reversed?20-x:x;
const join=17;
export const expeditions:readonly Expedition[]=rooms.map((s,index)=>{
  const opening=[entranceLevel,sunlitLevel,totemLevel,galleryLevel,canopyLevel,vaultLevel][index];
  if(opening)return {opening:(index+1) as OpeningId,level:opening,note:opening.hint,
    panels:[],gates:[],finish:"",top:0,reverse:false,shelf:5,lift:false,counter:false,
    accent:palette[index],palette:["#675a40","#887855","#57523d"],first:0,intro:opening.hint,
    goals:["Find your route","Help your partner","Claim together"],
    hints:[opening.hint,opening.hint,opening.hint]};
  const reverse=!!s.reverse,shelf=s.low?3:4,top=s.top??0;
  const H = (lane:0|1)=> lane===0?shelf:8;
  const hero = (lane:0|1)=> (lane===0?top:1-top) as Who;
  const pos=(x:number)=>mirror(x,reverse);
  const panels=s.panels.map(([key,lane,col,mode="seal",needs=""])=>({key,owner:hero(lane),x:pos(col),floor:H(lane),mode,needs}));
  const gates=(s.gates??[]).map(([lane,col,needs],i)=>({id:"path-"+i,needs,lane,x:pos(col)}));
  gates.push({id:"reunion",needs:s.finish,lane:0,x:pos(join-1)});
  gates.push({id:"treasure",needs:s.finish,lane:1,x:pos(join-1)});
  const spawn=([x,y]:[number,number]):[number,number]=>[pos(x),y-1];
  const [upper,lower]=s.starts??[2,2];
  const spawns=top===0?{small:spawn([upper,shelf]),big:spawn([lower,8])}:{small:spawn([lower,8]),big:spawn([upper,shelf])};
  const [relicLane,relicCol]=s.relic??[1,15];
  const level:LevelDef={
    id:"JT"+String(index+1).padStart(2,"0"), name:s.name, spawns,
    tiles:Array.from({length:10},(_,y)=>Array.from({length:21},(_,x)=>{
      if(y>=8)return "#";
      if(y!==shelf||(pos(x)>=join&&(!s.lift||pos(x)<19)))return ".";
      return index===8&&pos(x)>=10&&pos(x)<=13?"%":"#";
    }).join("")),
    doors:gates.map(g=>({id:g.id,x:g.x,y:g.lane===0?0:shelf+1,h:g.lane===0?shelf:7-shelf})),
    ...(s.counter?{boxes:[{x:reverse?18:1,y:6,big:true}]}:{}),
    ...(s.lift?{lifts:[{id:"relay-lift",x:reverse?2:17,y:8,w:2,y2:shelf}]}:{}),
    exit:{x:reverse?0:17,y:s.lift?shelf-3:5,w:4,h:3},
    stars:[{x:pos(relicCol),y:H(relicLane)-1}],hint:s.note,solve:[],
  };
  return {level,note:s.note,panels,gates,finish:s.finish,top,reverse,shelf,lift:!!s.lift,counter:!!s.counter,
    accent:palette[Math.floor(index/4)],palette:["#675a40","#887855","#57523d"] as const,
    intro:s.note,first:top,goals:["Read the seals","Open the way","Claim together"],hints:[s.note,s.note,s.note]};
});

export const condition=(test:string,flags:ReadonlySet<string>)=>!test||test.split("|").some(group=>
  [...group].every(key=>flags.has(key.toUpperCase())===(key===key.toUpperCase())));
export const panelLabel=(value:string)=>[...value].map(c=>c==="|"?" / ":c===c.toLowerCase()?"−"+c.toUpperCase():c).join(" ");
export const onPanel=(hero:CharState,p:RoomPanel)=>hero.who===p.owner&&hero.grounded&&
  hero.y+hero.h===p.floor*TILE&&Math.abs(hero.x+hero.w/2-(p.x+.5)*TILE)<=19;

export class TempleRelay {
  private latches=new Set<string>();
  readonly flags=new Set<string>();
  feedback="";
  constructor(readonly map:Expedition){}
  settle(heroes:readonly CharState[],stoneParked=false){
    this.flags.clear();
    for(const key of this.latches)this.flags.add(key);
    if(stoneParked)this.flags.add("H");
    for(const p of this.map.panels)if(p.mode==="hold"&&condition(p.needs,this.flags)&&onPanel(heroes[p.owner],p))this.flags.add(p.key);
  }
  act(hero:CharState){
    const p=this.map.panels.filter(p=>p.mode!=="hold"&&onPanel(hero,p))
      .sort((a,b)=>Math.abs(hero.x+hero.w/2-(a.x+.5)*TILE)-Math.abs(hero.x+hero.w/2-(b.x+.5)*TILE))[0];
    if(!p)return false;
    if(!condition(p.needs,this.flags)){this.feedback=p.key+" needs "+panelLabel(p.needs);return false;}
    if(p.mode==="toggle"&&this.latches.has(p.key))this.latches.delete(p.key);else this.latches.add(p.key);
    this.feedback=p.key+(this.latches.has(p.key)?" is lit":" is off");
    return true;
  }
  gate(id:string){
    const gate=this.map.gates.find(g=>g.id===id);
    return !!gate&&condition(gate.needs,this.flags);
  }
  get complete(){return condition(this.map.finish,this.flags);}
}
