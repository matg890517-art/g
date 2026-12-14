// Draws a puzzle room. Everything the player needs is shown by objects, not words: every gate and
// lift has a coloured lamp, and the plates and levers that work it carry the same colour.
import { TILE, type BreakState, type ButtonDef, type LevelDef } from "../sim/types";
import { Actors } from "./actor";
import { paintedPlatform, loadPainted, painted, paintedCover, treasureArt, treasureReadyAt } from "./painted";
import gateBackdrop from "./art/temple-gate-backdrop.webp";
import { clamp, smooth, sceneSeconds } from "./choreography";
import { glass, lanternBeam, liftPlatform, sentinel, serpent } from "./sentinel";
import { doorRects } from "../sim/world";
import { plate, stone } from "./objects";
import type { Room } from "./room";
import { stackPair } from "./stack";

export type Scene="intro"|"play"|"outro"|"win";
export type Chamber="gate"|"canopy"|"ruins"|"sanctum";

// Link colours: warm amber first, then colours that stay apart for common colour-vision types.
const LINK_COLORS=["#ffc94d","#5fd3ff","#ff7fbf","#b4f06a","#c9a5ff"];
const GEMS=["gem-red","gem-blue","gem-pink"];

/** Link id (door or lift) → colour, in the order the room lists them. */
export function linkColors(lv:LevelDef){
  const out=new Map<string,string>();
  for(const id of [...(lv.doors??[]).map(d=>d.id),...(lv.lifts??[]).map(l=>l.id)])
    if(!out.has(id))out.set(id,LINK_COLORS[out.size%LINK_COLORS.length]);
  return out;
}

// Preserve the simulation's logical coordinates; rasterize at the actual display density.
export function backingSize(cssWidth:number,cssHeight:number,deviceScale:number){
  const scale=Math.min(3,Math.max(1,deviceScale||1));
  return {width:Math.max(1,Math.round(cssWidth*scale)),height:Math.max(1,Math.round(cssHeight*scale))};
}

