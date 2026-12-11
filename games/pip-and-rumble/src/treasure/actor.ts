/// <reference types="vite/client" />
import { T } from "../sim/world";
import { celebrationFrame } from "./celebration";
import type { CharState } from "../sim/types";
import { Choreography, kickElapsed, kickKeyframe, type MotionContext } from "./choreography";

const assets = import.meta.glob<string>(["./art/milo-*.webp","./art/toto-*.webp"],{eager:true,query:"?url",import:"default"});
const TAU=Math.PI*2;

/** Prepare the ink edge once, at source resolution, without changing the pose or anchor. */
function inkedPose(img:HTMLImageElement,big:boolean,rig: "boost"|"kick"|"celebrate"|undefined=undefined){
  const stroke=big?3:4;
  const art=document.createElement("canvas");
  art.width=img.naturalWidth+stroke*2;
  art.height=img.naturalHeight+stroke*2;
  const g=art.getContext("2d")!;
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    g.drawImage(img,stroke+Math.round(Math.cos(a)*stroke),stroke+Math.round(Math.sin(a)*stroke));
  }
  g.globalCompositeOperation="source-in";
  g.fillStyle="#39221ce8";
  g.fillRect(0,0,art.width,art.height);
  g.globalCompositeOperation="source-over";
  g.drawImage(img,stroke,stroke);
  if(rig){
    // Neutral torso for the lift: keep head, pack and legs, and drive the arms as separate layers.
    g.globalCompositeOperation="destination-out";
    const cut=(points:number[][])=>{
      g.beginPath();for(const [i,[x,y]] of points.entries())i?g.lineTo(x+stroke,y+stroke):g.moveTo(x+stroke,y+stroke);
      g.closePath();g.fillStyle="#000";g.fill();
    };
    if(rig==="boost"){
    cut([[40,104],[52,90],[65,86],[82,91],[91,106],[95,120],[95,140],[88,150],[40,153]]);
    cut([[151,86],[158,95],[181,110],[180,148],[154,150],[148,136],[147,122],[153,108]]);
    }else if(rig==="celebrate"){
      // Keep the far arm. Swap only the near fist and its short forearm.
      cut(big?[[147,99],[156,93],[184,106],[183,146],[158,154],[144,142],[140,123]]
        :[[140,122],[159,119],[178,132],[175,160],[156,167],[145,159],[139,143]]);
    }else cut([[104,137],[132,133],[162,154],[174,185],[104,185],[109,160]]);
    g.globalCompositeOperation="source-over";
  }
  const w=img.naturalWidth,h=img.naturalHeight;
  const a=g.getImageData(stroke,stroke,w,h).data;
  let crown=h*.09;
  top: for(let y=0;y<h*.43;y++){
    let run=0;
    for(let x=Math.floor(w*.36);x<w*.64;x++){
      run=a[(y*w+x)*4+3]>210?run+1:0;
      if(run>=3){crown=y;break top;}
    }
  }
  return {art,stroke,width:w,height:h,crown};
}

// Derive a compact walk cycle from Toto's painted upright pose. The torso and
// braced hand never swim; only the lower legs take alternating steps. Bake it
// once at source resolution so the canvas never scales or rebuilds cutouts per tick.
function totoPushFrames(base:ReturnType<typeof inkedPose>){
  const {art,stroke}=base, splitX=111+stroke,ankle=151+stroke;
  return Array.from({length:12},(_,frame)=>{
    const out=document.createElement("canvas");
    out.width=art.width;out.height=art.height;
    const g=out.getContext("2d")!;
    g.drawImage(art,0,0,art.width,ankle,0,0,art.width,ankle);
    const phase=frame/12*TAU;
    for(const side of [1,-1] as const){
      const a=phase+(side===1?Math.PI:0);
      const stride=Math.sin(a)*8, lift=Math.max(0,Math.cos(a))*9;
      const from=side===1?splitX:0, width=side===1?art.width-splitX:splitX;
      const depth=art.height-ankle;
      for(let i=0;i<depth;i++){
        const q=Math.min(1,i/25), q1=Math.min(1,(i+1)/25);
        g.drawImage(art,from,ankle+i,width,1,from+stride*q,ankle+i-lift*q,width,1+(q-q1)*lift+.05);
      }
    }
    return {...base,art:out};
  });
}

