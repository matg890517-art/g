import type { BoostState, CharState, WorldState } from "../sim/types";
import { T } from "../sim/world";
import { stackPair, type StackContact } from "./stack";
import { BOOST } from "./boost";
import type { ClipId } from "./motion-clips";

export type Pose = "idle"|"contact"|"passing"|"reverse"|"recover"|"action"|"action-step"|"leap"|"apex"|"drop"|"land"|"cheer"|"stack-brace"|"stack-carry"|"stack-balance"|"stack-catch"|"stack-steady"|"stack-reach";
export type Sample = { pose:Pose; x:number; y:number; lean:number; sx:number; sy:number; clip?:ClipId; facing?:1|-1; totoPushStep?:number; opacity?:number };
export type MotionContext={activeCarry?:boolean;stationaryHold?:boolean;coconutToss?:{face:1|-1;winding:boolean;progress:number};wallBrace?:{dir:1|-1;ticks:number};celebrate?:{pose:Pose; hop:number;rig:boolean};exitWait?:1|-1; duoExit?:{dx:number;face:1|-1};edge?:boolean; loaded?:boolean; onPartner?:boolean; stack?:StackContact; stackY?:number; partnerContact?:WorldState["partnerContact"]; boost?:BoostState; kick?:"door"|"box"|"guardian"; caught?:boolean; lift?:boolean; pushSmall?:boolean; plate?:"light"|"heavy"; totoPlate?:{index:number; towardMilo:1|-1}};

export const poses: readonly Pose[]=["idle","contact","passing","reverse","recover","action","action-step","leap","apex","drop","land","cheer"];
export const sceneSeconds={intro:2.65,outro:2.10} as const;
export const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export const smooth=(x:number)=>{const a=clamp(x);return a*a*(3-2*a);};
// Indexed by the same tick as the door, stone and guardian contact event.
const kickKeys=[
  {at:0, x:0, lean:0, sy:1, kneeX:11,kneeY:-11,footX:11,footY:-4},
  {at:3, x:-1,lean:-.19,sy:.95,kneeX:16,kneeY:-24,footX:10,footY:-13},
  {at:T.kickHitFrame,x:0,lean:-.13,sy:1,kneeX:23,kneeY:-19,footX:39,footY:-19},
  {at:T.kickHitFrame+1,x:0,lean:-.11,sy:1,kneeX:23,kneeY:-18,footX:39,footY:-17},
  {at:10,x:0,lean:-.08,sy:.98,kneeX:18,kneeY:-20,footX:18,footY:-12},
  {at:T.kickFrames-2,x:0,lean:0,sy:1,kneeX:12,kneeY:-12,footX:12,footY:-4},
] as const;
export const kickElapsed=(remaining:number)=>T.kickFrames-remaining-1;
export function kickKeyframe(tick:number){
  const i=kickKeys.findIndex(k=>k.at>=tick);
  if(i<=0)return i===0?kickKeys[0]:kickKeys[kickKeys.length-1];
  const a=kickKeys[i-1],b=kickKeys[i],q=smooth((tick-a.at)/(b.at-a.at));
  const blend=(key:Exclude<keyof typeof a,"at">)=>a[key]+(b[key]-a[key])*q;
  return {x:blend("x"),lean:blend("lean"),sy:blend("sy"),kneeX:blend("kneeX"),kneeY:blend("kneeY"),footX:blend("footX"),footY:blend("footY")};
}
const state=():Motion=>({x:0,distance:0,grounded:true,land:0,brace:0,pace:0,ready:false,
  vx:0,vy:0,face:1,entry:0,entered:false,takeoff:0,idle:0,turn:0,oldFace:1,start:0,brake:0,hard:false,stackTicks:0,unload:0,stackBase:false,heavyRider:false,heavySlip:0,plateIndex:-1,platePlant:0,plateRelease:0,plateJump:false});
type Motion={x:number;distance:number;grounded:boolean;land:number;brace:number;pace:number;ready:boolean;
  vx:number;vy:number;face:1|-1;entry:number;entered:boolean;takeoff:number;idle:number;turn:number;
  oldFace:1|-1;start:number;brake:number;hard:boolean;stackTicks:number;unload:number;stackBase:boolean;heavyRider:boolean;heavySlip:number;
  plateIndex:number;platePlant:number;plateRelease:number;plateJump:boolean};
