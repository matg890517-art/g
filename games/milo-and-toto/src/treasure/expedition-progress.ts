import { plannedRoomNames } from "./chapter-plan";
export type ExpeditionProgress={schema:2;cleared:number[];relics:number[];retired:{cleared:number[];relics:number[]}};
export function mergeExpeditionProgress(...records:unknown[]):ExpeditionProgress{
 const cleared=new Set<number>(),relics=new Set<number>(),old=new Set<number>(),oldRelics=new Set<number>();
 const list=(v:unknown):number[]=>Array.isArray(v)?v.filter(id=>Number.isInteger(id)&&id>0&&id<=plannedRoomNames.length):[];
 for(const raw of records)if(raw&&typeof raw==="object"){
  const r=raw as {schema?:number;cleared?:unknown;relics?:unknown;retired?:{cleared?:unknown;relics?:unknown}};
  for(const id of list(r.retired?.cleared))old.add(id);
  for(const id of list(r.retired?.relics)){old.add(id);oldRelics.add(id);}
  for(const id of list(r.cleared))(r.schema===2||id<=6?cleared:old).add(id);
  for(const id of list(r.relics)){
   if(r.schema===2||id<=6){relics.add(id);cleared.add(id);}
   else{oldRelics.add(id);old.add(id);}
  }
 }
 const order=(s:Set<number>)=>[...s].sort((a,b)=>a-b);
 return {schema:2,cleared:order(cleared),relics:order(relics),retired:{cleared:order(old),relics:order(oldRelics)}};
}
