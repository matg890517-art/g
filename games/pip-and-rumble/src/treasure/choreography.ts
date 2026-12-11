import type { CharState } from "../sim/types";

export type Pose = "idle"|"contact"|"passing"|"reverse"|"recover"|"action"|"action-step"|"leap"|"apex"|"drop"|"land"|"cheer";
export type Sample = { pose:Pose; x:number; y:number; lean:number; sx:number; sy:number };

export const poses: readonly Pose[]=["idle","contact","passing","reverse","recover","action","action-step","leap","apex","drop","land","cheer"];
export const sceneSeconds={intro:2.65,outro:2.10} as const;
export const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export const smooth=(x:number)=>{const a=clamp(x);return a*a*(3-2*a);};
const state=():Motion=>({x:0,distance:0,grounded:true,age:0,land:0,brace:0,pace:0,ready:false});
type Motion={x:number;distance:number;grounded:boolean;age:number;land:number;brace:number;pace:number;ready:boolean};
export class Choreography {
  private track=[state(),state()];
  reset(){this.track=[state(),state()];}
  tick(chars:readonly CharState[]){
    for(const c of chars){
      const m=this.track[c.who], delta=m.ready? Math.abs(c.x-m.x):0;
      const roll=c.who===1?49:39;
      if(c.grounded && delta>.08)m.distance=(m.distance+delta)%roll;
      if(c.grounded&&!m.grounded)m.land= c.who===1?10:8;
      else m.land=Math.max(0,m.land-1);
      m.brace=c.pushing?Math.min(8,m.brace+1):0;
      const speed=Math.min(1,delta/(c.who===1?1.9:2.45));
      m.pace+=.22*(speed-m.pace);
      m.age++;m.grounded=c.grounded;m.x=c.x;m.ready=true;
    }
  }
  sample(c:CharState,t:number,phase:"intro"|"play"|"outro"|"win",low:boolean,reduced:boolean):Sample{
    const big=c.who===1,m=this.track[c.who];
    const neutral:Sample={pose:"idle",x:0,y:0,lean:0,sx:1,sy:1};
    if(phase==="outro"||phase==="win"){
      const beat=phase==="win"?2:t;
      if(beat<.24)return {...neutral,pose:"land",sy:.92,sx:1.04};
      const hop=reduced?0:Math.sin(Math.PI*clamp((beat-.24)/(big?.54:.72)))*(big?9:15);
      return {...neutral,pose:"cheer",y:hop?-hop:0,lean:reduced?0:Math.sin(beat*9)*.025};
    }
    if(phase==="intro"){
      if(reduced)return neutral;
      const step=smooth((t-(big?.15:.35))/1.20);
      if(step>0 && step<1)return {...neutral,pose:stridePose(step*(big?1.85:2.8)),x:(step-1)*(big?54:65),y:-Math.sin(step*Math.PI)*2,lean:.045};
      const react=clamp((t-1.43)/(big?.64:.54));
      return {...neutral,pose:react>0&&react<1?(big?"action":"leap"):"idle",x:(step-1)*(big?54:65),y:big?0:-8*Math.sin(react*Math.PI)};
    }
    if(!big&&low){
      const moving=Math.abs(c.vx)>8;
      const crawl=m.distance/39*Math.PI*4;
      const alt=moving&&Math.sin(crawl)<0;
      return {...neutral,pose:alt?"action-step":"action",sy:reduced?1:.97-.025*m.pace*Math.cos(crawl)};
    }
    if(c.pushing&&big&&c.grounded){
      if(m.brace<3)return {...neutral,pose:"land",sx:1.035,sy:.935};
      const loaded=Math.sin(m.distance/49*Math.PI*4);
      const step=c.vx!==0&&m.pace>.12&&loaded<-.24;
      return {...neutral,pose:step?"action-step":"action",x:Math.min(m.brace,5)*.75,
        sy:.99-.03*m.pace*loaded,lean:reduced?0:.02*m.pace*loaded};
    }
    if(!c.grounded){
      if(c.vy < -95)return {...neutral,pose:"leap",lean:.08,sy:1.035};
      if(c.vy < 70)return {...neutral,pose:"apex",lean:.015,sy:.99};
      return {...neutral,pose:"drop",lean:-.045,sy:1.025};
    }
    if(m.land>0){
      const squash=m.land/(big?10:8);
      return {...neutral,pose:"land",sy:1-.13*squash,sx:1+.075*squash};
    }
    if(Math.abs(c.vx)>10){
      const phase=m.distance/(big?49:39), lift=Math.sin(phase*2*Math.PI)**2;
      const settle=Math.min(1,m.pace*1.6);
      return {...neutral,pose:stridePose(phase),y:reduced?0:-lift*(big?1.2:2.2)*settle,
        sx:1+.022*(1-lift)*settle,sy:1-.027*(1-lift)*settle,lean:.025+.025*m.pace};
    }
    const breath=reduced?0:Math.sin(t*(big?2.8:4.1)+c.who);
    return {...neutral,sy:1+breath*.018,sx:1-breath*.01};
  }
}

function stridePose(cycle:number):Pose{
  const phase=cycle%1;
  return phase<.25?"contact":phase<.5?"passing":phase<.75?"reverse":"recover";
}
