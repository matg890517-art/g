import { TILE, type GuardState, type LiftState, type SnakeState } from "../sim/types";
import type { World } from "../sim/world";
import { smooth } from "./choreography";
import { painted } from "./painted";

export function glass(g:CanvasRenderingContext2D,x:number,y:number){
  painted(g,"glass",x,y,TILE,TILE);
}
export function lanternBeam(g:CanvasRenderingContext2D,w:World,index:number,seen:boolean){
  const guard=w.s.guards[index];if(guard.mode==="ko")return;
  const cone=w.cone(index);
  const fan=[-1,-.75,-.50,-.25,0,.25,.50,.75,1].map(s=>w.beamEnd(index,s));
  // Clip the painted light to the same rays used by line of sight.
  g.save();g.beginPath();g.moveTo(cone.ex,cone.ey-cone.near);
  for(const [x,y] of fan)g.lineTo(x,y);
  g.lineTo(cone.ex,cone.ey+cone.near);g.closePath();g.clip();
  g.translate(cone.ex,cone.ey);g.scale(cone.face,1);
  g.globalAlpha=seen?.85:.64;if(seen)g.filter="hue-rotate(-28deg) saturate(1.4)";
  painted(g,"beam",0,-cone.len,cone.len,cone.len*2);
  g.restore();
}

export function sentinel(g:CanvasRenderingContext2D,s:GuardState,frame:number,seen:boolean,reduced:boolean){
  const ko=s.mode==="ko", walk=s.x1!==s.x2&&(s.mode==="walk"||s.mode==="run");
  const stride=walk&&!reduced?Math.sin(s.x*(s.mode==="run"?.25:.15)):0;
  g.save();g.translate(s.x,s.feet);g.scale(s.face,1);
  if(ko){
    const sleep=reduced?1:smooth(s.t/18);
    g.globalAlpha=1-sleep;painted(g,"guardian",-22,-54,44,54);
    g.globalAlpha=sleep;painted(g,"sleeping",-21,-31,42,31);
  }else{
    g.rotate(stride*.046);painted(g,"guardian",-22,-54-Math.abs(stride)*1.6,44,54);
  }
  g.restore();
  if(ko&&!reduced&&s.t>24){
    g.font="800 11px system-ui";g.fillStyle="#f6e4ad";g.fillText("z z",s.x+9,s.feet-32-Math.sin(frame*.16)*3);
  }
  if(seen){
    g.fillStyle="#ff8762";g.font="900 16px system-ui";g.textAlign="center";g.fillText("!",s.x,s.feet-61);
  }
}
/** A snake lies flat; it sways while it chases, rears up when it bites and goes limp when a stone hits it. */
export function serpent(g:CanvasRenderingContext2D,n:SnakeState,frame:number,biting:boolean,reduced:boolean){
  const cx=n.x+n.w/2,feet=n.y+n.h,ko=n.mode==="ko";
  g.save();g.translate(cx,feet);g.scale(n.face,1);
  if(ko){
    g.globalAlpha=.72;g.scale(1,.7);painted(g,"jungle-snake",-28,-18,56,18);
  }else{
    const sway=n.mode==="chase"&&!reduced?Math.sin(frame*.4)*.05:0;
    if(biting)g.rotate(-.22);
    g.scale(1+sway,1-sway);painted(g,"jungle-snake",-28,-18,56,18);
  }
  g.restore();
  if(ko&&!reduced&&n.t>18){
    g.font="800 10px system-ui";g.fillStyle="#f6e4ad";g.textAlign="center";g.fillText("✶ ✶",cx,feet-24-Math.sin(frame*.16)*2);
  }
  if(biting){
    g.fillStyle="#ff8762";g.font="900 16px system-ui";g.textAlign="center";g.fillText("!",cx,feet-30);
  }
}
export function liftPlatform(g:CanvasRenderingContext2D,l:LiftState,_phase:number){
  painted(g,"lift",l.x,l.y,l.w,15);
}
