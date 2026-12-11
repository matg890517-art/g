/// <reference types="vite/client" />
import type { CharState } from "../sim/types";

type Hero = "milo" | "toto";
const assets = import.meta.glob<string>("../motion/art/*.webp", { eager: true, query: "?url", import: "default" });
const TAU = 2*Math.PI;

export class Actors {
  private art = new Map<string, HTMLImageElement>();
  private gait = [0,0];
  private lastX: number[] = [];
  private lastGround: boolean[] = [];
  private squash = [0,0];

  constructor(private g: CanvasRenderingContext2D) {}
  async load() {
    await Promise.all(Object.entries(assets).map(([path,url])=>new Promise<void>((resolve,reject)=>{
      const image = new Image();
      const key = path.split("/").pop()!.replace(/\.webp$/,"");
      image.onload=()=>{this.art.set(key,image);resolve();};
      image.onerror=()=>reject(new Error("Couldn't load "+key));
      image.src=url;
    })));
  }

  reset() { this.lastX=[]; this.lastGround=[]; this.gait=[0,0]; this.squash=[0,0]; }
  tick(chars: [CharState, CharState]) {
    for(const c of chars) {
      const dx=c.x-(this.lastX[c.who]??c.x);
      if(c.grounded) this.gait[c.who]=(this.gait[c.who]+Math.abs(dx)/(c.who===1?38:33))%1;
      if(c.grounded && this.lastGround[c.who]===false) this.squash[c.who]=1;
      else this.squash[c.who]*=.71;
      this.lastGround[c.who]=c.grounded;
      this.lastX[c.who]=c.x;
    }
  }
  private sprite(who:Hero, part:string,x:number,y:number,w:number,h:number,angle=0) {
  const img=this.art.get(who+"-"+part);
  if(!img) return;
  const g=this.g;
  g.save();g.translate(x,y);g.rotate(angle);g.drawImage(img,-w/2,-h/2,w,h);g.restore();
}

  private segment(who: Hero,piece:string,x:number,y:number,xx:number,yy:number,width:number,extra:number) {
    this.sprite(who,piece,(x+xx)/2,(y+yy)/2,width,Math.hypot(xx-x,yy-y)+extra,Math.atan2(x-xx,yy-y));
  }

  private joint(x:number,y:number,tx:number,ty:number,a:number,b:number,side:number) {
    const len=Math.max(.01,Math.hypot(tx-x,ty-y));
    const d=Math.max(Math.abs(a-b)+.01,Math.min(a+b-.01,len));
    const along=(a*a-b*b+d*d)/(2*d), bend=Math.sqrt(Math.max(0,a*a-along*along))*side;
    const cx=(tx-x)/len,cy=(ty-y)/len;
    return [x+cx*along-cy*bend,y+cy*along+cx*bend] as const;
  }

  draw(c:CharState,t:number,active:boolean,won:boolean) {
    const big=c.who===1, who: Hero=big?"milo":"toto", size=big?.302:.150;
    const cx=c.x+c.w/2, cy=c.y+c.h;
    const g=this.g;
    if(active && !won && c.grounded) {
      g.beginPath();g.ellipse(cx,cy-1,big?21:12,3.7,0,0,TAU);
      g.fillStyle="#ffd26d57";g.fill();
    }
    if(c.grounded) {
      g.fillStyle="#071d195e";
      g.beginPath();g.ellipse(cx,cy-1,big?16:9,2.5,0,0,TAU);g.fill();
    }
    const travel=Math.min(1,Math.abs(c.vx)/(big?105:135));
    const push=c.pushing && big && c.grounded;
    const move=won?0:travel;
    const cycle=this.gait[c.who];
    const spring=this.squash[c.who];
    const hop=won?Math.max(0,Math.sin(t*9+c.who))*6:0;
    const breath=c.grounded?Math.sin(t*3.8+c.who)*1.3:0;
    const bend=push?4:spring*10;
    const pitch=push?.26:c.grounded?.08*move:c.vy<0?.10:-.08;

    g.save();g.translate(cx,cy-hop);g.scale(size*c.face,size);
    const foot=(near:boolean) => {
      const phase=(cycle+(near?0:.5))%1;
      // Over half the cycle is a flat stance. The foot travels forward only during recovery.
      const recover=phase>.57?(phase-.57)/.43:0;
      const stride=phase<=.57?1-2*phase/.57:-Math.cos(Math.PI*recover);
      const lift=phase<=.57?0:Math.sin(Math.PI*recover);
      const x=(near?9:-10)+stride*(push?14:34)*move+(c.grounded?0:near?18:-18);
      const y=c.grounded?-9-lift*(push?10:20)*move:-19+(c.vy>0?4:0)+(near?0:-7);
      const hipX=near?20:-21, hipY=-52+bend;
      const [kx,ky]=this.joint(hipX,hipY,x,y,28,29,-1);
      this.segment(who,"thigh",hipX,hipY,kx,ky,big?49:34,18);
      if(big) this.segment(who,"shin",kx,ky,x,y,29,15);
      else this.segment(who,"foot",kx,ky,x,y,29,12);
      this.sprite(who,"foot",x+5,y+2,big?41:35,big?18:19,c.grounded?.14*lift:near?-.3:.25);
    };
    const arm=(near:boolean) => {
      const ax=near?-22:24, ay=-105+bend;
      const swing=Math.cos((cycle+(near?0:.5))*TAU)*32*move;
      const tx=push?(near?68:62):won?(near?-54:53):swing+(near?-12:11);
      const ty=push?(near?-104:-120):won?-153: c.grounded?-50:-66;
      const [ex,ey]=this.joint(ax,ay,tx,ty,42,40,near?-1:1);
      this.segment(who,"arm",ax,ay,ex,ey,big?43:26,14);
      this.segment(who,"forearm",ex,ey,tx,ty,big?32:23,9);
      this.sprite(who,"fist",tx,ty,big?29:22,big?27:20,push?-.08:0);
    };
    g.globalAlpha=.70;foot(false);arm(false);g.globalAlpha=1;
    if(!big) this.sprite(who,"tail",-61,-59,54,55,Math.sin(t*4+cycle*TAU)*(.10+.23*move));
    foot(true);
    g.save();g.translate(0,-61+bend+breath);g.rotate(pitch);g.translate(0,61);
    this.sprite(who,"pack",-43,-102,big?69:47,big?76:53,-.16-pitch*.55);
    this.sprite(who,"hips",0,-59,big?91:68,big?65:47);
    this.sprite(who,"body",0,-99,big?99:73,big?76:63);
    this.sprite(who,"scarf",15,-110,big?54:48,big?38:30,Math.sin(t*5-cycle*TAU)*.075);
    const head=won?"grin":!c.grounded&&c.vy<-120?"surprise":"head";
    this.sprite(who,head,big?11:6,-153,big?99:97,big?95:100,-pitch*.45);
    g.restore();
    arm(true);
    g.restore();
  }
}
