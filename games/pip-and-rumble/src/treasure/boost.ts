import type { BoostState } from "../sim/types";

// 24 shared authored beats, played at 20 poses/s over the 60 Hz simulation.
export const BOOST = { ticks:72, attach:21, rise:27, hold:42, reach:51, release:57, land:66, returnStep:2 } as const;
export type BoostSite={stand:number; edge:number; top:number; face:1|-1};
export const templeBoost:BoostSite={stand:272,edge:320,top:160,face:1};
type Point={x:number;y:number};
const curve=(n:number)=>{const x=Math.max(0,Math.min(1,n));return x*x*(3-2*x);};
const blend=(a:number,b:number,p:number)=>a+(b-a)*p;
export function grip(site:BoostSite,state:BoostState):Point{
  const n=state.tick, handX=state.miloX+state.face*36;
  const rise=curve((n-BOOST.rise)/(BOOST.hold-BOOST.rise));
  const recover=curve((n-BOOST.release)/(BOOST.ticks-BOOST.release));
  return {x:handX-state.face*4*rise+state.face*3*recover,
    y:blend(state.floor-24,site.top+17,rise)+recover*(state.floor-30-(site.top+17))};
}

export function totoTrack(site:BoostSite,state:BoostState):Point{
  const n=state.tick, hand=grip(site,state);
  if(n<BOOST.attach){
    const p=curve((n-8)/(BOOST.attach-8));
    return {x:blend(state.startX,hand.x,p),y:blend(state.floor,hand.y,p)};
  }
  if(n<=BOOST.release)return hand;
  // Toto's hands have reached the lip. Climb above it before moving the feet over the tile.
  const pull=curve((n-BOOST.release)/5),cross=curve((n-(BOOST.release+5))/(BOOST.land-BOOST.release-5));
  const target=site.edge+site.face*16, lift=site.top+17;
  return {x:blend(state.miloX+state.face*32,target,cross),y:blend(lift,site.top,pull)};
}

export const boostLabel=(s:BoostState)=>s.returning?"Safe lowering":
  s.tick<BOOST.attach?"Prepare":s.tick<BOOST.rise?"Hands attached":s.tick<BOOST.hold?"Lift":
  s.tick<BOOST.reach?"Hold":s.tick<BOOST.release?"Reach ledge":s.tick<BOOST.land?"Climb":"Recover";
