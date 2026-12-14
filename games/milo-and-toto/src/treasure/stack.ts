import type { CharState, Who } from "../sim/types";

export type StackContact={top:Who;base:Who;offset:number;speed:number};
export function stackPair(chars:readonly CharState[]):StackContact|undefined{
  if(chars.length!==2)return;
  for(const top of chars){
    const base=chars.find(c=>c.who!==top.who);
    if(!base||!top.grounded||top.y+top.h!==base.y||top.x>=base.x+base.w||top.x+top.w<=base.x)continue;
    return {top:top.who,base:base.who,offset:(top.x+top.w/2)-(base.x+base.w/2),speed:base.vx};
  }
}