export class View {
  private g:CanvasRenderingContext2D;
  private readonly gateBackdrop=new Image();
  private actors:Actors;
  private colors=new Map<string,string>();
  private cues:{x:number;y:number;tx?:number;ty?:number;time:number;color:string}[]=[];
  private pressed:boolean[]=[];
  private switched:boolean[]=[];
  private grounded=[true,true];
  private falling=[0,0];
  private dust:{x:number;y:number;vx:number;vy:number;life:number;max:number}[]=[];
  constructor(private canvas:HTMLCanvasElement,private w:number,private h:number) {
    this.g=canvas.getContext("2d",{alpha:false})!;
    this.actors=new Actors(this.g);
  }
  async load(){
    this.gateBackdrop.src=gateBackdrop;
    await Promise.all([loadPainted(),this.gateBackdrop.decode(),this.actors.load()]);
  }
  drawWinCelebration(canvas:HTMLCanvasElement,t:number,reduced:boolean){
    const size=backingSize(canvas.clientWidth||148,canvas.clientHeight||80,window.devicePixelRatio);
    if(canvas.width!==size.width)canvas.width=size.width;
    if(canvas.height!==size.height)canvas.height=size.height;
    const g=canvas.getContext("2d")!;
    g.setTransform(size.width/148,0,0,size.height/80,0,0);
    g.clearRect(0,0,148,80);
    this.actors.drawCelebration(g,t,reduced);
  }
  reset(room:Room){
    this.actors.reset();this.dust=[];this.cues=[];
    this.pressed=room.s.pressed.slice();this.switched=room.s.switched.slice();
    this.grounded=[true,true];this.falling=[0,0];
    this.colors=linkColors(room.lv);
  }
  private plume(x:number,y:number,power:number,direction=0){
    for(let i=0;i<5;i++){
      const duration=15+i*2;
      this.dust.push({x:x+(i-2)*3,y:y-1,vx:(i-2)*power*.42-direction*.46,vy:-.3-power*(.29+i*.083),life:duration,max:duration});
    }
  }
  /** Where a link's gate or lift is, for the spark that travels from a plate to what it works. */
  private target(room:Room,id:string):[number,number]|undefined{
    const d=room.s.doors.find(x=>x.id===id);if(d)return [d.x+d.w/2,d.y+8];
    const l=room.s.lifts.find(x=>x.id===id);if(l)return [l.x+l.w/2,l.y];
  }
  tick(room:Room) {
    const s=room.s,ev=s.events;
    this.actors.tick(s.chars,room.totoPlate());
    if(ev.includes("box-land"))for(const b of s.boxes)if(!b.gone&&b.grounded)this.plume(b.x+b.w/2,b.y+b.h,b.big?1.2:.7);
    if(ev.includes("break"))for(const b of s.breaks)if(b.broken&&b.t<=1){
      this.cues.push({x:b.x+b.w/2,y:b.y+b.h/2,time:18,color:"#ffda8e"});this.plume(b.x+b.w/2,b.y+b.h,1.45);
    }
    if(ev.includes("kick-box"))for(const b of s.boxes)if(!b.gone&&Math.abs(b.vx)>400){
      this.cues.push({x:b.x+b.w/2,y:b.y+b.h/2,time:14,color:"#ffe7b0"});this.plume(b.x+b.w/2,b.y+b.h,1.1,Math.sign(b.vx));
    }
    if(ev.includes("ko")){
      const k=s.guards.find(g=>g.mode==="ko"&&g.t<=1);
      if(k){this.plume(k.x,k.feet-14,1.5);this.cues.push({x:k.x,y:k.feet-28,time:21,color:"#ffe4a5"});}
    }
    if(ev.includes("snake-ko"))for(const n of s.snakes)if(n.mode==="ko"&&n.t<=1){
      this.plume(n.x+n.w/2,n.y+n.h,1.1);this.cues.push({x:n.x+n.w/2,y:n.y,time:21,color:"#ffe4a5"});
    }
    const fire=(x:number,y:number,links:string[])=>{
      for(const id of links){
        const to=this.target(room,id);
        this.cues.push({x,y,tx:to?.[0],ty:to?.[1],time:to?34:21,color:this.colors.get(id)??"#ffe4a5"});
      }
    };
    (room.lv.buttons??[]).forEach((b,i)=>{
      if(s.pressed[i]&&!this.pressed[i])fire(b.x*TILE+16,(b.y+1)*TILE-5,b.links);
      this.pressed[i]=s.pressed[i];
    });
    (room.lv.switches??[]).forEach((sw,i)=>{
      if(s.switched[i]!==this.switched[i])fire(sw.x*TILE+16,(sw.y+1)*TILE-14,sw.links);
      this.switched[i]=s.switched[i];
    });
    for(const p of this.dust){p.x+=p.vx;p.y+=p.vy;p.vy+=.052;p.life--;}
    this.dust=this.dust.filter(p=>p.life>0);
    this.cues=this.cues.filter(p=>--p.time>0);
    for(const c of s.chars){
      if(ev.includes(c.who===1?"jump-big":"jump-small"))this.plume(c.x+c.w/2,c.y+c.h+4,c.who===1?1.3:.65);
      if(c.grounded&&!this.grounded[c.who]&&this.falling[c.who]>90)this.plume(c.x+c.w/2,c.y+c.h,c.who===1?1.65:.92);
      if(c.pushing&&s.frame%8===0)this.plume(c.x+c.w/2,c.y+c.h,.8,c.face);
      this.grounded[c.who]=c.grounded;this.falling[c.who]=c.vy;
    }
  }

