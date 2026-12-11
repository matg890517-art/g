import { TILE } from "../sim/types";
import { Actors } from "./actor";
import type { TreasureRoom } from "./room";

const TAU=Math.PI*2;
export class View {
  private g:CanvasRenderingContext2D;
  private background=document.createElement("canvas");
  private actors:Actors;
  private w:number;
  private h:number;
  private dust:{x:number;y:number;vx:number;vy:number;life:number;max:number}[]=[];
  constructor(private canvas:HTMLCanvasElement) {
    this.g=canvas.getContext("2d")!;
    this.actors=new Actors(this.g);
    this.w=canvas.width;this.h=canvas.height;
    this.background.width=this.w;this.background.height=this.h;
    this.paint();
  }
  load(){return this.actors.load();}
  reset(){this.actors.reset();this.dust=[];}
  tick(world:TreasureRoom) {
    this.actors.tick(world.s.chars);
    for(const p of this.dust){p.x+=p.vx;p.y+=p.vy;p.vy+=.023;p.life--;}
    this.dust=this.dust.filter(p=>p.life>0);
    const milo=world.s.chars[1];
    if((milo.pushing && world.s.frame%8===0) || world.s.events.some(e=>e.startsWith("jump-"))) {
      const c=milo.pushing?milo:world.s.events.includes("jump-small")?world.s.chars[0]:milo;
      for(let i=0;i<4;i++)this.dust.push({x:c.x+c.w/2+i*3,y:c.y+c.h-2,vx:(i-1.7)*.45,vy:-.7-i*.12,life:19+i*3,max:19+i*3});
    }
  }
  private paint(){
    const g=this.background.getContext("2d")!, w=this.w, h=this.h;
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,"#163a34");sky.addColorStop(.55,"#398d77");sky.addColorStop(1,"#214d3c");
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    const sun=g.createRadialGradient(338,48,3,338,48,200);
    sun.addColorStop(0,"#ffe6a3aa");sun.addColorStop(.4,"#c2deaa55");sun.addColorStop(1,"#91d9ab00");
    g.fillStyle=sun;g.fillRect(0,0,w,h);
    for(let i=0;i<21;i++){
      const x=(i*67)%w, width=11+i%14;
      g.fillStyle=i%2?"#194b3b71":"#31725d93";
      g.fillRect(x,12,width,252);
      g.beginPath();g.ellipse(x+width/2,62+(i*31)%104,width*1.9,32,i*.18,0,TAU);g.fill();
    }
    // Broken stone silhouettes and tiny vines give the foreground playable tiles more contrast.
    for(let i=0;i<7;i++) {
      g.fillStyle=i%2?"#275d50":"#326a59";
      g.fillRect(168+i*17,129+i*11,75,11);
      g.fillRect(520-i*13,205+i*5,96,9);
    }
    for(let i=0;i<27;i++){
      const x=(i*53)%w,y=(i*17)%41-4;
      g.fillStyle=["#103f2c","#195235","#236145"][i%3];
      g.beginPath();g.ellipse(x,y,29+i%5*2,8+i%4,Math.sin(i)*.83,0,TAU);g.fill();
    }
    for(let i=0;i<5;i++){
      const x=57+i*141;g.strokeStyle="#386641";g.lineWidth=2;
      g.beginPath();g.moveTo(x,13);g.quadraticCurveTo(x+18,40,x+6,70+i%2*21);g.stroke();
      for(let y=26;y<70;y+=12){g.fillStyle="#639451";g.beginPath();g.ellipse(x+9+(y%3?2:-4),y,6,2.4,y*.13,0,TAU);g.fill();}
    }
  }
  private tile(x:number,y:number,surface:boolean){
    const g=this.g, size=TILE, tint=(x*13+y*17)%3;
    g.fillStyle="#293d32";g.fillRect(x,y,size,size);
    g.fillStyle=["#5b6050","#626852","#575f4d"][tint];g.fillRect(x+1.2,y+1.1,29.7,29.9);
    g.fillStyle="#b6b08455";g.fillRect(x+3,y+3,26,2);
    g.fillStyle="#283c304d";g.fillRect(x+3,y+26,26,4);
    g.strokeStyle="#2d443054";g.lineWidth=1.3;
    g.beginPath();g.moveTo(x+4,y+16);g.lineTo(x+14,y+14);g.lineTo(x+19,y+18);g.stroke();
    if(surface){
      g.fillStyle="#576946";g.fillRect(x,y,32,6);
      g.fillStyle="#8cab59";g.fillRect(x,y,32,3);
      g.fillStyle="#c3ce76";g.fillRect(x+2,y,25,1);
      g.fillStyle="#71934f";g.beginPath();g.ellipse(x+7,y+3,4,2+(x%3),.19,0,TAU);g.fill();
    }
  }
  private text(s:string,x:number,y:number,size:number,color:string) {
    const g=this.g;g.font="800 "+size+"px system-ui";g.textAlign="center";
    g.lineWidth=2.6;g.strokeStyle="#17352d";g.strokeText(s,x,y);
    g.fillStyle=color;g.fillText(s,x,y);
  }
  private box(x:number,y:number,size:number) {
    const g=this.g;g.fillStyle="#393d2f";g.fillRect(x,y,size,size);
    const shade=g.createLinearGradient(0,y,0,y+size);
    shade.addColorStop(0,"#b4a47c");shade.addColorStop(1,"#746a56");
    g.fillStyle=shade;g.fillRect(x+2,y+2,size-4,size-4);
    g.strokeStyle="#d9c29b";g.lineWidth=2;g.strokeRect(x+5,y+5,size-10,size-10);
    g.strokeStyle="#564e3b";g.lineWidth=2.8;g.strokeRect(x+16,y+16,size-32,size-32);
    const cx=x+size/2,cy=y+size/2;g.beginPath();
    [[cx-9,cy+8],[cx-9,cy-8],[cx+9,cy-8],[cx+9,cy+8],[cx-3,cy+8],[cx-3,cy-2],[cx+4,cy-2]].forEach(([px,py],i)=>i?g.lineTo(px,py):g.moveTo(px,py));
    g.stroke();
  }
  draw(room:TreasureRoom, active:0|1|null,t:number) {
    const g=this.g;g.drawImage(this.background,0,0);
    for(let i=0;i<16;i++){
      const x=(i*83+t*(3+i%4))%this.w,y=52+(i*49)%179+Math.sin(t*.9+i)*5;
      g.fillStyle=i%2?"#ffe7a386":"#e4ffc480";g.beginPath();g.arc(x,y,1+(i%3)*.26,0,TAU);g.fill();
    }
    for(let y=0;y<room.rows;y++)for(let x=0;x<room.cols;x++){
      if(room.tileAt(x,y)===1)this.tile(x*TILE,y*TILE,room.tileAt(x,y-1)!==1);
    }
    // Exit vestibule and marked socket are separate landmarks, not part of the collider grid.
    const gate=room.s.doors[0];
    g.fillStyle="#143f34";g.beginPath();g.roundRect(8,168,86,88,[24,24,0,0]);g.fill();
    const exitGlow=g.createRadialGradient(49,230,5,49,226,66);
    exitGlow.addColorStop(0,room.switched?"#fff3a2aa":"#869a6877");exitGlow.addColorStop(1,"#b4ee9900");
    g.fillStyle=exitGlow;g.fillRect(4,159,92,97);
    g.strokeStyle=room.switched?"#f0cd79":"#b3a372";g.lineWidth=3;
    g.beginPath();g.roundRect(15,172,72,85,[20,20,0,0]);g.stroke();
    g.fillStyle="#ae7d40";g.fillRect(41,233,20,14);g.fillStyle="#ffd67b";g.fillRect(41,233,20,4);g.fillRect(49,238,5,5);
    const closed=gate.h-gate.open;
    g.fillStyle="#496347";g.fillRect(gate.x-4,0,gate.w+8,29);
    if(closed>.04){
      g.fillStyle="#533e2f";g.fillRect(gate.x,gate.y,gate.w,closed);
      g.fillStyle="#ad9662";for(let x=gate.x+3;x<gate.x+gate.w;x+=5)g.fillRect(x,gate.y,2,closed);
      g.fillStyle="#b8a269";g.fillRect(gate.x,Math.max(gate.y,gate.y+closed-5),gate.w,Math.min(5,closed));
    }
    g.save();g.setLineDash([5,4]);g.lineWidth=2;g.strokeStyle=room.seated?"#c4e681":"#ffcd7f";g.strokeRect(321,192,62,63);g.restore();
    if(!room.seated)this.text("STONE SOCKET",351,181,11,"#ffda94");
    this.text(room.switched?"OPEN":"EXIT",51,160,12,"#ffe2a6");
    const marker=495;
    g.fillStyle="#263f2d";g.fillRect(marker-12,153,24,7);
    g.fillStyle=room.switched?"#bce58d":"#ffb96a";g.fillRect(marker-10,room.switched?155:150,20,4);
    this.text(room.switched?"✓":"SWITCH",marker,132,11,room.switched?"#cbf799":"#ffecae");
    if(!room.s.stars[0]){
      const x=560,y=145+Math.sin(t*4)*2;
      g.beginPath();for(let i=0;i<10;i++){const a=i*TAU/10-Math.PI/2,r=i%2?4.8:10;const px=x+r*Math.cos(a),py=y+r*Math.sin(a);i?g.lineTo(px,py):g.moveTo(px,py);}
      g.closePath();g.fillStyle="#ffd760";g.fill();g.strokeStyle="#82582a";g.lineWidth=1.35;g.stroke();
    }
    const crate=room.s.boxes[0];this.box(crate.x,crate.y,crate.w);
    for(const c of [...room.s.chars].reverse()) this.actors.draw(c,t,active===c.who,room.s.status==="won");
    for(const p of this.dust){g.globalAlpha=p.life/p.max*.65;g.fillStyle="#d8c99c";g.beginPath();g.arc(p.x,p.y,1.4+(1-p.life/p.max)*2,0,TAU);g.fill();}
    g.globalAlpha=1;
    if(room.s.frame<160)for(const c of room.s.chars)this.text(c.who===1?"MILO":"TOTO",c.x+c.w/2,c.y-9,10,c.who===1?"#ffdb89":"#d5f19f");
  }
}
