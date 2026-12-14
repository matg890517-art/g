import { condition, onPanel, panelLabel } from "./expedition";
import { TILE } from "../sim/types";
import { Actors } from "./actor";
import { paintedPlatform, loadPainted, painted, paintedCover, treasureArt, treasureReadyAt, hasPainted } from "./painted";
import vaultBackdrop from "./art/sunstone-vault-chamber.webp";
import firstBackdrop from "./art/temple-gate-backdrop.webp";
import firstBlock from "./art/temple-gate-block.webp";
import { clamp, smooth, sceneSeconds } from "./choreography";
import { glass, lanternBeam, liftPlatform, sentinel } from "./sentinel";
import { crackedDoor, plate, stone } from "./objects";
import type { TreasureRoom } from "./room";
import { stackPair } from "./stack";
import { totemSites } from "./opening-totem";
import { overgrown } from "./opening-bridge";
import { gatehouse } from "./opening-gatehouse";
import { courtyard } from "./opening-entrance";
import { archway } from "./opening-archway";

// Preserve the simulation's logical coordinates; rasterize at the actual display density.
export function backingSize(cssWidth:number,cssHeight:number,deviceScale:number){
  const scale=Math.min(3,Math.max(1,deviceScale||1));
  return {width:Math.max(1,Math.round(cssWidth*scale)),height:Math.max(1,Math.round(cssHeight*scale))};
}

