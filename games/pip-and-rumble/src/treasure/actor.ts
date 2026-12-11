/// <reference types="vite/client" />
import { T } from "../sim/world";
import { BOOST } from "./boost";
import { paintedAtHeight } from "./painted";
import { celebrationFrame } from "./celebration";
import type { CharState } from "../sim/types";
import { Choreography, kickElapsed, type MotionContext } from "./choreography";

const assets = import.meta.glob<string>(["./art/milo-*.webp","./art/toto-*.webp"],{eager:true,query:"?url",import:"default"});
const TAU=Math.PI*2;

/** Prepare the ink edge once, at source resolution, without changing the pose or anchor. */
function inkedPose(img:HTMLImageElement,big:boolean){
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
    if(p.clip==="milo_wall_brace"||p.clip==="toto_wall_brace"){
      const effort=p.pose==="action-step", wall=face===1?c.x+c.w:c.x;
      g.save();g.translate(wall,cy);g.scale(face,1);
      paintedAtHeight(g,key+(effort?"-wall-push":"-wall-plant"),0,0,big?60:34,"right");
      g.restore();return p;
    }
    const kickFrame=big&&context.kick&&c.kickT?kickElapsed(c.kickT):-1;
    const boost=big&&context.boost?context.boost.tick:-1;
    const action=kickFrame>0&&kickFrame<T.kickFrames-2?
      (kickFrame<T.kickHitFrame?"kick-wind":kickFrame<=T.kickHitFrame+1?"kick-hit":"kick-recover"):
      boost>=7&&boost<=BOOST.land?(boost<BOOST.attach?"boost-low":boost<BOOST.rise?"boost-mid":"boost-high"):undefined;
    if(action){
      g.save();g.translate(c.x+c.w/2,c.y+c.h);g.scale(face,1);
      paintedAtHeight(g,action,-21,0,boost>=0&&boost<BOOST.attach?54:61,"left");
      g.restore();return p;
    }
    const img=this.art.get(p.totoPushStep?"toto-partner-push-"+p.totoPushStep:key+"-"+p.pose)??this.art.get(key+"-idle");
    if(!img)return p;
    const visibility=(phase==="intro"?Math.min(1,.2+t*2):1)*(p.opacity??1);
    const baseline=big?66:37; // Height of the neutral artwork; includes its original transparent padding.
    const scale=baseline/img.height, width=img.width*scale, edge=img.stroke*scale;
    g.save();g.globalAlpha=visibility;g.translate(cx,cy+p.y);g.scale(face*p.sx,p.sy);g.rotate(p.lean);
    g.drawImage(img.art,-width/2-edge,-baseline-edge,width+2*edge,baseline+2*edge);
    g.restore();
    return p;
  }
  drawCelebration(g:CanvasRenderingContext2D,t:number,reduced:boolean){
    const frame=celebrationFrame(t,reduced);
    const height=frame.pose==="cheer"?66:61;
    const key=frame.pose==="cheer"?"pair-cheer":frame.reach>=.79?"pair-bump":"pair-ready";
    paintedAtHeight(g,key,74,73-frame.hop*8,height);
    return frame.beat;
  }
}
