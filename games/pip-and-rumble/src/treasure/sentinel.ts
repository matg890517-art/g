import { TILE, type GuardState, type LiftState } from "../sim/types";
import type { World } from "../sim/world";
import { clamp, smooth } from "./choreography";

export function glass(g:CanvasRenderingContext2D,x:number,y:number){
  const tone=g.createLinearGradient(x,y,x+TILE,y+TILE);
  tone.addColorStop(0,"#bdfaff99");tone.addColorStop(.5,"#63c6d84f");tone.addColorStop(1,"#266e9766");
  g.save();g.translate(x,y);g.fillStyle="#397f87bb";g.fillRect(0,0,TILE,TILE);
  g.restore();g.fillStyle=tone;g.fillRect(x+2,y+2,TILE-4,TILE-4);
  g.strokeStyle="#a7f0eaee";g.strokeRect(x+2.5,y+2.5,TILE-5,TILE-5);
  g.save();g.translate(x,y);g.fillStyle="#e8ffff71";
  g.beginPath();g.moveTo(5,17);g.lineTo(17,5);g.lineTo(22,5);g.lineTo(5,22);g.fill();
  for(const [a,b] of [[3,3],[29,3],[3,29],[29,29]]){g.beginPath();g.arc(a,b,1.4,0,Math.PI*2);g.fill();}
  g.restore();
}

export function lanternBeam(g:CanvasRenderingContext2D,w:World,index:number,seen:boolean){
  const guard=w.s.guards[index];if(guard.mode==="ko")return;
  const cone=w.cone(index);
  // Sample the simulation's actual obstruction rays, including through panes.
  const fan=[-1,-.75,-.50,-.25,0,.25,.50,.75,1].map(s=>w.beamEnd(index,s));
  const fill=g.createLinearGradient(cone.ex,0,cone.ex+cone.face*cone.len,0);
  fill.addColorStop(0,seen?"#ff79538a":"#ffe59a69");fill.addColorStop(1,seen?"#ff604f45":"#ffe88d13");
  g.save();g.beginPath();g.moveTo(cone.ex,cone.ey-cone.near);
  for(const [x,y] of fan)g.lineTo(x,y);
  g.lineTo(cone.ex,cone.ey+cone.near);g.closePath();g.fillStyle=fill;g.fill();
  g.strokeStyle=seen?"#ff967aaf":"#ffed9a63";g.lineWidth=.8;g.stroke();g.restore();
}

const oval=(g:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string)=>{
  g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=color;g.fill();
};
const slab=(g:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,light:string,dark:string)=>{
  g.beginPath();g.roundRect(x,y,w,h,r);
  const fill=g.createLinearGradient(x,y,x+w,y+h);
  fill.addColorStop(0,light);fill.addColorStop(1,dark);g.fillStyle=fill;g.fill();
  g.lineWidth=1.5;g.strokeStyle="#312d23";g.stroke();
};

export function sentinel(g:CanvasRenderingContext2D,s:GuardState,frame:number,seen:boolean,reduced:boolean){
  const ko=s.mode==="ko", walk=s.x1!==s.x2&&(s.mode==="walk"||s.mode==="run");
  const stride=walk&&!reduced?Math.sin(s.x*(s.mode==="run"?.25:.15)):0;
  const rest=reduced?0:Math.sin(frame*.16);
  oval(g,s.x,s.feet,ko?20:14,3,"#203b3097");
  g.save();g.translate(s.x,s.feet);g.scale(s.face,1);
  if(ko){
    const tip=reduced?1:smooth(s.t/24);
    g.translate(-7*tip,-10*tip);g.rotate(-tip*1.18);
    g.scale(1-.20*tip,1-.26*tip);
  }
  const bob=ko?0:Math.abs(stride)*1.8;
  for(const [side,back] of [[-1,true],[1,false]] as const){
    const dx=stride*side*7;
    slab(g,side*5+dx-4,-15+Math.max(0,-stride*side)*2,8,13,3,back?"#75664d":"#9c8966","#554a39");
    slab(g,side*5+dx-4,-5,11,6,2,"#ab9874","#6d5d47");
  }
  g.translate(0,-bob);
  slab(g,-11,-36,22,23,6,"#aa9a73","#625743");
  slab(g,-14,-29,9,13,4,"#89795e","#5a5040");
  slab(g,7,-31,11,12,4,"#9d8c64","#6d5b41");
  slab(g,-12,-53,24,20,5,"#c5b68c","#7b6e50");
  slab(g,-13,-54,25,6,2,"#6a9657","#3d6344");
  oval(g,-8,-49,2.1,3.2,"#74a457");
  oval(g,4,-45,5.8,4.7,"#483b2c");
  if(ko){g.strokeStyle="#313528";g.lineWidth=1.4;g.beginPath();g.moveTo(1,-45);g.lineTo(7,-44);g.stroke();}
  else oval(g,5,-45,3.2,3.1,seen?"#ff7656":"#ffd879");
  if(!ko){
    slab(g,11,-47,10,12,2,"#d9a65e","#855c37");
    oval(g,16,-41,3,4,seen?"#ff8a57":"#fff0a5");
  }
  g.restore();
  if(ko&&!reduced&&s.t>24){
    g.save();g.globalAlpha=.70+rest*.2;g.fillStyle="#f6e4ad";g.font="800 11px system-ui";g.fillText("z z",s.x+7,s.feet-22-rest*3);g.restore();
  }
  if(seen){
    g.fillStyle="#ff8762";g.font="900 16px system-ui";g.textAlign="center";g.fillText("!",s.x,s.feet-61);
  }
}

export function liftPlatform(g:CanvasRenderingContext2D,l:LiftState,phase:number){
  const accent="#ffd985";
  g.save();
  for(const x of [l.x+8,l.x+l.w-8]){
    g.fillStyle="#3d493d";g.fillRect(x-2,Math.min(l.y1,l.y2)+4,4,Math.abs(l.y1-l.y2));
    g.strokeStyle="#baac7a70";g.beginPath();g.moveTo(x,Math.min(l.y1,l.y2)+4);g.lineTo(x,Math.max(l.y1,l.y2));g.stroke();
  }
  if(l.guardedShaft&&l.y<l.y1){
    g.fillStyle="#d2ac6a29";g.fillRect(l.x-2,l.y+13,5,l.y1-l.y-13);
    g.strokeStyle="#edc783a8";g.setLineDash([3,5]);g.beginPath();g.moveTo(l.x,l.y+13);g.lineTo(l.x,l.y1);g.stroke();g.setLineDash([]);
    g.fillStyle="#dab776";g.beginPath();g.moveTo(l.x-14,l.y1-1);g.lineTo(l.x-3,l.y1-1);g.lineTo(l.x-8,l.y1-5);g.fill();
  }
  slab(g,l.x,l.y,l.w,15,4,"#bfa471","#6d6349");
  g.fillStyle="#ffe9a9";g.fillRect(l.x+4,l.y+1,l.w-8,2);
  for(let x=l.x+10;x<l.x+l.w-8;x+=16){oval(g,x,l.y+8,1.4,1.4,"#544b38");}
  const x=l.x+l.w/2;
  oval(g,x,l.y+8,8,5,"#504a36");
  g.globalAlpha=.65+.35*clamp(phase);
  g.fillStyle=accent;g.beginPath();g.moveTo(x,l.y+4);g.lineTo(x+4,l.y+8);g.lineTo(x,l.y+12);g.lineTo(x-4,l.y+8);g.fill();
  g.restore();
}
