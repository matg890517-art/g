import { TILE, type BoxState, type BreakState, type ButtonDef } from "../sim/types";

export function stone(g:CanvasRenderingContext2D,{x,y,w}:Pick<BoxState,"x"|"y"|"w">,crystal=false){
  const s=w/32;
  g.save();g.translate(x,y);g.scale(s,s);
  const shade=g.createLinearGradient(0,0,15,32);
  shade.addColorStop(0,crystal?"#a2aee4":w===32?"#c2a87c":"#b4a47c");shade.addColorStop(1,crystal?"#4b528b":"#71634c");
  g.beginPath();g.roundRect(.4,.4,31.2,31.2,4);g.fillStyle=shade;g.fill();
  g.strokeStyle=crystal?"#283456":"#3b3429";g.lineWidth=1.7;g.stroke();
  g.beginPath();g.roundRect(3,3,26,26,3);g.strokeStyle=crystal?"#deedffb0":"#ffe5a980";g.lineWidth=1;g.stroke();
  g.strokeStyle=crystal?"#3f4772":"#584834";g.lineWidth=1.7;
  g.beginPath();
  [[8,23],[8,8],[24,8],[24,24],[13,24],[13,13],[19,13],[19,19]].forEach(([px,py],i)=>i?g.lineTo(px,py):g.moveTo(px,py));
  g.stroke();g.restore();
}

export function plate(g:CanvasRenderingContext2D,b:ButtonDef,pressed:boolean,color:string){
  const x=b.x*TILE+TILE/2, y=(b.y+1)*TILE;
  g.save();g.translate(x,y);
  g.fillStyle="#232e25";g.beginPath();g.roundRect(-15,-5,30,5,1);g.fill();
  g.translate(0,pressed?0:-3);
  g.beginPath();g.roundRect(-13,-5,26,4,2);g.fillStyle=color;
  if(pressed){g.shadowColor=color;g.shadowBlur=7;}
  g.fill();
  g.shadowBlur=0;g.fillStyle="#fff3b9";g.fillRect(-10,-5,20,1);
  g.fillStyle=color;
  for(const dx of b.heavy?[-9,0,9]:[0]){
    g.beginPath();g.moveTo(dx,-15);g.lineTo(dx+2.4,-11.8);g.lineTo(dx,-8.8);g.lineTo(dx-2.4,-11.8);g.fill();
  }
  g.restore();
}

export function crackedDoor(g:CanvasRenderingContext2D,b:BreakState,reduced:boolean){
  if(b.broken){
    if(reduced||b.t>=28)return;
    g.save();g.globalAlpha=1-b.t/28;
    for(let i=0;i<13;i++){
      const x=b.x+((i*7)%b.w)+(i%2?-1:1)*b.t*(.4+(i%5)*.13);
      const y=b.y+8+(i*13)%(b.h-12)-b.t*(.9+i%3*.3)+b.t*b.t*.055;
      g.save();g.translate(x,y);g.rotate(i*.37+b.t*.09);
      g.fillStyle=i%2?"#af8657":"#eac486";g.fillRect(-3,-2,5+i%4,4+i%3);g.restore();
    }
    g.restore();return;
  }
  g.save();g.translate(b.x,b.y);
  g.fillStyle="#40332a";g.fillRect(0,0,b.w,b.h);
  for(let y=2;y<b.h-1;y+=16){
    g.fillStyle=y%3?"#927450":"#9f825a";g.fillRect(2,y,b.w-4,14);
    g.fillStyle="#ba9b6a";g.fillRect(3,y,b.w-6,1);
  }
  const pts=[[.70,0],[.40,.22],[.58,.34],[.31,.50],[.49,.65],[.22,1]];
  const crack=()=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x*b.w,y*b.h):g.moveTo(x*b.w,y*b.h));};
  crack();g.strokeStyle="#ffd18a";g.lineWidth=3.1;g.stroke();crack();g.strokeStyle="#4f3022";g.lineWidth=1.2;g.stroke();
  g.restore();
}

// Presentation only: the iris never changes the exit or its collision.
export function exitLeaves(g:CanvasRenderingContext2D,x:number,top:number,width:number,height:number,opening:number,accent:string){
  if(opening>=1)return;
  g.save();g.beginPath();g.roundRect(x,top,width,height,[17,17,0,0]);g.clip();
  const half=width/2;
  for(const side of [-1,1] as const){
    const left=x+(side===1?half:0)+side*half*opening;
    const stone=g.createLinearGradient(left,top,left+half,top+height);
    stone.addColorStop(0,"#4c674b");stone.addColorStop(1,"#213e33");
    g.fillStyle=stone;g.fillRect(left,top,half,height);
    g.strokeStyle="#b1945c";g.lineWidth=2;g.strokeRect(left+2,top+5,half-4,height-7);
    g.strokeStyle=accent;g.lineWidth=1.2;g.beginPath();
    g.arc(left+(side<0?half:0),top+height*.52,half*.38,side<0?Math.PI/2:-Math.PI/2,side<0?Math.PI*1.5:Math.PI/2);g.stroke();
  }
  g.restore();
}