type Phase="intro"|"play"|"outro"|"win";
export class Actors {
  private readonly art=new Map<string,ReturnType<typeof inkedPose>>();
  private readonly motion=new Choreography();
  constructor(private g:CanvasRenderingContext2D){}
  async load(){
    await Promise.all(Object.entries(assets).map(([path,url])=>new Promise<void>((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>{
        const key=path.split("/").pop()!.slice(0,-5);
        const pose=inkedPose(img,key.startsWith("milo-"));
        this.art.set(key,pose);
        if(key==="toto-stack-catch")totoPushFrames(pose).forEach((frame,i)=>this.art.set("toto-partner-push-"+(i+1),frame));
        if(key==="milo-idle"||key==="toto-idle"){
          this.art.set(key.replace("-idle","-celebrate-rig"),inkedPose(img,key==="milo-idle","celebrate"));
        }
        if(key==="milo-idle"){
          this.art.set("milo-boost-rig",inkedPose(img,true,"boost"));
          this.art.set("milo-kick-rig",inkedPose(img,true,"kick"));
        }
        resolve();
      };
      img.onerror=()=>reject(new Error("Couldn’t load "+path));img.src=url;
    })));
  }
  reset(){this.motion.reset();}
  tick(chars:readonly CharState[],totoPlate?:MotionContext["totoPlate"]){this.motion.tick(chars,totoPlate);}

  stackOffset(base:CharState,t:number,reduced:boolean,context:MotionContext){
    const big=base.who===1;
    const sample=this.motion.sample(base,t,"play",false,reduced,context);
    const key=big?"milo":"toto";
    const img=this.art.get(key+"-"+sample.pose)??this.art.get(key+"-idle");
    if(!img)return 0;
    const reach=sample.pose==="stack-reach";
    const height=(big?66:37)*(1-img.crown/img.height)*sample.sy-(reach?2:0);
    return Math.max(-10,Math.min(10,base.h-height+(big?2:1)));
  }

  draw(c:CharState,t:number,active:boolean,phase:Phase,low:boolean,reduced:boolean,context:MotionContext={},g=this.g){
    const big=c.who===1,key=big?"milo":"toto";
    const p=this.motion.sample(c,t,phase,low,reduced,context);
    const face=p.facing??c.face;
    const cx=c.x+c.w/2+face*p.x,cy=c.y+c.h;
    const rig=big&&context.boost&&context.boost.tick>=7&&context.boost.tick<=69;
    const kickFrame=big&&context.kick&&c.kickT?kickElapsed(c.kickT):-1;
    const kick=kickFrame>0&&kickFrame<T.kickFrames-2;
    const img=this.art.get(rig?"milo-boost-rig":kick?"milo-kick-rig":context.celebrate?.rig?key+"-celebrate-rig":p.totoPushStep?"toto-partner-push-"+p.totoPushStep:key+"-"+p.pose)??this.art.get(key+"-idle");
    if(!img)return p;
    const visibility=(phase==="intro"?Math.min(1,.2+t*2):1)*(p.opacity??1);
    if(c.grounded&&!context.onPartner){
      g.save();g.globalAlpha=visibility;g.beginPath();g.ellipse(cx,cy-1,big?18:12,big?4:2.5,0,0,TAU);
      g.fillStyle="#14281b95";g.fill();
      if(active&&phase==="play"){g.strokeStyle=big?"#ffdb6ebd":"#98f490bd";g.lineWidth=1.3;g.stroke();}
      g.restore();
    }
    const baseline=big?66:37; // Height of the neutral artwork; includes its original transparent padding.
    const scale=baseline/img.height, width=img.width*scale, edge=img.stroke*scale;
    g.save();g.globalAlpha=visibility;g.translate(cx,cy+p.y);g.scale(face*p.sx,p.sy);g.rotate(p.lean);
    g.drawImage(img.art,-width/2-edge,-baseline-edge,width+2*edge,baseline+2*edge);
    if(kick){
      // Limb and body share one transform, so the thigh stays attached as Milo leans back.
      const {footX,footY,kneeX,kneeY}=kickKeyframe(kickFrame);
      g.lineCap="round";
      const leg=()=>{g.beginPath();g.moveTo(5,-15);g.lineTo(kneeX,kneeY);g.lineTo(footX-3,footY);};
      leg();g.lineWidth=10;g.strokeStyle="#3b251d";g.stroke();
      leg();g.lineWidth=7.6;g.strokeStyle="#865641";g.stroke();
      g.beginPath();g.ellipse(footX,footY,6,4,-.16,0,TAU);
      g.fillStyle="#da9360";g.fill();g.lineWidth=1.2;g.strokeStyle="#553021";g.stroke();
      g.strokeStyle="#a76a49";g.beginPath();g.moveTo(footX+2,footY-2);g.lineTo(footX+3,footY+1);g.stroke();
    }
    g.restore();
    return p;
  }
  // Same card-scale animation in live game and the direct review. The contact
  // point is rendered once in pair space, so different hero heights meet.
  drawCelebration(g:CanvasRenderingContext2D,t:number,reduced:boolean){
    const frame=celebrationFrame(t,reduced),floor=72;
    const centers=[42+9*frame.gather,106-9*frame.gather];
    const targetX=76,targetY=48, rig=frame.pose==="idle"&&frame.reach>.01;
    for(const [i,who] of ([1,0] as const).entries()){
      const big=who===1, face=big?1:-1, w=big?40:20,h=big?56:26;
      const cx=centers[i];
      const c:CharState={who,x:cx-w/2,y:floor-h,w,h,face,grounded:true,rx:0,ry:0,vx:0,vy:0,
        coyote:0,jumpBuf:0,jumpHeld:false,cut:false,kickT:0,kickCd:0,pushing:false,inExit:false};
      this.draw(c,t,false,"play",false,reduced,{celebrate:{pose:frame.pose,hop:frame.hop,rig}},g);
    }
    if(rig){
      for(const [i,face] of ([1,-1] as const).entries()){
        const big=i===0, reach=frame.reach, shoulderX=centers[i]+face*(big?13:7),shoulderY=big?43:59;
        const settleX=centers[i]+face*(big?17:9), settleY=big?54:66;
        const fistX=settleX+(targetX-face*(big?3.8:3.1)-settleX)*reach;
        const fistY=settleY+(targetY-settleY)*reach;
        const path=new Path2D();
        path.moveTo(shoulderX,shoulderY);
        path.quadraticCurveTo(shoulderX+face*5,shoulderY+7*(1-reach),fistX,fistY);
        g.lineCap="round";g.lineJoin="round";g.lineWidth=big?9:7;g.strokeStyle="#3b251d";g.stroke(path);
        const fur=g.createLinearGradient(shoulderX,shoulderY-3,fistX,fistY+3);
        fur.addColorStop(0,big?"#7e5335":"#a85d24");fur.addColorStop(1,big?"#4c2e22":"#744218");
        g.lineWidth=big?6.8:4.8;g.strokeStyle=fur;g.stroke(path);
        g.beginPath();g.ellipse(fistX,fistY,big?4.4:3.7,big?3.8:3.15,face*-.22,0,TAU);
        const hand=g.createRadialGradient(fistX-1.5,fistY-2,1,fistX,fistY,4.8);
        hand.addColorStop(0,"#f9c991");hand.addColorStop(1,big?"#b77249":"#c6884e");
        g.fillStyle=hand;g.fill();g.lineWidth=1;g.strokeStyle="#523321";g.stroke();
        g.strokeStyle="#a76a49";g.lineWidth=.55;g.beginPath();
        g.moveTo(fistX+face*.7,fistY-1.7);g.lineTo(fistX+face*1.7,fistY-.2);g.stroke();
      }
    }
    if(frame.flash>0){
      g.save();g.globalAlpha=frame.flash;g.strokeStyle="#fff1a2";g.lineWidth=1.5;g.lineCap="round";
      for(let i=0;i<6;i++){
        const a=i*TAU/6, d=6+(1-frame.flash)*9;
        g.beginPath();g.moveTo(targetX+Math.cos(a)*d,targetY+Math.sin(a)*d);
        g.lineTo(targetX+Math.cos(a)*(d+3),targetY+Math.sin(a)*(d+3));g.stroke();
      }
      g.restore();
    }
    return frame.beat;
  }
}