  // ---------------- room pieces ----------------
  private background(chamber:Chamber,flat:boolean){
    const g=this.g;
    if(flat){g.fillStyle="#1d3a30";g.fillRect(0,0,this.w,this.h);return;}
    if(chamber==="gate"){
      const img=this.gateBackdrop,zoom=Math.max(this.w/img.naturalWidth,this.h/img.naturalHeight);
      const w=img.naturalWidth*zoom,h=img.naturalHeight*zoom;
      g.drawImage(img,(this.w-w)*.5,(this.h-h)*.5,w,h);
    }else paintedCover(g,chamber==="canopy"?"chapter-canopy":chamber==="ruins"?"chapter-ruins":"chapter-sanctum",this.w,this.h);
    // Calm the painting down so the puzzle pieces read first.
    g.fillStyle="#0b1a1466";g.fillRect(0,0,this.w,this.h);
  }
  private terrain(room:Room){
    // Join neighbouring cells into one painted piece; collision stays on its grid.
    for(let y=0;y<room.rows;y++)for(let x=0;x<room.cols;){
      const kind=room.tileAt(x,y);
      if(kind===0){x++;continue;}
      if(kind===3){glass(this.g,x*TILE,y*TILE);x++;continue;}
      const buried=(i:number)=>y>0&&room.tileAt(i,y-1)===1;
      const supported=(i:number)=>y+1<room.rows&&room.tileAt(i,y+1)===1;
      let end=x+1;
      while(end<room.cols&&room.tileAt(end,y)===kind
        &&(kind!==1||(buried(x)===buried(end)&&supported(x)===supported(end))))end++;
      const first=x*TILE,width=(end-x)*TILE,top=y*TILE;
      if(kind===2)paintedPlatform(this.g,"canopy-deck",first,top,width,15);
      else if(buried(x))paintedPlatform(this.g,"terrain-face",first,top,width,TILE);
      else {
        if(supported(x))paintedPlatform(this.g,"terrain-face",first,top+4,width,TILE-4);
        paintedPlatform(this.g,supported(x)||y===room.rows-1?"terrain-bank":"terrain-cornice",first,top,width,TILE);
      }
      x=end;
    }
  }
  /** A coloured lamp: lit while its colour is powered. A ring instead of a dot marks a gate that
   *  works the other way round (open while its colour is off). */
  private lamp(x:number,y:number,color:string,lit:boolean,r=5,ring=false){
    const g=this.g;g.save();
    g.fillStyle="#17251d";g.beginPath();g.arc(x,y,r+2,0,Math.PI*2);g.fill();
    g.globalAlpha=lit?1:.42;g.fillStyle=color;
    if(lit){g.shadowColor=color;g.shadowBlur=10;}
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
    if(ring){g.shadowBlur=0;g.globalAlpha=1;g.fillStyle="#17251d";g.beginPath();g.arc(x,y,r*.45,0,Math.PI*2);g.fill();}
    g.restore();
  }
  private lamps(links:string[],x:number,y:number,lit:boolean,r=4){
    links.forEach((id,i)=>this.lamp(x+(i-(links.length-1)/2)*(r*2+4),y,this.colors.get(id)??"#ffe4a5",lit,r));
  }
  private crackedStone(b:BreakState,reduced:boolean){
    const g=this.g;
    const draw=(x:number,y:number)=>{
      g.save();g.beginPath();g.rect(x,y,b.w,b.h);g.clip();
      for(let r=0;r<b.h;r+=TILE)paintedPlatform(g,"terrain-face",x,y+r,b.w,Math.min(TILE,b.h-r));
      g.strokeStyle="#140f09";g.lineWidth=2.2;g.lineJoin="round";g.beginPath();
      // A zig-zag crack per tile, so a cracked wall never looks like plain rock.
      for(let r=0;r<b.h;r+=TILE){
        g.moveTo(x+b.w*.55,y+r+2);g.lineTo(x+b.w*.3,y+r+11);g.lineTo(x+b.w*.66,y+r+19);g.lineTo(x+b.w*.38,y+r+TILE-2);
        g.moveTo(x+b.w*.3,y+r+11);g.lineTo(x+3,y+r+15);
      }
      g.stroke();g.strokeStyle="#f3d9a055";g.lineWidth=1;g.stroke();g.restore();
    };
    if(!b.broken){draw(b.x,b.y);return;}
    if(reduced||b.t>=24)return;
    g.save();g.translate(b.x+b.w/2,b.y+b.h+b.t*.12);g.rotate(b.t*.051);g.globalAlpha=1-b.t/24;
    draw(-b.w/2,-b.h);g.restore();
  }
  private heavyPlate(b:ButtonDef,pressed:boolean){
    const x=b.x*TILE,y=(b.y+1)*TILE;
    painted(this.g,"socket",x-6,y-(pressed?7:11),TILE+12,pressed?7:11);
  }
  private lever(x:number,floor:number,on:boolean){
    const g=this.g;g.save();g.translate(x,floor);if(on)g.scale(-1,1);
    painted(g,"seal",-13,-30,26,30);g.restore();
  }
  private keycaps(x:number,y:number,keys:string[][],tint:string){
    const g=this.g,size=19,gap=3;
    keys.forEach((row,r)=>row.forEach((k,i)=>{
      if(!k)return;
      const kx=x+(i-(row.length-1)/2)*(size+gap)-size/2,ky=y+r*(size+gap);
      g.fillStyle="#1a2a22d8";g.strokeStyle=tint;g.lineWidth=1.5;
      g.beginPath();g.roundRect(kx,ky,size,size,4);g.fill();g.stroke();
      g.fillStyle="#fff3d2";g.font="800 11px system-ui";g.textAlign="center";g.textBaseline="middle";g.fillText(k,kx+size/2,ky+size/2+1);
    }));
  }
  private poster(x:number,y:number,who:0|1){
    // Key pictures on the wall of the first room: Toto's arrows, Milo's letters. No words.
    const cx=(x+.5)*TILE,cy=y*TILE;
    if(who===0)this.keycaps(cx,cy,[["","↑",""],["←","↓","→"]],"#a7e98f");
    else this.keycaps(cx,cy,[["","W",""],["A","S","D"]],"#ffc96a");
  }

