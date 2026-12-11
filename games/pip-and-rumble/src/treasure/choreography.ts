import type { CharState } from "../sim/types";

export type Pose = "idle"|"contact"|"passing"|"reverse"|"action"|"leap"|"land"|"cheer";
export type Sample = { pose:Pose; x:number; y:number; lean:number; sx:number; sy:number };

export const poses: readonly Pose[]=["idle","contact","passing","reverse","action","leap","land","cheer"];
export const sceneSeconds={intro:2.65,outro:2.10} as const;
export const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export const smooth=(x:number)=>{const a=clamp(x);return a*a*(3-2*a);};
const state=():Motion=>({x:0,distance:0,grounded:true,age:0,land:0,brace:0,ready:false});
type Motion={x:number;distance:number;grounded:boolean;age:number;land:number;brace:number;ready:boolean};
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
    if(!big&&low)return {...neutral,pose:"action",sx:reduced?1:1+.035*Math.sin(m.distance*.46)};
    if(c.pushing&&big&&c.grounded)return {...neutral,pose:m.brace<3?"land":"action",x:Math.min(m.brace,5)*.8,sy:.97,lean:reduced?0:Math.sin(m.age*.45)*.035};
    if(!c.grounded){
      if(c.vy < -95)return {...neutral,pose:"leap",lean:.09,sy:1.035};
      return {...neutral,pose:c.vy>120?"land":"leap",lean:-.065};
    }
    if(m.land>0){
      const squash=m.land/(big?10:8);
      return {...neutral,pose:"land",sy:1-.13*squash,sx:1+.075*squash};
    }
    if(Math.abs(c.vx)>10)return {...neutral,pose:stridePose(m.distance/(big?49:39)),lean:.036};
    const breath=reduced?0:Math.sin(t*(big?2.8:4.1)+c.who);
    return {...neutral,sy:1+breath*.018,sx:1-breath*.01};
  }
}

function stridePose(cycle:number):Pose{
  const phase=cycle%1;
  return phase<.25?"contact":phase<.5?"passing":phase<.75?"reverse":"passing";
}
