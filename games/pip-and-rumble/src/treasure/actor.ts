/// <reference types="vite/client" />
import type { CharState } from "../sim/types";
import { Choreography, type MotionContext } from "./choreography";

const assets = import.meta.glob<string>("./art/*-*.webp",{eager:true,query:"?url",import:"default"});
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
  return {art,stroke,width:img.naturalWidth,height:img.naturalHeight};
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
        this.art.set(key,inkedPose(img,key.startsWith("milo-")));
        resolve();
      };
      img.onerror=()=>reject(new Error("Couldn’t load "+path));img.src=url;
    })));
  }
  reset(){this.motion.reset();}
  tick(chars:readonly CharState[]){this.motion.tick(chars);}

  draw(c:CharState,t:number,active:boolean,phase:Phase,low:boolean,reduced:boolean,context:MotionContext={}){
    const big=c.who===1,g=this.g,key=big?"milo":"toto";
    const p=this.motion.sample(c,t,phase,low,reduced,context);
    const face=p.facing??c.face;
    const cx=c.x+c.w/2+face*p.x,cy=c.y+c.h;
    const img=this.art.get(key+"-"+p.pose)??this.art.get(key+"-idle");
    if(!img)return p;
    const visibility=phase==="intro"?Math.min(1,.2+t*2):1;
    if(c.grounded){
      g.save();g.globalAlpha=visibility;g.beginPath();g.ellipse(cx,cy-1,big?18:12,big?4:2.5,0,0,TAU);
      g.fillStyle="#14281b95";g.fill();
      if(active&&phase==="play"){g.strokeStyle=big?"#ffdb6ebd":"#98f490bd";g.lineWidth=1.3;g.stroke();}
      g.restore();
    }
    const baseline=big?66:37; // Height of the neutral artwork; includes its original transparent padding.
    const scale=baseline/img.height, width=img.width*scale, edge=img.stroke*scale;
    g.save();g.globalAlpha=visibility;g.translate(cx,cy+p.y);g.scale(face*p.sx,p.sy);g.rotate(p.lean);
    g.drawImage(img.art,-width/2-edge,-baseline-edge,width+2*edge,baseline+2*edge);
    g.restore();return p;
  }
}
