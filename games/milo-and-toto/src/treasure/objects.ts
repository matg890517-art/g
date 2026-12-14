import { TILE, type BoxState, type BreakState, type ButtonDef } from "../sim/types";
import { painted } from "./painted";

export function stone(g:CanvasRenderingContext2D,{x,y,w}:Pick<BoxState,"x"|"y"|"w">,crystal=false){
  g.save();if(crystal)g.filter="hue-rotate(135deg)";
  painted(g,w===32?"block-light":"block-heavy",x,y,w,w);
  g.restore();
}
export function plate(g:CanvasRenderingContext2D,b:ButtonDef,pressed:boolean,_color:string){
  const x=b.x*TILE,y=(b.y+1)*TILE;
  g.save();
  if(b.heavy)g.filter="sepia(1) saturate(1.75)";
  if(pressed)g.shadowBlur=4,g.shadowColor=b.heavy?"#ffe48f":"#affba1";
  painted(g,"plate",x+1,y-(pressed?5:8),30,pressed?5:8);
  g.restore();
}
export function crackedDoor(g:CanvasRenderingContext2D,b:BreakState,reduced:boolean,art="stopper"){
  // Stack painted wood sections rather than stretching a single drawing to the full obstacle height.
  const sections=Math.max(1,Math.round(b.h/(b.w*.87))), height=b.h/sections;
  const draw=(x:number,y:number)=>{
    for(let i=0;i<sections;i++)painted(g,art,x,y+i*height,b.w,height+1);
  };
  if(!b.broken){draw(b.x,b.y);return;}
  if(reduced||b.t>=24)return;
  g.save();
  g.translate(b.x+b.w/2,b.y+b.h+b.t*.12);
  g.rotate(b.t*.051);g.globalAlpha=1-b.t/24;
  draw(-b.w/2,-b.h);
  g.restore();
}