export type Scene="intro"|"play"|"outro"|"win";
export class View {
  private g:CanvasRenderingContext2D;
  private readonly gateBackdrop=new Image();
  private readonly vaultBackdrop=new Image();
  private readonly gateBlock=new Image();
  private actors:Actors;
  private w:number;
  private h:number;
  private cues:{x:number;y:number;gate?:number;time:number;color:string}[]=[];
  private seals:boolean[]=[];
  private pressed:boolean[]=[];
  private grounded=[true,true];
  private falling=[0,0];
  private crateX:number|undefined;
  private seated=false;
  private dust:{x:number;y:number;vx:number;vy:number;life:number;max:number}[]=[];
  constructor(private canvas:HTMLCanvasElement,w=canvas.width,h=canvas.height) {
    this.g=canvas.getContext("2d",{alpha:false})!;
    this.actors=new Actors(this.g);
    this.w=w;this.h=h;
  }
  private prepareFrame(){
    this.g.setTransform(this.canvas.width/this.w,0,0,this.canvas.height/this.h,0,0);
    this.g.imageSmoothingEnabled=true;
    this.g.imageSmoothingQuality="high";
  }
  async load(){
    this.gateBackdrop.src=firstBackdrop;
    this.gateBlock.src=firstBlock;
    this.vaultBackdrop.src=vaultBackdrop;
    await Promise.all([loadPainted(),this.gateBackdrop.decode(),this.gateBlock.decode(),this.vaultBackdrop.decode(),this.actors.load()]);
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
  reset(){
    this.actors.reset();this.dust=[];this.cues=[];this.seals=[];this.pressed=[];
    this.grounded=[true,true];this.falling=[0,0];this.seated=false;this.crateX=undefined;
  }
  private plume(x:number,y:number,power:number,direction=0){
    for(let i=0;i<5;i++){
      const duration=15+i*2;
      this.dust.push({x:x+(i-2)*3,y:y-1,vx:(i-2)*power*.42-direction*.46,vy:-.3-power*(.29+i*.083),life:duration,max:duration});
    }
  }
  tick(world:TreasureRoom) {
    this.actors.tick(world.s.chars,world.totoPlate());
    if(world.s.events.includes("box-land"))for(const b of world.s.boxes){
      if(!b.gone&&b.grounded)this.plume(b.x+b.w/2,b.y+b.h,b.big?1.2:.7);
    }
    if(world.s.events.some(e=>e==="break"||e==="kick-box"||e==="ko")){
      const door=world.s.breaks[0],box=world.s.boxes[0],hit=world.s.events.includes("break")?door:box;
      if(hit){
        const x=hit.x+hit.w/2,y=hit.y+hit.h/2;
        this.cues.push({x,y,time:18,color:"#ffda8e"});this.plume(x,y,1.45);
      }
      if(world.s.events.includes("ko")){
        const k=world.s.guards.find(guard=>guard.mode==="ko"&&guard.t<=1);
        if(k){this.plume(k.x,k.feet-14,1.5);this.cues.push({x:k.x,y:k.feet-28,time:21,color:"#ffe4a5"});}
      }
    }
    for(const [i,b] of (world.lv.buttons??[]).entries()){
      const on=world.s.pressed[i];
      if(on&&!this.pressed[i]){
        const target=world.s.doors.find(d=>b.links.includes(d.id));
        this.cues.push({x:b.x*TILE+16,y:(b.y+1)*TILE-5,gate:target&&target.x+target.w/2,time:target?34:21,color:b.heavy?"#ffd37e":world.puzzle.accent});
      }
      this.pressed[i]=on;
    }
    if(world.s.events.includes("boost_attach")&&world.hand){
      this.cues.push({...world.hand,time:17,color:"#ffdf8a"});
    }
    if(world.s.events.includes("boost_land")){
      const t=world.s.chars[0];this.plume(t.x+t.w/2,t.y+t.h,.85);
    }
    for(const p of this.dust){p.x+=p.vx;p.y+=p.vy;p.vy+=.052;p.life--;}
    this.dust=this.dust.filter(p=>p.life>0);
    this.cues=this.cues.filter(p=>--p.time>0);
    const box=world.s.boxes[0], socket=world.puzzle.socket;
    const milo=world.s.chars[1];
    if(box&&this.crateX!==undefined&&box.x!==this.crateX&&milo.pushing&&world.s.frame%6===0){
      this.plume(milo.x+milo.w/2,milo.y+milo.h,1.05,milo.face);
      this.plume(box.x+box.w/2,box.y+box.h,.85,milo.face);
    }
    this.crateX=box?.x;
    if(world.seated&&!this.seated&&box&&socket){
      this.plume(box.x+box.w/2,box.y+box.h,2);
      this.cues.push({x:box.x+box.w/2,y:box.y+box.h-15,time:26,color:world.puzzle.accent});
    }
    this.seated=world.seated;
    for(const [i,sw] of (world.lv.switches??[]).entries()){
      const active=world.sealActive(i);
      if(active&&!this.seals[i]){
        const door=world.id===3&&i===0?world.s.doors.find(d=>d.id==="stone-gate"):undefined;
        this.cues.push({x:sw.x*TILE+16,y:(sw.y+1)*TILE-8,gate:door&&door.x+door.w/2,time:38,color:world.puzzle.accent});
      }
      this.seals[i]=active;
    }
    for(const c of world.s.chars){
      const event=c.who===1?"jump-big":"jump-small";
      if(world.s.events.includes(event))this.plume(c.x+c.w/2,c.y+c.h+4,c.who===1?1.3:.65);
      if(c.grounded&&!this.grounded[c.who]&&this.falling[c.who]>90){
        this.plume(c.x+c.w/2,c.y+c.h,c.who===1?1.65:.92);
      }
      this.grounded[c.who]=c.grounded;this.falling[c.who]=c.vy;
    }
  }
  private templeGateBackground(){
    const g=this.g, img=this.gateBackdrop;
    // Crop at the original resolution, so the image stays sharp on dense displays.
    const zoom=Math.max(this.w/img.naturalWidth,this.h/img.naturalHeight);
    const w=img.naturalWidth*zoom,h=img.naturalHeight*zoom;
    g.drawImage(img,(this.w-w)*.5,(this.h-h)*.5,w,h);
  }
  private templeGateBlock(x:number,y:number,surface:boolean){
    const g=this.g;
    // One opaque bitmap for each solid collision cell. A visual mirror adds variety without a second asset.
    if((x/TILE+y/TILE*3)%3===1){
      g.save();g.translate(x+TILE,y);g.scale(-1,1);g.drawImage(this.gateBlock,0,0,TILE,TILE);g.restore();
    }else g.drawImage(this.gateBlock,x,y,TILE,TILE);
    if(!surface){g.fillStyle="#27231424";g.fillRect(x,y,TILE,TILE);}
  }
  private paintedTerrain(room:TreasureRoom){
    // Join contiguous collision cells into one painted piece. Collision stays on
    // its original grid, while the room art no longer exposes a square grid.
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
      if(kind===2){
        const opening=room.opening;
        const deck=opening?.special?(opening.id<=12?"canopy-deck":"ruins-deck"):opening?.id===1&&y===courtyard.bankRow?"terrain-cornice":"terrain-rootwalk";
        paintedPlatform(this.g,deck,first,top,width,opening?.special?15:11);
      }
      else if(buried(x))paintedPlatform(this.g,"terrain-face",first,top,width,TILE);
      else {
        if(supported(x))paintedPlatform(this.g,"terrain-face",first,top+4,width,TILE-4);
        paintedPlatform(this.g,supported(x)||y===room.rows-1?"terrain-bank":"terrain-cornice",first,top,width,TILE);
      }
      x=end;
    }
  }
  private text(s:string,x:number,y:number,size:number,color:string) {
    const g=this.g;g.font="800 "+size+"px system-ui";g.textAlign="center";
    g.lineWidth=2.6;g.strokeStyle="#17352d";g.strokeText(s,x,y);
    g.fillStyle=color;g.fillText(s,x,y);
  }
  private openingProps(room:TreasureRoom){
    const g=this.g,o=room.opening;
    if(!o)return;
    const device=(site:readonly [number,number],art:string,label:string,lit=false,w=28,h=28)=>{
      const x=(site[0]+.5)*TILE,y=site[1]*TILE;
      painted(g,art,x-w/2,y-h,w,h);
      this.text(label,x,y-h-8,8,lit?"#d7f8aa":"#ffe5b6");
    };
    const toggle=(site:readonly [number,number],name:string,on:boolean,enabled=true)=>{
      const x=(site[0]+.5)*TILE,y=site[1]*TILE-18;
      g.save();
      // Shape, color and a word distinguish states even when the room is zoomed out.
      g.fillStyle=on?"#d5ff91":"#ffd27a";
      g.strokeStyle="#17352d";g.lineWidth=2;
      g.shadowColor=on?"#a7ff58":"#ffbf52";g.shadowBlur=enabled?10:0;
      g.beginPath();g.roundRect(x-11,y-9,22,18,5);g.fill();g.stroke();
      g.shadowBlur=0;g.strokeStyle="#17352d";g.lineWidth=2.5;
      g.beginPath();
      if(on){g.moveTo(x-5,y);g.lineTo(x-1,y+4);g.lineTo(x+6,y-5);}
      else{g.moveTo(x-5,y);g.lineTo(x+5,y);}
      g.stroke();g.restore();
      this.text(name+" · "+(on?"ON":enabled?"OFF":"LOCKED"),x,y-13,8,on?"#e1ffac":"#ffe5b6");
    };
    const stone=o.stoneSites;
    if(o.id===1){
      const phase=o.courtyardPhase;
      if(phase===1){painted(g,"guide-headstep",133,142,55,44);this.text("S / ↓ · HEAD-STEP",5.4*TILE,208,9,"#e4ffb9");}
      if(phase===2){painted(g,"guide-throw",369,123,57,40);device(courtyard.throwMark,"boost","S · PICK UP / THROW",false,35,7);}
      if(o.courtyardBridgeTicks>0&&o.courtyardBridgeTicks<18){
        const width=2*TILE*o.courtyardBridgeTicks/18;
        paintedPlatform(g,"terrain-cornice",(courtyard.gapTo+1)*TILE-width,courtyard.bankRow*TILE,width,11);
      }
      toggle(courtyard.lever,o.courtyardSwitch?"SWITCH":"↓ · SWITCH",o.courtyardSwitch,phase>=3);
    }else if(o.isTotem){
      device([0,8],"stopper",o.totemSafe?"DARTS OFF":"DART TOTEM",o.totemSafe,24,47);
      device(totemSites.brace,"boost",o.braced?"SHIELD UP":"S · SHIELD",o.braced,35,8);
      device(totemSites.launch,"boost","S · THROW TO VINE",o.totemVine,32,7);
      const t=room.s.chars[0];
      g.save();g.strokeStyle="#4d5e35";g.lineWidth=4;g.beginPath();g.moveTo(275,32);
      if(o.totemSwing)g.lineTo(t.x+t.w/2,t.y+3);else g.lineTo(265,182);
      g.stroke();g.restore();
      device(totemSites.toss,"boost","↓ · LURE SNAKE",o.totemVine,32,8);
      device(totemSites.bait,"plate",o.totemSafe?"PLATE HELD":"SNAKE PLATE",o.totemSafe,32,7);
      device(totemSites.lever,"seal",o.totemChest?"GATE OPEN":"S · HEAVY LEVER",o.totemChest,18,20);
      g.save();g.translate(o.snakeX,8*TILE);g.scale(o.snakeDirection,1);
      painted(g,"jungle-snake",-17,-14,34,14);g.restore();
      g.save();g.strokeStyle="#ffcb76";g.lineWidth=2;
      for(const x of o.totemDarts){g.beginPath();g.moveTo(x-9,totemSites.emitter[1]);g.lineTo(x+6,totemSites.emitter[1]);g.stroke();}
      g.restore();
    }else if(o.isOvergrown){
      device(overgrown.ladderDrop,"boost",o.overgrownLadder?"LADDER DOWN":"↓ · DROP LADDER",o.overgrownLadder,35,8);
      g.save();g.strokeStyle="#635436";g.lineWidth=3;
      for(const lift of room.s.lifts){
        const x=lift.x+lift.w/2;g.beginPath();g.moveTo(x,25);g.lineTo(x,lift.y+1);g.stroke();
        this.text(lift.id==="counter-left"?"MILO · COUNTERWEIGHT":"TOTO · LIFT",x,lift.y-17,8,"#fff1ba");
      }
      g.restore();
      if(o.overgrownLadder){
        painted(g,"rope-ladder",(overgrown.ladder+.5)*TILE-9,4*TILE,18,3*TILE);
        this.text("W · CLIMB",(overgrown.ladder+.5)*TILE,7*TILE-14,8,"#e4ffb9");
      }
    }else if(o.isGatehouse){
      for(const [i,gong] of gatehouse.gongs.entries()){
        const ticks=o.gatehouseTicks[i],lit=ticks>0;
        device(gong.launch,"boost","↓ · GONG "+(i+1),false,28,8);
        const gx=(gong.target[0]+.5)*TILE,gy=gong.target[1]*TILE-18;
        g.save();g.shadowColor=lit?"#ecff86":"#ffcf67";g.shadowBlur=lit?13:4;
        painted(g,"coconut-gong",gx-11,gy-12,22,24);g.restore();
        this.text("GONG "+(i+1)+(lit?" · ON":""),gx,gy-15,8,lit?"#e1ffac":"#ffe5b6");
        if(lit){
          const x=(i===0?8.5:14.5)*TILE,y=4*TILE+13;
          g.fillStyle="#183c31";g.fillRect(x-18,y,36,5);
          g.fillStyle="#f7d279";g.fillRect(x-17,y+1,34*ticks/gatehouse.ticks,3);
        }
      }
    }else if(stone){
      device(stone.launch,"boost","↓ · COCONUT",o.sunlight,32,8);
      toggle(stone.target,"COCONUT TRIGGER",o.sunShot);
      toggle(stone.lever,"IRON GATE",o.sunlight,o.sunShot);
      device(stone.socket,"socket",o.bridge?"BRIDGE SET":"STONE PLATE",o.bridge,48,9);
    }else if(o.isArchway){
      device(archway.stone,"socket",o.archStone?"BOULDER SET":"BOULDER PLATE",o.archStone,42,9);
      if(!o.archHead)this.text(!o.archTotoStep?"TOTO · ↓ HEAD-STEP":"MILO · S HEAD-STEP",4.5*TILE,166,9,"#e4ffb9");
      device(archway.launch,"boost","S · PICK UP / THROW",o.archHead,32,7);
      device(archway.landing,"plate",o.archBridge?"BRIDGE OPEN":"THROW LANDING",o.archBridge,32,7);
      toggle(archway.gong,"↓ · GONG IN FLIGHT",o.archGong,o.archStone);
    }
    if(o.special){
      const trial=o.special, map=trial.map;
      const center=(x:number)=>(x+.5)*TILE;
      for(const n of map.nodes){
        const ready=trial.hasAll(n.needs), lit=trial.has(n.id);
        const action=n.kind==="vine"||n.kind==="throw"?"MILO · S · ":n.kind==="lever"||n.kind==="shot"||n.kind==="zip"?n.who?"S · ":"↓ · ":"";
        const object=n.kind==="stone"||n.kind==="fall"?"socket":n.kind==="hold"?"plate":n.kind==="lever"?"seal":"boost";
        const thin=object!=="seal";
        device(n.at,object,lit?n.label+" ✓":ready?action+n.label:n.label+" · LOCKED",lit,32,thin?8:20);
        if(n.kind==="shot"&&n.target){
          const x=center(n.target[0]),y=n.target[1]*TILE-18;
          g.save();g.shadowColor=lit?"#eaff82":"#efb256";g.shadowBlur=lit?11:3;
          painted(g,"coconut-gong",x-10,y-9,20,22);g.restore();
        }
        if(n.kind==="vine"||n.kind==="zip"){
          const x=center(n.at[0]),y=n.at[1]*TILE-9;
          const ex=n.target?center(n.target[0]):x,ey=n.target?n.target[1]*TILE-25:y;
          g.save();g.strokeStyle="#527541";g.lineWidth=3;g.lineCap="round";g.beginPath();
          g.moveTo(x,n.kind==="zip"?y-40:Math.max(0,y-128));
          g.quadraticCurveTo((x+ex)/2,y-24,ex,ey);g.stroke();g.restore();
        }
        const timer=trial.timer(n.id);
        if(timer>0&&n.ticks){
          const x=center(n.at[0]),y=n.at[1]*TILE-30;
          g.fillStyle="#314b3d";g.fillRect(x-15,y,30,4);g.fillStyle="#f3c577";g.fillRect(x-14,y+1,28*timer/n.ticks,2);
        }
      }
      for(const [x,lo,hi,needs] of map.ladders){
        const on=trial.hasAll(needs);
        g.save();g.globalAlpha=on?1:.22;painted(g,"rope-ladder",center(x)-8,hi*TILE,16,(lo-hi)*TILE);g.restore();
      }
      for(const l of room.s.lifts)if(l.id.startsWith("swing-log")){
        g.save();g.strokeStyle="#746445";g.lineWidth=2;
        for(const x of [l.x+6,l.x+l.w-6]){g.beginPath();g.moveTo(x,12);g.lineTo(x,l.y);g.stroke();}
        g.restore();
      }
      for(const [i,s] of trial.snakes.entries()){
        const d=map.snakes[i];g.save();g.translate(s.x,d.row*TILE);g.scale(s.direction,1);painted(g,"jungle-snake",-14,-13,28,13);g.restore();
      }
      for(const d of map.darts)painted(g,"stopper",center(d.from)-10,d.row*TILE-44,20,44);
      g.save();g.strokeStyle="#ffe1a0";g.lineWidth=2;
      for(const d of trial.darts){g.beginPath();g.moveTo(d.x-d.direction*9,d.y);g.lineTo(d.x+d.direction*6,d.y);g.stroke();}
      g.restore();
      for(const [i,r] of trial.rollers.entries())if(r.active||trial.has(map.rollers[i].node))painted(g,"block-heavy",r.x-15,map.rollers[i].row*TILE-26,30,26);
      if(map.pool){
        const [lo,hi,row]=map.pool,x=lo*TILE,y=row*TILE-20;
        g.fillStyle="#4db0b688";g.fillRect(x,y,(hi-lo+1)*TILE,20);
        g.fillStyle="#8bdfd9";g.fillRect(x,y,(hi-lo+1)*TILE,2);
        this.text("TOTO NEEDS A RIDE",(lo+hi+1)*TILE/2,y-5,8,"#caffef");
      }
      if(map.shield&&!trial.shield)this.text("S · SHIELD",80,6*TILE-26,8,"#ffe19b");
      if(trial.shield){
        const m=room.s.chars[1];
        g.save();g.strokeStyle="#f3ce78";g.lineWidth=2;g.beginPath();g.ellipse(m.x+m.w/2,m.y+m.h*.58,m.w/2+6,m.h*.45,0,0,Math.PI*2);g.stroke();g.restore();
      }
    }
    for(const crack of room.s.breaks)if(!crack.broken)this.text("S · BREAK",crack.x+crack.w/2,Math.max(16,crack.y-12),8,"#ffda94");
    const c=o.coconut;
    if(c){
      g.save();g.translate(c.x,c.y);
      if(c.flash>0){g.globalAlpha=c.flash*.83;painted(g,"spark",-14,-14,28,28);g.globalAlpha=1;}
      g.rotate(c.angle);g.scale(c.scaleX,c.scaleY);
      painted(g,"coconut",-8,-8,16,16);g.restore();
    }
  }
  private drawMiloHold(room:TreasureRoom,reduced:boolean){
    const g=this.g,o=room.opening,m=room.s.chars[1],motion=o?.carryMotion;
    if(!motion||motion.holder!==1)return {milo:false,toto:false};
    const {phase,frame,duration,face}=motion;
    const bob=reduced||Math.abs(m.vx)<=9?0:Math.sin(frame*.39)*.9;
    const moving=Math.abs(m.vx)>9;
    const carryWalk=moving&&!reduced?Math.floor(room.s.frame/7)%4:-1;
    const next=phase==="pickup"?(frame<duration*.64?"milo-pickup":"milo-hold-a")
      :phase==="windup"?"milo-toss-wind"
      :phase==="release"?(frame<duration*.56?"milo-toss-release":"milo-toss-recover")
      :phase==="setdown"?(o?.carried?"milo-pickup":"milo-toss-recover")
      :carryWalk===0?"milo-hold-a":carryWalk===2?"milo-hold-b":"milo-toss-wind";
    if(!hasPainted(next))return {milo:false,toto:false};
    g.save();g.translate(m.x+m.w/2,m.y+m.h+bob);g.scale(face,1);
    if(!reduced&&phase==="windup")g.rotate(-.10*frame/duration);
    if(!reduced&&phase==="release")g.rotate(.06*(1-frame/duration));
    // Fixed foot anchor across the sheet; the airborne Toto uses his own sprite
    // beginning on the same simulation tick as Milo's open-hand pose.
    painted(g,next,-30,-78,100,80);
    g.restore();
    return {milo:true,toto:!!o?.carried&&phase!=="release"};
  }
  draw(room:TreasureRoom, active:0|1|null,t:number,scene:Scene,beat:number,reduced:boolean) {
    this.prepareFrame();
    const g=this.g;g.save();
    const {exit}=room.lv, exitX=exit.x*TILE, exitW=exit.w*TILE, exitCenter=exitX+exitW/2;
    const accent=room.puzzle.accent;
    if(!reduced && (scene==="intro"||scene==="outro")){
      const zoom=scene==="intro"?1+.21*(1-smooth(beat/sceneSeconds.intro)):1+.36*smooth(beat/.74);
      const focus=scene==="intro"?room.s.chars[room.puzzle.first].x+18:exitCenter;
      g.translate(focus,214);g.scale(zoom,zoom);g.translate(-focus,-214);
    }
    const first=room.id===1&&!room.expedition;
    if(room.opening?.id===1)this.templeGateBackground();
    else if(room.opening?.id===2)paintedCover(g,"temple-gallery",this.w,this.h);
    else if(room.opening?.id===3)paintedCover(g,"temple-lower",this.w,this.h);
    else if(room.opening?.special)paintedCover(g,room.opening.id<=12?"chapter-canopy":room.opening.id<=18?"chapter-ruins":"chapter-sanctum",this.w,this.h);
    else if(room.expedition){
      const stage=Number(room.lv.id.slice(2));
      if(stage===24)g.drawImage(this.vaultBackdrop,0,0,this.w,this.h);
      else paintedCover(g,stage<=6?"temple-interior":stage<=16?"temple-gallery":"temple-lower",this.w,this.h);
    }
    else if(first)this.templeGateBackground();
    else if(room.id===12)g.drawImage(this.vaultBackdrop,0,0,this.w,this.h);
    else paintedCover(g,room.id>=9?"temple-lower":room.id>=6?"temple-gallery":"temple-interior",this.w,this.h);
    if(room.expedition)this.paintedTerrain(room);
    else for(let y=0;y<room.rows;y++)for(let x=0;x<room.cols;x++){
      const kind=room.tileAt(x,y);
      if(kind===1)this.templeGateBlock(x*TILE,y*TILE,room.tileAt(x,y-1)!==1);
      if(kind===3)glass(g,x*TILE,y*TILE);
      if(kind===2)painted(g,"ledge",x*TILE,y*TILE,TILE,9);
    }
    const floor=(exit.y+exit.h)*TILE;
    const arrived=room.s.chars.filter(c=>c.inExit).length;
    const claimed=scene==="win"||(scene==="outro"&&beat>=treasureReadyAt);
    treasureArt(g,exitCenter,floor,claimed,exitW);
    const treasureLabelX=Math.max(58,Math.min(this.w-58,exitCenter));
    this.text(claimed?"TREASURE FOUND":!room.switched?"SEALED TREASURE":
      arrived===1?"WAITING · 1 / 2":"CLAIM TOGETHER",treasureLabelX,floor-49,9,room.switched?accent:"#ffe2a6");
    for(const gate of room.s.doors){
      const closed=gate.h-gate.open;
      if(closed<=0)continue;
      g.save();g.beginPath();g.rect(gate.x,gate.y,gate.w,closed);g.clip();
      painted(g,"portcullis",gate.x,gate.y-gate.open,gate.w,gate.h);g.restore();
    }
    if(room.expedition&&room.trial){
      const model=room.expedition, trial=room.trial;
      for(const gate of model.gates){
        const body=room.s.doors.find(d=>d.id===gate.id)!;
        const y=gate.lane===0?model.shelf*TILE:8*TILE;
        const x=body.x+body.w/2;
        const label=panelLabel(gate.needs);
        this.text(gate.id==="reunion"&&model.lift&&!room.liftDocked?"LIFT":label,x,y-74,8,room.linkActive(gate.id)?"#b9ed99":"#ffdb99");
      }
      if(model.counter){
        const x=model.reverse?this.w-38:38;
        painted(g,"socket",x-30,8*TILE-10,60,10);
        this.text("H · HEAVY SOCKET",x+(model.reverse?-25:25),8*TILE-68,9,room.stoneParked?"#c8f595":"#ffce83");
      }
      if(model.lift){
        const lift=room.s.lifts[0],x=lift.x+lift.w/2,hero=room.s.chars[1-model.top];
        const aboard=!!room.liftUnder(hero);
        this.text(room.liftDocked?"LIFT DOCKED":room.liftCalled?"RISING":aboard&&trial.complete
          ?(hero.who===0?"↓":"E")+" · RIDE LIFT":"TREASURE LIFT",x,lift.y-62,9,trial.complete?"#c8f595":"#ffce83");
      }
      for(const node of model.panels){
        const x=(node.x+.5)*TILE, floor=node.floor*TILE, lit=trial.flags.has(node.key);
        const active=onPanel(room.s.chars[node.owner],node);
        const ready=condition(node.needs,trial.flags);
        const heroColor=node.owner===0?"#bcffe3":"#ffce83";
        const suffix=node.mode==="hold"?" plate":node.mode==="toggle"?" lever":" seal";
        g.save();
        g.globalAlpha=lit||active?1:.75;
        painted(g,node.mode==="hold"?"plate":node.mode==="toggle"?"socket":"seal",x-14,
          floor-(node.mode==="hold"?9:27),28,node.mode==="hold"?8:26);
        g.restore();
        this.text(node.key+suffix,x,floor-56,9,lit?"#c8f595":heroColor);
        if(node.needs)this.text(panelLabel(node.needs),x,floor-45,8,ready?"#d3eeb9":"#ffcf9d");
        if(active&&node.mode!=="hold"){
          const msg=ready?(node.owner===0?"↓":"S")+(lit&&node.mode!=="toggle"?" · lit":" · use")
            :"Needs "+panelLabel(node.needs);
          this.text(msg,x,floor-68,9,ready?"#eaffc4":"#ffda98");
        }
      }
    }
    this.openingProps(room);
    const socket=room.puzzle.socket;
    if(socket){
      const x=socket.x*TILE,y=socket.y*TILE;
      painted(g,"socket",x,y+51,64,13);
      if(!room.seated)this.text("STONE SOCKET",x+32,y-9,10,accent);
    }
    for(const [i,sw] of (room.lv.switches??[]).entries()){
      const x=sw.x*TILE+16,f=(sw.y+1)*TILE,lit=room.sealActive(i),ready=room.sealReady(i);
      g.save();g.globalAlpha=lit?1:ready?.88:.65;
      painted(g,"seal",x-12,f-25,24,25);g.restore();
      this.text(lit?"✓":room.id===3?(i===0?"I":"II"):"SEAL",x,f-28,9,lit?"#cbf799":ready?accent:"#e1e4d3");
    }
    for(const [i,star] of room.lv.stars.entries())if(!room.s.stars[i]){
      const x=star.x*TILE+16,y=star.y*TILE+17+(reduced?0:Math.sin(t*4)*2);
      const openingGem=room.opening?["gem-red","gem-blue","gem-pink"][i]:undefined;
      painted(g,openingGem??"relic",x-10,y-10,20,20);
    }
    if(!room.expedition&&room.id===3)this.text("WEST POWER",4.5*TILE,7*TILE-7,9,room.relayEastReady?accent:"#c4cca6");
    if(!room.expedition&&room.id===5){
      this.text("HOLD",5.5*TILE,7*TILE-8,9,room.s.pressed[0]?accent:"#bbd7a6");
      this.text("SCOUT ROUTE",7.4*TILE,5*TILE-8,8,"#b8e2a4");
    }
    if(!room.expedition&&room.id===12){
      const dark="#748876";
      this.text("GOLD PLATE",20.0*TILE,80,9,room.vaultUpperReady||room.switched?accent:dark);
      this.text("WEST VAULT",1.5*TILE,24,10,room.switched?accent:dark);
      this.text("GROUND ROUTE",2.0*TILE,178,9,accent);
    }
    for(const b of room.s.breaks)crackedDoor(g,b,reduced,room.opening?.id===1?"courtyard-crate":room.opening?.id===4?"terrain-bank":undefined);
    for(const [i,b] of (room.lv.buttons??[]).entries())plate(g,b,room.s.pressed[i],b.heavy?"#ffd162":room.puzzle.accent);
    for(const crate of room.s.boxes)if(!crate.gone)stone(g,crate);
    for(const l of room.s.lifts){
      if(l.id.startsWith("swing-log")||room.opening?.id===12)paintedPlatform(g,"canopy-deck",l.x,l.y,l.w,14);
      else liftPlatform(g,l,reduced?1:.5+.5*Math.sin(t*5));
    }
    for(const [i,k] of room.s.guards.entries()){
      const seen=room.s.caught?.guard===i;
      lanternBeam(g,room,i,seen);
      sentinel(g,k,room.s.frame,seen,reduced);
    }
    const boostSite=room.puzzle.boost;
    if(boostSite){
      const x=boostSite.stand,y=8*TILE;
      const ready=room.boostReady;
      g.save();
      g.globalAlpha=ready?1:.70;painted(g,"boost",x-23,y-7,46,10);g.restore();
      if(!room.boost&&!room.goals[0])this.text(ready?"BOOST READY":"MILO",x,y-8,9,ready?accent:"#d1d5b7");
      g.restore();
    }
    const pair=scene==="play"?stackPair(room.s.chars):undefined;
    const order=pair?[room.s.chars[pair.base],room.s.chars[pair.top]]:[...room.s.chars].reverse();
    const stackY=pair?this.actors.stackOffset(order[0],t,reduced,room.motionContext(order[0])):0;
    const carrying=scene==="play"?this.drawMiloHold(room,reduced):{milo:false,toto:false};
    for(const c of order){
      if(c.who===1?carrying.milo:carrying.toto)continue;
      const low=c.who===0&&room.inLowPassage(c.x,c.y,c.w,c.y+c.h);
      if(low){g.save();g.beginPath();g.rect(0,c.y+c.h-TILE,this.w,TILE);g.clip();}
      const context=room.motionContext(c);
      if(scene==="outro"||scene==="win"){
        const other=room.s.chars[c.who===0?1:0];
        const center=c.x+c.w/2,left=center<=other.x+other.w/2;
        // Do not overlap or disappear into the reward. Keep the finish-side spacing.
        const maxApproach=Math.min(16,exitW*.16);
        const dx=Math.max(-maxApproach,Math.min(maxApproach,exitCenter+(left?-24:24)-center));
        context.duoExit={dx,face:dx<0?-1:1};
      }
      if(pair?.top===c.who)context.stackY=stackY;
      this.actors.draw(c,scene==="play"?t:beat,active===c.who,scene,low,reduced,context);
      if(low)g.restore();
    }
    if(!reduced)for(const cue of this.cues){
      const p=cue.time/38, spread=1-p,r=7+13*spread;
      g.save();g.globalAlpha=Math.min(1,p*1.5);
      painted(g,"spark",cue.x-r/2,cue.y-r/2,r,r);
      if(cue.gate!==undefined){
        const x=cue.x+(cue.gate-cue.x)*smooth(spread*1.9),y=cue.y+(18-cue.y)*smooth(spread*1.9);
        painted(g,"spark",x-4,y-4,8,8);
      }
      g.restore();
    }
    if(scene==="outro"&&!reduced&&beat>=treasureReadyAt){
      const p=clamp((beat-treasureReadyAt)/.65);
      g.save();g.globalAlpha=1-p;
      const w=21+32*p;
      painted(g,"spark",exitCenter-w/2,floor-43-w/2-8*p,w,w);g.restore();
    }
    if(!reduced)for(const p of this.dust){
      g.globalAlpha=p.life/p.max*.34;
      painted(g,"spark",p.x-2,p.y-2,4,4);
    }
    g.globalAlpha=1;
    if(scene==="play"&&room.s.frame<160)for(const c of room.s.chars)this.text(c.who===1?"MILO":"TOTO",c.x+c.w/2,c.y-(c.who===1?14:9),10,c.who===1?"#ffdb89":"#d5f19f");
    g.restore();
    if(!reduced&&(scene==="intro"||scene==="outro")){
      const p=scene==="intro"?clamp((sceneSeconds.intro-beat)/.5):clamp(beat/.38)*clamp((sceneSeconds.outro-beat)/.38);
      g.fillStyle="#102019";g.fillRect(0,0,this.w,p*15);g.fillRect(0,this.h-p*15,this.w,p*15);
    }
  }
}
