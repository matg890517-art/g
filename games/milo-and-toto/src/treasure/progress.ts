import { launchRoomIds, type RoomId } from "./room";

export type CampaignProgress={cleared:RoomId[];relics:RoomId[]};
const launch= new Set<number>(launchRoomIds);
const roomList=(value:unknown):RoomId[]=>Array.isArray(value)?
  [...new Set(value.filter((id):id is RoomId=>typeof id==="number"&&launch.has(id)))].sort((a,b)=>a-b):[];

export function mergeCampaignProgress(...records:unknown[]):CampaignProgress{
  const cleared:RoomId[]=[], relics:RoomId[]=[];
  for(const r of records){
    if(!r||typeof r!=="object")continue;
    if("cleared" in r)cleared.push(...roomList(r.cleared));
    if("relics" in r)relics.push(...roomList(r.relics));
  }
  return {cleared:roomList([...cleared,...relics]),relics:roomList(relics)};
}