export class Choreography {
  private track=[state(),state()];
  reset(){this.track=[state(),state()];}
  tick(chars:readonly CharState[],totoPlate?:MotionContext["totoPlate"]){
    const pair=stackPair(chars);
    for(const c of chars){
      const m=this.track[c.who], big=c.who===1, delta=m.ready?Math.abs(c.x-m.x):0;
      const speed=Math.abs(c.vx), previous=Math.abs(m.vx);
      const base=pair?.base===c.who;
      if(!big){
        const index=totoPlate?.index??-1;
        if(index<0&&m.platePlant>=5&&(c.grounded||c.vy<-95)){
          m.plateRelease=7;
          m.plateJump=!c.grounded;
        }else m.plateRelease=Math.max(0,m.plateRelease-1);
        const planted=index>=0&&index===m.plateIndex?m.platePlant:0;
        m.platePlant=index<0?0:speed<36?Math.min(24,planted+1):planted;
        m.plateIndex=index;
        if(index>=0)m.plateRelease=0;
      }
      m.unload=big&&m.stackBase&&!base?10:Math.max(0,m.unload-1);
      const heavyRider=big&&pair?.top===1;
      m.heavySlip=m.heavyRider&&!heavyRider&&!c.grounded&&c.vy>=0?6:c.grounded?0:Math.max(0,m.heavySlip-1);
      m.heavyRider=heavyRider;
      m.stackTicks=pair?m.stackTicks+1:0;
      m.stackBase=base;
      if(c.grounded&&delta>.08)m.distance=(m.distance+delta)%(big?49:39);
      if(c.grounded&&!m.grounded&&m.ready){
        m.hard=m.vy>(big?260:330);
        m.land=m.hard?(big?13:10):(big?8:6);
      }else m.land=Math.max(0,m.land-1);
      m.takeoff=!c.grounded&&m.grounded&&m.ready&&c.vy<-100?4:Math.max(0,m.takeoff-1);
      m.entry=c.inExit&&!m.entered?13:Math.max(0,m.entry-1);
      m.brace=c.pushing?Math.min(8,m.brace+1):0;
      m.pace+=.22*(Math.min(1,delta/(big?1.9:2.45))-m.pace);
      m.idle=c.grounded&&speed<4&&!c.pushing&&!c.inExit?m.idle+1:0;
      if(m.ready&&c.grounded&&c.face!==m.face){m.turn=8;m.oldFace=m.face;}else m.turn=Math.max(0,m.turn-1);
      m.start=c.grounded&&m.grounded&&m.ready&&previous<=5&&speed>5?5:Math.max(0,m.start-1);
      if(c.grounded&&m.grounded&&previous>18&&speed<previous-5&&c.face===m.face&&!c.pushing)m.brake=big?9:7;
      else m.brake=Math.max(0,m.brake-1);
      m.ready=true;m.grounded=c.grounded;m.x=c.x;m.vx=c.vx;m.vy=c.vy;m.face=c.face;m.entered=c.inExit;
    }
  }
  sample(c:CharState,t:number,phase:"intro"|"play"|"outro"|"win",low:boolean,reduced:boolean,context:MotionContext={}):Sample{
    const big=c.who===1,m=this.track[c.who];
    const neutral:Sample={pose:"idle",x:0,y:0,lean:0,sx:1,sy:1,clip:"idle_loop"};
    if(context.celebrate){
      const {pose,hop}=context.celebrate;
      return {...neutral,pose,y:-hop*(big?6:11),clip:"partner_celebrate",sy:pose==="land"?.93:1};
    }
    if(phase==="outro"||phase==="win"){
      const beat=phase==="win"?2:t;
      if(context.duoExit){
        const {dx,face}=context.duoExit;
        if(reduced)return {...neutral,pose:"cheer",clip:"exit_duo"};
        const walk=smooth((beat-.08)/.46), step=walk>0&&walk<1;
        const pose=step?stridePose(walk*1.72):beat>=.55?"cheer":"idle";
        return {...neutral,pose,clip:"exit_duo",x:face*dx*walk,facing:face,
          sy:1};
      }
      if(beat<.24)return {...neutral,pose:"land",sy:.92,sx:1.04,clip:"victory_loop"};
      const hop=reduced?0:Math.sin(Math.PI*clamp((beat-.24)/(big?.54:.72)))*(big?9:15);
      return {...neutral,pose:"cheer",clip:"victory_loop",y:hop?-hop:0,lean:reduced?0:Math.sin(beat*9)*.025};
    }
    if(phase==="intro"){
      if(reduced)return neutral;
      const step=smooth((t-(big?.15:.35))/1.20);
      if(step>0 && step<1)return {...neutral,pose:stridePose(step*(big?1.85:2.8)),x:(step-1)*(big?54:65),y:-Math.sin(step*Math.PI)*2,lean:.045};
      const react=big?0:clamp((t-1.43)/.54);
      return {...neutral,pose:react>0&&react<1?"leap":"idle",x:(step-1)*(big?54:65),y:-8*Math.sin(react*Math.PI)};
    }
    if(context.caught)return {...neutral,clip:"caught_reaction",pose:"land",lean:reduced?0:-.19,sy:.89,sx:1.06};
    if(context.boost){
      const b=context.boost,n=b.tick;
      const clip=b.returning?"hand_boost_cancel":"hand_boost";
      if(big){
        const crouch=smooth(n/16)*(1-smooth((n-BOOST.rise)/15))*.14;
        const lowering=smooth((n-BOOST.release)/15);
        return {...neutral,clip,pose:n<8||n>68?"idle":n<BOOST.rise?"land":"idle",
          sy:1-crouch,lean:reduced?0:.04*(1-lowering),facing:b.face};
      }
      return {...neutral,clip,pose:n<8||n>=BOOST.land?"idle":n<BOOST.attach?"contact":n<BOOST.reach?"apex":"leap",
        lean:reduced?0:n>=BOOST.reach&&n<BOOST.land?.14:0,facing:b.face};
    }
    if(context.coconutToss&&!big){
      const c=context.coconutToss;
      const f=c.progress;
      return {...neutral,clip:"partner_support",facing:c.face,
        pose:c.winding?(f<.45?"stack-brace":"stack-carry"):(f<.22?"action":"contact"),
        lean:reduced?0:c.winding?-.09*f:.11*(1-f),sy:c.winding?1-.09*f:1};
    }
    if(context.stationaryHold){
      return {...neutral,clip:"partner_support",pose:big?"stack-catch":"stack-brace",
        sy:big?1:.95};
    }
    if(context.activeCarry){
      const walk=big&&Math.abs(c.vx)>8;
      return {...neutral,clip:"partner_support",pose:"stack-carry",y:walk&&!reduced?Math.sin(m.distance/11)*1.5:0};
    }
    if(big&&c.kickT&&context.kick){
      const f=kickElapsed(c.kickT),shape=kickKeyframe(f);
      const clip=context.kick==="guardian"?"milo_knockout":context.kick==="door"?"milo_kick_door":"milo_kick_box";
      const pose=f>=T.kickHitFrame&&f<=T.kickHitFrame+1?"action":f>0&&f<T.kickFrames-2?"land":"idle";
      return {...neutral,clip,pose,sx:1,sy:shape.sy,lean:reduced?0:shape.lean,x:shape.x};
    }
    if(c.grounded&&context.partnerContact){
      const {mover,dir,moved}=context.partnerContact;
      if(mover===c.who){
        if(!big){
          // Toto keeps his torso up and his palm at Milo's side. Only the feet cycle.
          // Advance from actual distance, not elapsed time, so a blocked Toto plants.
          const step=moved||m.pace>.07?1+Math.floor(m.distance/39*24)%12:0;
          return {...neutral,pose:"stack-catch",clip:"partner_push",facing:dir,
            lean:reduced?0:.055,totoPushStep:step};
        }
        const stepping=Math.sin(m.distance/8)<0;
        return {...neutral,pose:stepping?"action-step":"action",clip:"partner_push",facing:dir,
          sy:.975,lean:reduced?0:.095};
      }
      if(moved||m.pace>.05){
        return {...neutral,pose:stridePose(m.distance/(big?49:39)),clip:"partner_push",
          lean:reduced?0:-dir*c.face*.06,sy:.985};
      }
    }
    if(c.grounded&&c.pushing&&context.pushSmall){
      const plant=m.brace<3;
      const stride=Math.sin(m.distance/(big?12:8));
      return {...neutral,clip:big?"milo_push_small":"toto_push_small",pose:plant?"land":stride<0&&Math.abs(c.vx)>8?"action-step":"action",
        sy:plant?.945:1-.026*m.pace*(.5+.5*stride),lean:big?.035:.085,x:Math.min(3,m.brace*.4)};
    }
    if(c.grounded&&!low&&!context.stack&&!context.exitWait&&context.wallBrace){
      const {dir,ticks}=context.wallBrace;
      const effort=ticks>=11;
      return {...neutral,pose:effort?"action-step":"action",
        clip:big?"milo_wall_brace":"toto_wall_brace",facing:dir};
    }
    // A grounded plate is a teamwork cue even beneath a low ceiling.
    if(!big&&!context.stack&&!c.inExit&&!c.pushing){
      if(context.totoPlate&&m.platePlant>0&&Math.abs(c.vx)<36){
        const impact=m.platePlant<=7;
        const compression=impact?.065+.115*(1-smooth((m.platePlant-1)/7)):.035;
        return {...neutral,clip:"plate_light_hold",pose:!reduced&&impact?"land":"idle",
          sy:reduced?1:1-compression,sx:reduced?1:1+compression*.38,
          facing:m.platePlant>=12?context.totoPlate.towardMilo:c.face};
      }
      if(!reduced&&m.plateRelease>0&&(m.plateJump?(!c.grounded&&c.vy<-95):c.grounded&&Math.abs(c.vx)>6)){
        const spring=m.plateRelease/7;
        return {...neutral,clip:"plate_light_hold",pose:m.plateJump?"leap":stridePose(m.distance/39),
          sy:1+.075*spring,sx:1-.035*spring,lean:.09*spring};
      }
    }
    if(!big&&low){
      const moving=Math.abs(c.vx)>8;
      const crawl=m.distance/39*Math.PI*4;
      const alt=moving&&Math.sin(crawl)<0;
      return {...neutral,pose:alt?"action-step":"action",clip:"toto_narrow_passage",sy:reduced?1:.97-.025*m.pace*Math.cos(crawl)};
    }
    if(c.pushing&&big&&c.grounded){
      if(m.brace<3)return {...neutral,pose:"land",clip:"milo_push_large",sx:1.035,sy:.935};
      const loaded=Math.sin(m.distance/49*Math.PI*4);
      const step=c.vx!==0&&m.pace>.12&&loaded<-.24;
      return {...neutral,pose:step?"action-step":"action",clip:"milo_push_large",x:Math.min(m.brace,5)*.75,
        sy:.99-.03*m.pace*loaded,lean:reduced?0:.02*m.pace*loaded};
    }
    if(context.stack){
      const pair=context.stack, isBase=pair.base===c.who, heavyTop=pair.top===1;
      const clip=heavyTop?"partner_support_reverse":"partner_support";
      const load=1-smooth((m.stackTicks-1)/6);
      const pace=clamp(Math.abs(pair.speed)/130);
      const sway=reduced?0:Math.sin(t*(heavyTop?9:8));
      const shift= Math.max(-1,Math.min(1,pair.offset/18));
      if(isBase&&!heavyTop){
        const reaching=load>.27||Math.abs(shift)>.38||pace>.42&&sway>.44;
        return {...neutral,clip,pose:reaching?"stack-reach":"stack-steady",
          sy:1-.085*load-.04*pace,lean:reduced?0:c.face*(shift*.062+sway*.018*pace)};
      }
      if(heavyTop){
        if(isBase){
          // Toto does not hoist Milo. While moving, reuse Toto's own footfalls.
          const walking=Math.abs(c.vx)>10;
          return {...neutral,clip,pose:walking?stridePose(m.distance/39):"idle",
            sy:1-.018*load};
        }
        const tipping=smooth((Math.abs(pair.offset)-4)/15);
        const catching=load>.35||tipping>.26;
        return {...neutral,clip,pose:catching?"stack-catch":"stack-balance",
          y:context.stackY??0,sy:1-.038*load,
          lean:reduced?0:-c.face*Math.sign(pair.offset)*.22*tipping};
      }
      const wobble=Math.abs(shift)*.60+pace*.32+load*.45+Math.abs(sway)*.14;
      return {...neutral,clip,pose:wobble>.33?"stack-catch":"stack-balance",
        y:context.stackY??0,sy:1-.044*load,
        lean:reduced?0:c.face*(shift*.145+sway*.065*(.35+pace))};
    }
    if(m.heavySlip&&!c.grounded){
      return {...neutral,pose:"stack-catch",clip:"partner_support_reverse"};
    }
    if(m.unload>0&&c.grounded&&!c.pushing&&Math.abs(c.vx)<18){
      const q=m.unload/10;
      return {...neutral,pose:q>.53?"stack-brace":"stack-carry",sy:1+.035*Math.sin(Math.PI*q)};
    }
    if(!c.grounded){
      if(m.takeoff>0&&c.vy<-95)return {...neutral,pose:m.takeoff>=3?"land":"leap",clip:"jump_anticipate",
        sy:1-.045*m.takeoff/4,lean:.06};
      if(c.vy < -95)return {...neutral,pose:"leap",clip:"jump_rise",lean:.08,sy:1.035};
      if(c.vy < 70)return {...neutral,pose:"apex",clip:"jump_apex",lean:.015,sy:.99};
      return {...neutral,pose:"drop",clip:"jump_fall",lean:-.045,sy:1.025};
    }
    if(m.land>0){
      const q=m.land/(m.hard?(big?13:10):(big?8:6)), amount=m.hard?.15:.065;
      return {...neutral,pose:"land",clip:m.hard?"land_hard":"land_soft",
        sy:1-amount*q,sx:1+amount*.58*q};
    }
    if(context.exitWait&&m.entry===0&&c.grounded&&Math.abs(c.vx)<7){
      const raised=!reduced&&Math.sin(t*5+c.who*.4)>.28;
      return {...neutral,pose:raised?(big?"stack-steady":"stack-catch"):"idle",
        clip:"exit_wait",facing:context.exitWait,lean:raised?.045:0};
    }
    if(m.entry>0){
      const settle=m.entry/13;
      return {...neutral,pose:settle>.45&&Math.abs(c.vx)>9?"passing":"idle",clip:"exit_enter",
        lean:.03*settle,sy:1-.032*settle};
    }
    if(context.lift&&Math.abs(c.vx)<6)return {...neutral,clip:"lift_ride",pose:"idle",sy:.98};
    if(context.plate&&(big||context.plate==="heavy")&&Math.abs(c.vx)<6){
      const heavy=context.plate==="heavy";
      return {...neutral,clip:heavy?"plate_heavy_hold":"plate_light_hold",pose:heavy?"land":"idle",
        sy:heavy?.94:.98};
    }
    if(context.loaded||context.onPartner){
      const sway=reduced?0:Math.sin(t*(big?5.2:8.2)+c.who);
      return {...neutral,pose:context.loaded?"land":"idle",clip:"partner_support",
        lean:sway*(big?.019:.088),y:context.onPartner?2.5:0,sy:context.loaded?.94:1-.023*Math.abs(sway)};
    }
    if(m.turn>0){
      const p=m.turn/8;
      return {...neutral,pose:p>.24?"passing":"contact",clip:"turn_180",
        facing:p>.66?m.oldFace:c.face,sx:reduced?1:1-.18*Math.sin(p*Math.PI),lean:-.035*p};
    }
    if(m.brake>0&&Math.abs(c.vx)<(big?112:140)){
      const p=m.brake/(big?9:7);
      return {...neutral,pose:p>.32?"land":"idle",clip:"brake_stop",
        lean:-.075*p,sy:1-.07*p};
    }
    if(m.start>0&&Math.abs(c.vx)>=5){
      const p=m.start/5;
      return {...neutral,pose:p>.5?"passing":"contact",clip:"move_start",lean:.09*p,sy:1-.053*p};
    }
    if(Math.abs(c.vx)>10){
      const walk=Math.abs(c.vx)<(big?69:85);
      const phase=m.distance/(big?49:39), lift=Math.sin(phase*2*Math.PI)**2;
      const settle=Math.min(1,m.pace*1.6);
      return {...neutral,pose:stridePose(phase),clip:walk?"walk_loop":"run_loop",y:reduced?0:-lift*(walk?.6:big?1.2:2.2)*settle,
        sx:1+.022*(1-lift)*settle,sy:1-.027*(1-lift)*settle,lean:walk?.015:.025+.025*m.pace};
    }
    if(context.edge){
      const sway=reduced?0:Math.sin(t*(big?4.0:5.6));
      return {...neutral,clip:"edge_balance",lean:.07*sway,sy:1-.035*Math.abs(sway)};
    }
    if(!reduced && m.idle>=220){
      const span=(m.idle-220)%330, first=Math.floor((m.idle-220)/330)%2===0;
      if(span<53){
        const p=Math.sin(Math.PI*span/53);
        return {...neutral,clip:first?"idle_fidget_01":"idle_fidget_02",pose:!first&&p>.58?"land":"idle",
          lean:(first?-.055:.033)*p,sy:1-.042*p,sx:1+.024*p};
      }
    }
    const breath=reduced?0:Math.sin(t*(big?2.8:4.1)+c.who);
    return {...neutral,sy:1+breath*.018,sx:1-breath*.01};
  }
}

function stridePose(cycle:number):Pose{
  const phase=cycle%1;
  return phase<.25?"contact":phase<.5?"passing":phase<.75?"reverse":"recover";
}