  draw(room:Room,t:number,scene:Scene,beat:number,reduced:boolean,chamber:Chamber,flat=false) {
    const g=this.g;
    g.setTransform(this.canvas.width/this.w,0,0,this.canvas.height/this.h,0,0);
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality="high";
    g.save();
    const s=room.s,lv=room.lv,{exit}=lv,exitCenter=(exit.x+exit.w/2)*TILE,floor=(exit.y+exit.h)*TILE;
    if(!reduced&&(scene==="intro"||scene==="outro")){
      const zoom=scene==="intro"?1+.21*(1-smooth(beat/sceneSeconds.intro)):1+.36*smooth(beat/.74);
      const hero=s.chars[lv.first??0];
      const fx=scene==="intro"?hero.x+hero.w/2:exitCenter,fy=scene==="intro"?hero.y+hero.h/2:floor-30;
      g.translate(fx,fy);g.scale(zoom,zoom);g.translate(-fx,-fy);
    }
    this.background(chamber,flat);
    for(const p of lv.posters??[])this.poster(p.x,p.y,p.who);
    this.terrain(room);

    // the treasure is the exit; it glows once one hero is waiting by it
    const claimed=scene==="win"||(scene==="outro"&&beat>=treasureReadyAt);
    const waiting=s.chars.some(c=>c.inExit);
    if(waiting&&!claimed){
      g.save();g.globalAlpha=.5+(reduced?0:.2*Math.sin(t*5));
      const grad=g.createRadialGradient(exitCenter,floor-18,2,exitCenter,floor-18,46);
      grad.addColorStop(0,"#ffe79a");grad.addColorStop(1,"#ffe79a00");
      g.fillStyle=grad;g.fillRect(exitCenter-46,floor-64,92,64);g.restore();
    }
    treasureArt(g,exitCenter,floor,claimed,exit.w*TILE);

    // gates
    for(const d of s.doors){
      const closed=d.h-d.open, color=this.colors.get(d.id)??"#ffe4a5";
      if(d.hatch){
        // a trapdoor: two stone slabs that slide apart into the floor
        if(d.open>0){g.save();g.globalAlpha=.55;g.fillStyle="#120c07";g.fillRect(d.x,d.y,d.w,d.h);g.restore();}
        const half=d.w/2;
        doorRects(d,d.open).forEach((r,side)=>{
          g.save();g.beginPath();g.rect(r.x,r.y-2,r.w,r.h+4);g.clip();
          painted(g,"ruins-deck",side===0?r.x+r.w-half:r.x,r.y-1,half,r.h+3);g.restore();
          g.strokeStyle=color;g.globalAlpha=room.linkActive(d.id)?.9:.5;g.lineWidth=2;
          g.beginPath();g.moveTo(r.x+2,r.y+1);g.lineTo(r.x+r.w-2,r.y+1);g.stroke();g.globalAlpha=1;
        });
        this.lamp(d.x+d.w/2,d.y+d.h+9,color,room.linkActive(d.id),6,!!lv.doors?.find(x=>x.id===d.id)?.inv);
        continue;
      }
      if(closed>0){
        g.save();g.beginPath();g.rect(d.x-2,d.y,d.w+4,closed);g.clip();
        painted(g,"portcullis",d.x-2,d.y-d.open,d.w+4,d.h);g.restore();
      }
      this.lamp(d.x+d.w/2,d.y-8,color,room.linkActive(d.id),6,!!lv.doors?.find(x=>x.id===d.id)?.inv);
    }
    for(const b of s.breaks)this.crackedStone(b,reduced);
    // plates and levers
    (lv.buttons??[]).forEach((b,i)=>{
      if(b.heavy)this.heavyPlate(b,s.pressed[i]);else plate(g,b,s.pressed[i],"");
      this.lamps(b.links,b.x*TILE+16,(b.y+1)*TILE-(b.heavy?19:16),s.pressed[i],5);
    });
    (lv.switches??[]).forEach((sw,i)=>{
      const x=sw.x*TILE+16,f=(sw.y+1)*TILE;
      this.lever(x,f,s.switched[i]);
      this.lamps(sw.links,x,f-38,s.switched[i],5);
    });
    // lifts hang on ropes from the ceiling
    for(const l of s.lifts){
      g.save();g.strokeStyle="#6f5a3a";g.lineWidth=2.5;
      for(const x of [l.x+8,l.x+l.w-8]){g.beginPath();g.moveTo(x,TILE);g.lineTo(x,l.y+2);g.stroke();}
      g.restore();
      // a dark edge keeps the deck readable even when it sits level with the floor
      g.fillStyle="#1b130b";g.beginPath();g.roundRect(l.x-2,l.y-3,l.w+4,l.h+5,4);g.fill();
      liftPlatform(g,l,reduced?1:.5+.5*Math.sin(t*5));
      g.strokeStyle=this.colors.get(l.id)??"#ffe4a5";g.globalAlpha=room.linkActive(l.id)?.9:.45;g.lineWidth=2;
      g.beginPath();g.moveTo(l.x+4,l.y-1);g.lineTo(l.x+l.w-4,l.y-1);g.stroke();g.globalAlpha=1;
      this.lamp(l.x+l.w/2,l.y+8,this.colors.get(l.id)??"#ffe4a5",room.linkActive(l.id),5);
    }
    for(const b of s.boxes)if(!b.gone)stone(g,b);
    // gems
    lv.stars.forEach((st,i)=>{
      if(s.stars[i])return;
      const x=st.x*TILE+16,y=st.y*TILE+17+(reduced?0:Math.sin(t*4+i)*2);
      painted(g,GEMS[i%GEMS.length],x-11,y-11,22,22);
    });
    // watchmen
    for(const [i,k] of s.guards.entries()){
      if(k.bell!==undefined)painted(g,"coconut-gong",k.bell-12,k.feet-40,24,26);
      const seen=s.caught?.guard===i;
      lanternBeam(g,room,i,seen);
      sentinel(g,k,s.frame,seen,reduced);
    }
    // snakes
    for(const [i,n] of s.snakes.entries())if(n.y<this.h+40)serpent(g,n,s.frame,s.caught?.snake===i,reduced);
    // heroes: the one carried is drawn last
    const pair=scene==="play"?stackPair(s.chars):undefined;
    const order=pair?[s.chars[pair.base],s.chars[pair.top]]:[...s.chars].reverse();
    const stackY=pair?this.actors.stackOffset(order[0],t,reduced,room.motionContext(order[0])):0;
    for(const c of order){
      const low=c.who===0&&room.inLowPassage(c.x,c.y,c.w,c.y+c.h);
      if(low){g.save();g.beginPath();g.rect(0,c.y+c.h-TILE,this.w,TILE);g.clip();}
      const context=room.motionContext(c);
      if(scene==="outro"||scene==="win"){
        const other=s.chars[c.who===0?1:0];
        const center=c.x+c.w/2,left=center<=other.x+other.w/2;
        const maxApproach=Math.min(16,exit.w*TILE*.16);
        const dx=Math.max(-maxApproach,Math.min(maxApproach,exitCenter+(left?-24:24)-center));
        context.duoExit={dx,face:dx<0?-1:1};
      }
      if(pair?.top===c.who)context.stackY=stackY;
      this.actors.draw(c,scene==="play"?t:beat,false,scene,low,reduced,context);
      if(low)g.restore();
    }
    if(!reduced)for(const cue of this.cues){
      const p=cue.time/38,spread=1-p,r=7+13*spread;
      g.save();g.globalAlpha=Math.min(1,p*1.5);
      painted(g,"spark",cue.x-r/2,cue.y-r/2,r,r);
      if(cue.tx!==undefined&&cue.ty!==undefined){
        const q=smooth(spread*1.9),x=cue.x+(cue.tx-cue.x)*q,y=cue.y+(cue.ty-cue.y)*q;
        g.fillStyle=cue.color;g.shadowColor=cue.color;g.shadowBlur=8;
        g.beginPath();g.arc(x,y,3.5,0,Math.PI*2);g.fill();
      }
      g.restore();
    }
    if(scene==="outro"&&!reduced&&beat>=treasureReadyAt){
      const p=clamp((beat-treasureReadyAt)/.65);
      g.save();g.globalAlpha=1-p;const w=21+32*p;
      painted(g,"spark",exitCenter-w/2,floor-43-w/2-8*p,w,w);g.restore();
    }
    if(!reduced)for(const p of this.dust){g.globalAlpha=p.life/p.max*.34;painted(g,"spark",p.x-2,p.y-2,4,4);}
    g.globalAlpha=1;
    // name tags for the first seconds of a room, so new players know who is who
    if(scene==="play"&&s.frame<150)for(const c of s.chars){
      g.font="800 12px system-ui";g.textAlign="center";g.lineWidth=3;g.strokeStyle="#17352d";
      const label=c.who===1?"MILO":"TOTO",x=c.x+c.w/2,y=c.y-(c.who===1?14:9);
      g.strokeText(label,x,y);g.fillStyle=c.who===1?"#ffdb89":"#d5f19f";g.fillText(label,x,y);
    }
    g.restore();
    if(!reduced&&(scene==="intro"||scene==="outro")){
      const p=scene==="intro"?clamp((sceneSeconds.intro-beat)/.5):clamp(beat/.38)*clamp((sceneSeconds.outro-beat)/.38);
      g.fillStyle="#102019";g.fillRect(0,0,this.w,p*22);g.fillRect(0,this.h-p*22,this.w,p*22);
    }
  }
}

