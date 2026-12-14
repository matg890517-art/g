import { TILE, type CharState, type LevelDef, type Who } from "../sim/types";

import { entranceLevel } from "./opening-entrance";
import { sunlitLevel } from "./opening-sunlit";
import { totemLevel } from "./opening-totem";
import { overgrownLevel } from "./opening-bridge";
import { gatehouseLevel } from "./opening-gatehouse";
import { archwayLevel } from "./opening-archway";
import type { TraversalId } from "./opening";
import { templeRoutes, type Route } from "./temple-routes";

type Mode = "seal" | "toggle" | "hold";
export type RoomPanel = { key:string; owner:Who; x:number; floor:number; mode:Mode; needs:string };
export type RoomGate = { id:string; needs:string; lane:0|1; x:number };
export type Expedition = {
  opening?:TraversalId; route?:Route;
  level:LevelDef; note:string; panels:RoomPanel[]; gates:RoomGate[]; finish:string;
  top:Who; reverse:boolean; shelf:number; lift:boolean; counter:boolean; accent:string; palette:readonly [string,string,string]; intro:string;
  first:Who; goals:readonly [string,string,string]; hints:readonly [string,string,string];
};

const originals=[entranceLevel,sunlitLevel,totemLevel,overgrownLevel,gatehouseLevel,archwayLevel];
const levels=[...originals,...templeRoutes.map(r=>r.level)];
export const expeditionIds=levels.map((_,i)=>i+1);
export const expeditionId=(value:string|null)=>expeditionIds.find(id=>String(id)===value)??1;
const palette=["#f2cc76","#b8e3a3","#9ddcd3","#ffbf8e","#d6c4fa","#f7d786"];
export const expeditions:readonly Expedition[]=levels.map((level,index)=>({
  opening:(index+1) as TraversalId,route:templeRoutes[index-originals.length],
  level,note:level.hint,panels:[],gates:[],finish:"",top:0,reverse:false,shelf:5,lift:false,counter:false,
  accent:palette[index<6?index:Math.floor(index/4)],palette:["#675a40","#887855","#57523d"],first:0,intro:level.hint,
  goals:["Find your route","Help your partner","Claim together"],hints:[level.hint,level.hint,level.hint],
}));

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
