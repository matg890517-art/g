import { expeditionIds } from "./expedition";
export type ExpeditionProgress={cleared:number[];relics:number[]};
export function mergeExpeditionProgress(...records:unknown[]):ExpeditionProgress{
  const cleared=new Set<number>(),relics=new Set<number>();
  const list=(value:unknown):number[]=>Array.isArray(value)?value.filter(id=>expeditionIds.includes(id)):[];
  for(const record of records)if(record&&typeof record==="object"){
    if("cleared" in record)for(const id of list(record.cleared))cleared.add(id);
    if("relics" in record)for(const id of list(record.relics)){relics.add(id);cleared.add(id);}
  }
  return {cleared:[...cleared].sort((a,b)=>a-b),relics:[...relics].sort((a,b)=>a-b)};
}
