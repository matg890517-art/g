/// <reference types="vite/client" />
import type { CharState } from "../sim/types";
import { Choreography } from "./choreography";

const assets = import.meta.glob<string>("./art/*-*.webp",{eager:true,query:"?url",import:"default"});
const TAU=Math.PI*2;

type Phase="intro"|"play"|"outro"|"win";
export class Actors {
  private readonly art=new Map<string,HTMLImageElement>();
  private readonly motion=new Choreography();
  constructor(private g:CanvasRenderingContext2D){}
  async load(){
    await Promise.all(Object.entries(assets).map(([path,url])=>new Promise<void>((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>{this.art.set(path.split("/").pop()!.slice(0,-5),img);resolve();};
      img.onerror=()=>reject(new Error("Couldn’t load "+path));img.src=url;
    })));
  }
  reset(){this.motion.reset();}
  tick(chars:readonly CharState[]){this.motion.tick(chars);}

  draw(c:CharState,t:number,active:boolean,phase:Phase,low:boolean,reduced:boolean){
    const big=c.who===1,g=this.g,key=big?"milo":"toto";
    const p=this.motion.sample(c,t,phase,low,reduced);
    const cx=c.x+c.w/2+c.face*p.x,cy=c.y+c.h;
    const img=this.art.get(key+"-"+p.pose)??this.art.get(key+"-idle");
    if(!img)return;
    const visibility=phase==="intro"?Math.min(1,.2+t*2):1;
    if(c.grounded){
      g.save();g.globalAlpha=visibility;g.beginPath();g.ellipse(cx,cy-1,big?18:12,big?4:2.5,0,0,TAU);
      g.fillStyle="#14281b95";g.fill();
      if(active&&phase==="play"){g.strokeStyle=big?"#ffdb6ebd":"#98f490bd";g.lineWidth=1.3;g.stroke();}
      g.restore();
    }
    const baseline=big?66:37; // Height of the neutral artwork; includes its original transparent padding.
    const width=baseline*img.width/img.height;
    g.save();g.globalAlpha=visibility;g.translate(cx,cy+p.y);g.scale(c.face*p.sx,p.sy);g.rotate(p.lean);
    g.drawImage(img,-width/2,-baseline,width,baseline);
    g.restore();
  }
}