// Layered forearms follow the same anchor that carries Toto, not a separate animation clock.
export function drawBoostHands(g:CanvasRenderingContext2D,m:CharState,hand:{x:number;y:number},tick:number){
  if(tick<7||tick>69)return;
  const floor=m.y+m.h,center=m.x+m.w/2,face=m.face;
  const crouch=.14*Math.min(1,tick/16)*Math.min(1,Math.max(0,1-(tick-27)/15));
  g.save();
  g.lineCap="round";g.lineJoin="round";
  for(const offset of [-3,3]){
    const near=offset===3;
    const sx=center+face*(near?-9:11),sy=floor-(near?39:40)*(1-crouch);
    const ex=hand.x+face*offset,ey=hand.y+3;
    const elbowX=sx+(ex-sx)*.50,elbowY=(sy+ey)*.54+5-Math.min(sy,ey)*.08;
    const arm=()=>{g.beginPath();g.moveTo(sx,sy);g.quadraticCurveTo(
      elbowX-face*4,elbowY+2,elbowX,elbowY);g.quadraticCurveTo(
      elbowX+face*8,elbowY-3,ex,ey+2);};
    arm();g.lineWidth=near?11:9;g.strokeStyle="#3b211b";g.stroke();
    arm();g.lineWidth=near?8.8:6.8;g.strokeStyle=near?"#734830":"#513023";g.stroke();
    g.beginPath();g.moveTo(sx-face,sy-1);g.quadraticCurveTo(elbowX-face*5,elbowY-1,elbowX,elbowY-2);
    g.lineWidth=near?2.5:1.3;g.strokeStyle=near?"#a46b46":"#794733";g.stroke();
    g.beginPath();g.ellipse(ex,ey,5.1,3.7,face*-.22,0,TAU);
    g.fillStyle=near?"#eca975":"#c28458";g.fill();g.lineWidth=1.2;g.strokeStyle="#553328";g.stroke();
    g.beginPath();g.moveTo(ex+face*1,ey-.4);g.lineTo(ex+face*2,ey+1.5);g.strokeStyle="#a66a49";g.lineWidth=.8;g.stroke();
  }
  g.restore();
}
