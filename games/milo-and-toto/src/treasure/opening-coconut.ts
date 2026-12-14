import type { CharState } from "../sim/types";
import { rectHit, type World } from "../sim/world";

type Point={x:number;y:number};
type Phase="windup"|"flight"|"impact";
type Flight={from:Point;to:Point;targeted:boolean};
export type CoconutEvent="release"|"impact"|"switch";
export type CoconutPose=Point&{
  phase:Phase;
  angle:number;
  scaleX:number;
  scaleY:number;
  progress:number;
  face:1|-1;
  targeted:boolean;
  flash:number;
};

const WINDUP=10, FLIGHT=33, IMPACT=9, COOLDOWN=8;
const radius=4;
const midpoint=(t:CharState)=>t.x+t.w/2;
const feet=(t:CharState)=>t.y+t.h;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const arc=(f:Flight,t:number):Point=>({
  x:f.from.x+(f.to.x-f.from.x)*t,
  y:f.from.y+(f.to.y-f.from.y)*t-Math.sin(t*Math.PI)*(f.targeted?22:28),
});

/** Single fixed-tick projectile. The switch is raised only after physical contact. */
export class OpeningCoconut {
  pose?:CoconutPose;
  private tick=0;
  private cooldown=0;
  private target?:Point;
  private began?:Point;
  private flight?:Flight;
  private airAim=false;

  start(toto:CharState,target?:Point,airAim=false):boolean {
    if(this.pose||this.cooldown||(!toto.grounded&&!airAim))return false;
    this.airAim=airAim;
    this.tick=0;
    this.target=target;
    this.began={x:midpoint(toto),y:feet(toto)};
    this.flight=undefined;
    const face:1|-1=target?(target.x<midpoint(toto)?-1:1):toto.face;
    this.pose={phase:"windup",x:midpoint(toto)-face*5,y:toto.y+12,angle:0,
      scaleX:1,scaleY:1,progress:0,face,targeted:!!target,flash:0};
    return true;
  }

  cancelWindup() {
    if(this.pose?.phase==="windup"){
      this.pose=undefined;this.target=undefined;this.began=undefined;this.cooldown=COOLDOWN;
    }
  }

  step(toto:CharState,room:World,contact?:(point:Point)=>boolean):CoconutEvent|undefined {
    const p=this.pose;
    if(!p){if(this.cooldown>0)this.cooldown--;return;}
    if(p.phase==="windup"){
      const q=++this.tick/WINDUP, pull=Math.sin(q*Math.PI/2);
      p.x=midpoint(toto)-p.face*(5+7*pull);
      p.y=toto.y+12-3*pull;
      p.angle=-p.face*.85*pull;
      p.scaleX=1+.1*pull;p.scaleY=1-.12*pull;p.progress=q;
      if(this.tick<WINDUP)return;
      // Keep the marker forgiving, but don't aim at the old switch if Toto has
      // already jumped away or changed floors during the wind-up.
      const aimed=this.target&&(this.airAim||this.began&&Math.abs(this.began.x-midpoint(toto))<=24
        &&Math.abs(this.began.y-feet(toto))<=2)?this.target:undefined;
      p.targeted=!!aimed;
      const from={x:midpoint(toto)+p.face*4,y:toto.y+12};
      const to=aimed??{x:from.x+p.face*112,y:feet(toto)+radius};
      this.flight={from,to,targeted:!!aimed};
      this.tick=0;p.phase="flight";Object.assign(p,from,{angle:0,scaleX:1,scaleY:1,progress:0});
      if(this.blocked(from,room))return this.hit(from,false);
      return "release";
    }

    if(p.phase==="flight"){
      const f=this.flight!,start=this.tick/FLIGHT,end=++this.tick/FLIGHT;
      const to=arc(f,end);
      const n=Math.max(1,Math.ceil(Math.hypot(to.x-p.x,to.y-p.y)/2));
      let last:Point={x:p.x,y:p.y};
      for(let i=1;i<=n;i++){
        const point=arc(f,start+(end-start)*i/n);
        if(this.blocked(point,room))return this.hit(last,false);
        if(contact?.(point))return this.hit(point,true);
        last=point;
      }
      const stretch=Math.sin(end*Math.PI)*.13;
      Object.assign(p,to,{angle:p.face*end*Math.PI*4,scaleX:1+stretch,scaleY:1-stretch,progress:end});
      if(this.tick>=FLIGHT)return this.hit(to,f.targeted);
      return;
    }

    const q=clamp(++this.tick/IMPACT);
    if(this.tick>=IMPACT){
      this.pose=undefined;this.flight=undefined;this.target=undefined;this.began=undefined;
      this.cooldown=COOLDOWN;
      return;
    }
    p.progress=q;p.flash=1-q;p.scaleX=1.36-.56*q;p.scaleY=.60+.20*q;
  }

  private blocked(p:Point,room:World) {
    const x=Math.floor(p.x)-radius,y=Math.floor(p.y)-radius,d=radius*2;
    return y>=room.H||room.solidIn(x,y,d,d)
      ||room.s.boxes.some(b=>!b.gone&&rectHit(x,y,d,d,b.x,b.y,b.w,b.h));
  }

  private hit(at:Point,aimed:boolean):CoconutEvent {
    this.tick=0;
    Object.assign(this.pose!,at,{phase:"impact",progress:0,flash:1,scaleX:1.36,scaleY:.60});
    return aimed?"switch":"impact";
  }
}
