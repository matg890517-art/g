import { TILE } from "../sim/types";
import { Actors, drawBoostHands } from "./actor";
import backdrop from "./art/temple.webp";
import vaultBackdrop from "./art/sunstone-vault-chamber.webp";
import firstBackdrop from "./art/temple-gate-backdrop.webp";
import firstBlock from "./art/temple-gate-block.webp";
import { clamp, smooth, sceneSeconds } from "./choreography";
import { glass, lanternBeam, liftPlatform, sentinel } from "./sentinel";
import { crackedDoor, exitLeaves, plate, stone } from "./objects";
import { roomWorld, type TreasureRoom } from "./room";
import { stackPair } from "./stack";
import { paintCrystal } from "./crystal";

const TAU=Math.PI*2;
// Preserve the simulation's logical coordinates; rasterize at the actual display density.
export function backingSize(cssWidth:number,cssHeight:number,deviceScale:number){
  const scale=Math.min(3,Math.max(1,deviceScale||1));
  return {width:Math.max(1,Math.round(cssWidth*scale)),height:Math.max(1,Math.round(cssHeight*scale))};
}

export type Scene="intro"|"play"|"outro"|"win";
export class View {
  private g:CanvasRenderingContext2D;
  private background=document.createElement("canvas");
  private readonly gateBackdrop=new Image();
  private readonly vaultBackdrop=new Image();
  private readonly gateBlock=new Image();
  private cave=document.createElement("canvas");
  get crystalArt(){return this.cave.toDataURL("image/webp",.87);}
  private actors:Actors;
  private w:number;
  private h:number;
  private cssW=0;
  private cssH=0;
  private cues:{x:number;y:number;gate?:number;time:number;color:string}[]=[];
  private seals:boolean[]=[];
  private pressed:boolean[]=[];
  private grounded=[true,true];
  private falling=[0,0];
  private crateX:number|undefined;
  private seated=false;
  private dust:{x:number;y:number;vx:number;vy:number;life:number;max:number}[]=[];
  constructor(private canvas:HTMLCanvasElement) {
    this.g=canvas.getContext("2d",{alpha:false})!;
    this.actors=new Actors(this.g);
    this.w=canvas.width;this.h=canvas.height;
    this.background.width=this.w;this.background.height=this.h;
    this.paint();
    this.cave.width=this.w;this.cave.height=this.h;paintCrystal(this.cave.getContext("2d")!,this.w,this.h);
    const rect=canvas.getBoundingClientRect();
    this.cssW=rect.width;this.cssH=rect.height;
    new ResizeObserver(([entry])=>{
      this.cssW=entry.contentRect.width;this.cssH=entry.contentRect.height;
    }).observe(canvas);
  }
  private prepareFrame(){
    const {width,height}=backingSize(this.cssW||this.w,this.cssH||this.h,window.devicePixelRatio);
    if(this.canvas.width!==width)this.canvas.width=width;
    if(this.canvas.height!==height)this.canvas.height=height;
    this.g.setTransform(width/this.w,0,0,height/this.h,0,0);
    this.g.imageSmoothingEnabled=true;
    this.g.imageSmoothingQuality="high";
  }
  async load(){
    const painted=new Image();painted.src=backdrop;
    this.gateBackdrop.src=firstBackdrop;
    this.gateBlock.src=firstBlock;
    this.vaultBackdrop.src=vaultBackdrop;
    await Promise.all([painted.decode(),this.gateBackdrop.decode(),this.gateBlock.decode(),this.vaultBackdrop.decode(),this.actors.load()]);
    const g=this.background.getContext("2d")!;
    g.drawImage(painted,0,0,this.w,this.h);
    g.fillStyle="#15433c38";g.fillRect(0,0,this.w,this.h);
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
        const door=world.s.doors[world.id===3&&i===0?1:0];
        this.cues.push({x:sw.x*TILE+16,y:(sw.y+1)*TILE-8,gate:door.x+door.w/2,time:38,color:world.puzzle.accent});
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
  private tile(x:number,y:number,surface:boolean,palette:readonly string[],crystal=false){
    const g=this.g, size=TILE, tint=(Math.floor(x/32)*13+Math.floor(y/32)*17)%3;
    g.fillStyle=crystal?"#232744":"#293d32";g.fillRect(x,y,size,size);
    g.fillStyle=palette[tint];g.fillRect(x+1.2,y+1.1,29.7,29.9);
    g.fillStyle=crystal?"#bedcfb80":"#e6d3a980";g.fillRect(x+3,y+3,26,2);
    g.fillStyle="#302e1d6d";g.fillRect(x+3,y+26,26,4);
    g.strokeStyle="#2d443054";g.lineWidth=1.3;
    g.beginPath();g.moveTo(x+4,y+16);g.lineTo(x+14,y+14);g.lineTo(x+19,y+18);g.stroke();
    if(surface&&crystal){
      g.fillStyle="#7699c5";g.fillRect(x,y,32,5);
      g.fillStyle="#bae7fa";g.fillRect(x,y,31,1.3);
      g.beginPath();g.moveTo(x+5,y+2);g.lineTo(x+9,y+8);g.lineTo(x+13,y+3);g.fill();
    }else if(surface){
      g.fillStyle="#576946";g.fillRect(x,y,32,6);
      g.fillStyle="#84b34d";g.fillRect(x,y,32,3);
      g.fillStyle="#c3ce76";g.fillRect(x+2,y,25,1);
      g.fillStyle="#71934f";g.beginPath();g.ellipse(x+7,y+3,4,2+(x%3),.19,0,TAU);g.fill();
    }
  }
  private text(s:string,x:number,y:number,size:number,color:string) {
    const g=this.g;g.font="800 "+size+"px system-ui";g.textAlign="center";
    g.lineWidth=2.6;g.strokeStyle="#17352d";g.strokeText(s,x,y);
    g.fillStyle=color;g.fillText(s,x,y);
  }
  draw(room:TreasureRoom, active:0|1|null,t:number,scene:Scene,beat:number,reduced:boolean) {
    this.prepareFrame();
    const g=this.g;g.save();
    const {exit}=room.lv, exitX=exit.x*TILE, exitW=exit.w*TILE, exitCenter=exitX+exitW/2;
    const accent=room.puzzle.accent, crystal=roomWorld(room.id)===2;
    if(!reduced && (scene==="intro"||scene==="outro")){
      const zoom=scene==="intro"?1+.21*(1-smooth(beat/sceneSeconds.intro)):1+.36*smooth(beat/.74);
      const focus=scene==="intro"?room.s.chars[room.puzzle.first].x+18:exitCenter;
      g.translate(focus,214);g.scale(zoom,zoom);g.translate(-focus,-214);
    }
    const first=room.id===1;
    if(first)this.templeGateBackground();
    else if(room.id===12)g.drawImage(this.vaultBackdrop,0,0,this.w,this.h);
    else g.drawImage(crystal?this.cave:this.background,0,0);
    if(!crystal&&room.id!==1&&room.id!==12){
      const tint=g.createLinearGradient(0,0,this.w,this.h);
      tint.addColorStop(0,room.id===2?"#15574934":"#fdb34e42");
      tint.addColorStop(1,room.id===2?"#12344734":"#4f39272b");
      g.fillStyle=tint;g.fillRect(0,0,this.w,this.h);
    }
    for(let i=0;i<16;i++){
      const x=(i*83+t*(3+i%4))%this.w,y=52+(i*49)%179+Math.sin(t*.9+i)*5;
      g.fillStyle=crystal?(i%2?"#a4dcff82":"#d4aaff80"):(i%2?"#ffe7a386":"#e4ffc480");g.beginPath();g.arc(x,y,1+(i%3)*.26,0,TAU);g.fill();
    }
    for(let y=0;y<room.rows;y++)for(let x=0;x<room.cols;x++){
      const kind=room.tileAt(x,y);
      if(kind===1){
        const surface=room.tileAt(x,y-1)!==1;
        if(first)this.templeGateBlock(x*TILE,y*TILE,surface);
        else this.tile(x*TILE,y*TILE,surface,room.puzzle.palette,crystal);
      }
      if(kind===3)glass(g,x*TILE,y*TILE);
      if(kind===2){
        g.fillStyle=crystal?"#323459":"#49372c";g.fillRect(x*TILE,y*TILE,TILE,9);
        g.fillStyle=crystal?"#778cbf":"#b28859";g.fillRect(x*TILE+1,y*TILE+2,TILE-2,5);
        g.fillStyle=accent;g.fillRect(x*TILE,y*TILE,TILE,2);
        g.fillStyle="#f6d39e";g.fillRect(x*TILE+5,y*TILE+4,3,2);
        g.fillRect(x*TILE+24,y*TILE+4,3,2);
      }
    }
    const floor=(exit.y+exit.h)*TILE, archTop=floor-88;
    g.fillStyle=crystal?"#26274b":"#143f34";g.beginPath();g.roundRect(exitX+5,archTop,exitW-10,88,[22,22,0,0]);g.fill();
    const exitGlow=g.createRadialGradient(exitCenter,floor-25,5,exitCenter,floor-29,59);
    exitGlow.addColorStop(0,room.switched?(crystal?"#72dbffad":"#fff3a2aa"):(crystal?"#7674bc5f":"#869a685f"));exitGlow.addColorStop(1,"#b4ee9900");
    g.fillStyle=exitGlow;g.fillRect(exitX,archTop-9,exitW,97);
    g.strokeStyle=room.switched?accent:"#a49470";g.lineWidth=3;
    g.beginPath();g.roundRect(exitX+9,archTop+4,exitW-18,84,[19,19,0,0]);g.stroke();
    const arrived=room.s.chars.filter(c=>c.inExit).length;
    const exitOpened=scene==="win"?1:scene==="outro"?smooth((beat-.23)/.46):0;
    exitLeaves(g,exitX+12,archTop+7,exitW-24,81,exitOpened,accent);
    const exitGate=room.s.doors.find(gate=>gate.id==="exit-gate");
    this.text(arrived===2?"TOGETHER":arrived===1?"WAITING · 1 / 2":!room.switched?"EXIT":
      exitGate&&exitGate.open<exitGate.h?"OPENING":"EXIT READY",exitCenter,archTop-8,10,room.switched?accent:"#ffe2a6");
    for(const gate of room.s.doors){
      const closed=gate.h-gate.open, live=room.linkActive(gate.id);
      g.fillStyle=live?accent:"#62775a";g.fillRect(gate.x-3,gate.y+10,gate.w+6,12);
      g.fillStyle="#233c31";g.fillRect(gate.x+4,gate.y+12,gate.w-8,7);
      g.fillStyle=live?accent:"#bfa172";g.fillRect(gate.x+gate.w/2-1.5,gate.y+13,3,5);
      if(closed>.04){
        g.fillStyle="#482f22";g.fillRect(gate.x,gate.y+22,gate.w,Math.max(0,closed-22));
        g.fillStyle="#ae9565";for(let x=gate.x+4;x<gate.x+gate.w;x+=6)g.fillRect(x,gate.y+22,2,Math.max(0,closed-22));
        if(closed>22){
          g.fillStyle=live?accent:"#b8a269";g.fillRect(gate.x,gate.y+closed-4,gate.w,4);
        }
      }
    }
    const socket=room.puzzle.socket;
    if(socket){
      const x=socket.x*TILE,y=socket.y*TILE;
      g.save();g.setLineDash([5,4]);g.lineWidth=2;g.strokeStyle=room.seated?"#d0f197":accent;g.strokeRect(x+1,y,62,63);g.restore();
      if(!room.seated)this.text("STONE SOCKET",x+32,y-9,10,accent);
    }
    for(const [i,sw] of (room.lv.switches??[]).entries()){
      const x=sw.x*TILE+16,f=(sw.y+1)*TILE,lit=room.sealActive(i),ready=room.sealReady(i);
      g.fillStyle="#263f2d";g.fillRect(x-12,f-7,24,7);
      g.fillStyle=lit?"#c4ef99":ready?accent:"#7a8778";g.fillRect(x-10,lit?f-5:f-10,20,5);
      g.fillStyle=lit?"#ddffbc":ready?"#fff1cb":"#bec7b8";g.fillRect(x-3,lit?f-5:f-10,6,2);
      this.text(lit?"✓":room.id===3?(i===0?"I":"II"):"SEAL",x,f-26,11,lit?"#cbf799":ready?accent:"#e1e4d3");
    }
    for(const [i,star] of room.lv.stars.entries())if(!room.s.stars[i]){
      const x=star.x*TILE+16,y=star.y*TILE+17+Math.sin(t*4)*2;
      g.beginPath();for(let j=0;j<10;j++){const a=j*TAU/10-Math.PI/2,r=j%2?4.8:10;const px=x+r*Math.cos(a),py=y+r*Math.sin(a);j?g.lineTo(px,py):g.moveTo(px,py);}
      g.closePath();g.fillStyle="#ffd760";g.fill();g.strokeStyle="#82582a";g.lineWidth=1.35;g.stroke();
    }
    if(room.id===3)this.text("WEST POWER",4.5*TILE,7*TILE-7,9,room.relayEastReady?accent:"#c4cca6");
    if(room.id===5){
      this.text("HOLD",5.5*TILE,7*TILE-8,9,room.s.pressed[0]?accent:"#bbd7a6");
      this.text("SCOUT ROUTE",7.4*TILE,5*TILE-8,8,"#b8e2a4");
    }
    if(room.id===12){
      // A fixed overhead circuit makes the remote pressure-plate connection readable.
      const live=room.vaultUpperReady||room.switched, dark="#748876";
      g.save();g.strokeStyle=live?"#ffcf70":"#81917b68";g.lineWidth=live?2:1.3;g.setLineDash([5,4]);
      g.beginPath();g.moveTo(20.5*TILE,3.55*TILE);g.lineTo(20.5*TILE,23);g.lineTo(8.5*TILE,23);g.lineTo(8.5*TILE,39);g.stroke();g.restore();
      this.text("GOLD PLATE",20.0*TILE,80,9,live?accent:dark);
      this.text("WEST VAULT",1.5*TILE,24,10,room.switched?accent:dark);
      this.text("GROUND ROUTE",2.0*TILE,178,9,accent);
    }
    for(const b of room.s.breaks)crackedDoor(g,b,reduced);
    for(const [i,b] of (room.lv.buttons??[]).entries())plate(g,b,room.s.pressed[i],b.heavy?"#ffd162":room.puzzle.accent);
    for(const crate of room.s.boxes)if(!crate.gone)stone(g,crate,crystal);
    for(const l of room.s.lifts)liftPlatform(g,l,reduced?1:.5+.5*Math.sin(t*5));
    for(const [i,k] of room.s.guards.entries()){
      const seen=room.s.caught?.guard===i;
      lanternBeam(g,room,i,seen);
      sentinel(g,k,room.s.frame,seen,reduced);
    }
    const boostSite=room.puzzle.boost,hand=room.hand;
    if(boostSite){
      const x=boostSite.stand,y=8*TILE;
      const ready=room.boostReady;
      g.save();
      g.fillStyle=ready?"#ffd066":"#7c9758";g.strokeStyle="#423b21";g.lineWidth=2;
      g.beginPath();g.ellipse(x,y-2,23,5,0,0,TAU);g.fill();g.stroke();
      if(!room.boost&&!room.goals[0])this.text(ready?"BOOST READY":"MILO",x,y-8,9,ready?accent:"#d1d5b7");
      g.restore();
    }
    const pair=scene==="play"?stackPair(room.s.chars):undefined;
    const order=pair?[room.s.chars[pair.base],room.s.chars[pair.top]]:[...room.s.chars].reverse();
    const stackY=pair?this.actors.stackOffset(order[0],t,reduced,room.motionContext(order[0])):0;
    for(const c of order){
      const low=c.who===0&&room.inLowPassage(c.x,c.y,c.w,c.y+c.h);
      if(low){g.save();g.beginPath();g.rect(0,c.y+c.h-TILE,this.w,TILE);g.clip();}
      const context=room.motionContext(c);
      if(scene==="outro"||scene==="win"){
        const other=room.s.chars[c.who===0?1:0];
        const center=c.x+c.w/2,left=center<=other.x+other.w/2;
        const dx=exitCenter+(left?-9:9)-center;
        context.duoExit={dx,face:dx<0?-1:1};
      }
      if(pair?.top===c.who)context.stackY=stackY;
      this.actors.draw(c,scene==="play"?t:beat,active===c.who,scene,low,reduced,context);
      if(low)g.restore();
      if(c.who===1&&hand&&room.boost&&scene==="play")drawBoostHands(g,c,hand,room.boost.tick);
    }
    if(!reduced)for(const cue of this.cues){
      const p=cue.time/38,spread=1-p;
      g.save();g.globalAlpha=Math.min(1,p*1.3);g.lineWidth=1.8;g.strokeStyle=cue.color;
      g.beginPath();g.arc(cue.x,cue.y,5+24*spread,0,TAU);g.stroke();
      if(cue.gate!==undefined){
        g.beginPath();g.arc(cue.gate,18,9+15*spread,0,TAU);g.stroke();
        const starX=cue.x+(cue.gate-cue.x)*smooth(spread*1.9);
        const starY=cue.y+(18-cue.y)*smooth(spread*1.9);
        g.fillStyle=cue.color;g.beginPath();g.arc(starX,starY,3,0,TAU);g.fill();
      }
      g.restore();
    }
    if(scene==="outro"&&!reduced){
      const p=clamp(beat/.65)*(1-clamp((beat-1.30)/.8));
      for(let i=0;i<17;i++){
        const a=i*2.4,d=5+Math.max(0,beat-.14)*(12+i%5*7), y=198+Math.sin(a)*d-beat*13;
        g.fillStyle=`rgba(255,220,110,${p*(.50+(i%3)*.20)})`;
        g.beginPath();g.arc(exitCenter+Math.cos(a)*d,y,1.15+i%3*.45,0,TAU);g.fill();
      }
    }
    if(!reduced)for(const p of this.dust){g.globalAlpha=p.life/p.max*.65;g.fillStyle="#d8c99c";g.beginPath();g.arc(p.x,p.y,1.4+(1-p.life/p.max)*2,0,TAU);g.fill();}
    g.globalAlpha=1;
    if(scene==="play"&&room.s.frame<160)for(const c of room.s.chars)this.text(c.who===1?"MILO":"TOTO",c.x+c.w/2,c.y-(c.who===1?14:9),10,c.who===1?"#ffdb89":"#d5f19f");
    g.restore();
    if(!reduced&&(scene==="intro"||scene==="outro")){
      const p=scene==="intro"?clamp((sceneSeconds.intro-beat)/.5):clamp(beat/.38)*clamp((sceneSeconds.outro-beat)/.38);
      g.fillStyle="#102019";g.fillRect(0,0,this.w,p*15);g.fillRect(0,this.h-p*15,this.w,p*15);
    }
  }
}
