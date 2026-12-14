import { CampaignPlay } from "./campaign-play";
import type { Campaign } from "./campaign-data";
import { TILE, type CharState, type CharInput, type Body, type Who } from "../sim/types";
import { rectHit, overlap1, T, type World } from "../sim/world";
import { courtyard } from "./opening-entrance";
import { sunlitSites } from "./opening-sunlit";
import { totemSites } from "./opening-totem";
import { stackPair } from "./stack";
import { OpeningCoconut } from "./opening-coconut";
import { overgrown } from "./opening-bridge";
import { gatehouse } from "./opening-gatehouse";
import { archway } from "./opening-archway";
type Site=readonly [column:number,floor:number];
export type OpeningId=1|2|3|4|5|6;
export type TraversalId=OpeningId|7|8|9|10|11|12|13|14|15|16|17|18|19|20|21|22|23|24;

type Pair=[CharInput,CharInput];
const still:CharInput={L:false,R:false,J:false,K:false};
const cx=(a:Body)=>a.x+a.w/2;
const face=(c:CharState)=>c.face;
const at=(c:CharState,site:Site,reach=19)=>c.grounded && c.y+c.h===site[1]*TILE && Math.abs(cx(c)-(site[0]+.5)*TILE)<=reach;
const stop=(c:CharState)=>{c.vx=0;c.vy=0;c.rx=0;c.ry=0;c.coyote=0;c.jumpBuf=0;};
export type CarryMotion={holder:Who;phase:"pickup"|"hold"|"windup"|"release"|"setdown";frame:number;duration:number;face:1|-1};
type XY=readonly [number,number];
type Grip={holder:Who;phase:"pickup"|"hold"|"windup"|"setdown";frame:number;face:1|-1;origin:XY;rest:XY};
const carryFrames={pickup:8,hold:1,windup:12,release:8,setdown:8};
const mix=(a:number,b:number,t:number)=>Math.round(a+(b-a)*t);

export class OpeningPlay {
  archStone=false;
  archHead=false;
  archTotoStep=false;
  archGong=false;
  archBridge=false;
  private archThrow=false;
  get isArchway(){return this.id===6;}
  totemDarts:number[]=[];
  totemSafe=false;
  totemVine=false;
  totemChest=false;
  totemSwing=0;
  private totemSwingStart:XY=[0,0];
  snakeX:number=totemSites.biteMin;
  snakeDirection=1;
  private snakeBait=0;
  private totemShot=false;
  private totemThrow=false;
  get isTotem(){return this.id===3;}
  gatehouseTicks=[0,0];
  private gatehousePassed=[false,false];
  overgrownLadder=false;
  get isOvergrown(){return this.id===4;}
  get overgrownPlate(){
    const [left]=this.room.s.lifts,m=this.room.s.chars[1];
    return this.isOvergrown&&!!left&&m.grounded&&m.y+m.h===left.y&&cx(m)>=left.x&&cx(m)<=left.x+left.w;
  }
  private overgrownClimbing=false;
  get isGatehouse(){return this.id===5;}
  courtyardSwitch=false;
  private courtyardLanding=false;
  courtyardBridge=false;
  courtyardBridgeTicks=0;
  private courtyardThrow=false;
  private miloMounted=false;
  private miloBank=false;
  private totoMounted=false;
  get courtyardPhase(){return !this.miloBank?1:!this.courtyardLanding?2:!this.courtyardBridge?3:4;}

  sunlight=false;
  sunShot=false;
  bridge=false;
  braced=false;
  thrown=0;
  private grip?:Grip;
  private followthrough?:CarryMotion;
  private lastHolder?:XY;
  private throwingFace:1|-1=1;
  private carryObstructed=false;
  private readonly coconutToss=new OpeningCoconut();
  get coconut(){return this.coconutToss.pose;}
  private action="";
  private touchingSwitch=false;
  readonly special?:CampaignPlay;
  constructor(readonly id:TraversalId,readonly room:World,level?:Campaign){if(level)this.special=new CampaignPlay(level,room);}
  get stoneSites(){return this.id===2?sunlitSites:undefined;}

  get carried(){return this.grip?.holder===1;}
  get totoHolding(){return this.grip?.holder===0;}
  get carryMotion():CarryMotion|undefined{
    const g=this.grip;
    return g?{holder:g.holder,phase:g.phase,frame:g.frame,duration:carryFrames[g.phase],face:g.face}:this.followthrough;
  }
  get ready(){if(this.special)return this.special.ready;if(this.id===1)return this.courtyardBridge&&!!this.room.s.breaks[0]?.broken;if(this.isGatehouse)return this.gatehousePassed.every(Boolean);if(this.isOvergrown)return this.overgrownLadder&&this.room.s.breaks.every(b=>b.broken);if(this.isTotem)return this.totemChest;if(this.isArchway)return this.archBridge&&this.archGong;return this.bridge&&this.room.s.breaks.every(b=>b.broken);}
  link(id:string){
    if(this.special)return this.special.door(id);
    if(id==="mossy-stone")return this.archStone;
    if(id==="mossy-arch")return this.archBridge&&this.archGong;
    if(id==="totem-lane")return this.totemSafe;
    if(id==="totem-treasure")return this.totemChest;
    if(id==="counter-left"||id==="counter-right")return this.overgrownPlate;
    if(id.startsWith("timed-shutter-"))return this.gatehouseTicks[Number(id.at(-1))]>0;
    if(id==="sun-shutter")return this.sunlight;
    return false;
  }
  extraTile(x:number,y:number) {
    if(this.special)return this.special.tile(x,y);
    if(this.isArchway&&this.archStone&&y===7&&x===9)return 2;
    if(this.isArchway&&this.archBridge&&y===6&&x>=archway.gapFrom&&x<=archway.gapTo)return 2;
    if(this.id===1&&this.courtyardBridgeTicks>=18&&y===courtyard.bankRow&&x>=courtyard.gapFrom&&x<=courtyard.gapTo)return 2;
    const b=this.stoneSites?.bridge;
    if(b&&this.bridge&&y===b.row&&x>=b.start&&x<b.end)return 2;
    return 0;
  }
  private positionSafe(c:CharState,x:number,y:number,partner?:CharState){
    return !this.room.solidIn(x,y,c.w,c.h)
      && !this.room.s.boxes.some(b=>!b.gone&&rectHit(x,y,c.w,c.h,b.x,b.y,b.w,b.h))
      && (!partner||!rectHit(x,y,c.w,c.h,partner.x,partner.y,partner.w,partner.h));
  }
  private mount(who:Who,pair:Pair){
    const rider=this.room.s.chars[who],base=this.room.s.chars[1-who],move=pair[base.who];
    if(this.grip||this.thrown||!rider.grounded||!base.grounded||Math.abs(cx(rider)-cx(base))>54
      ||Math.abs(rider.y+rider.h-base.y-base.h)>1||Math.abs(base.vx)>1||move.L||move.R||move.J)return false;
    const x=Math.round(cx(base)-rider.w/2),y=base.y-rider.h;
    // Require headroom and an unobstructed approach; do not phase through a low ceiling.
    for(let row=rider.y-1;row>=y;row--)if(!this.positionSafe(rider,rider.x,row))return false;
    for(let col=Math.min(rider.x,x);col<=Math.max(rider.x,x);col++)if(!this.positionSafe(rider,col,y))return false;
    rider.x=x;rider.y=y;stop(rider);rider.grounded=true;this.special?.onMount(who);
    if(this.isArchway&&who===0&&base.y+base.h===8*TILE)this.archTotoStep=true;
    if(this.isArchway&&who===1&&base.y+base.h===6*TILE&&this.archTotoStep)this.archHead=true;
    if(this.id===1){
      if(who===1&&rider.x<6*TILE&&base.y+base.h===8*TILE)this.miloMounted=true;
      if(who===0&&rider.x<6*TILE&&base.y+base.h===8*TILE)this.totoMounted=true;
    }
    return true;
  }
  private handSpot(payload:CharState,holder:CharState,dir:1|-1,windup=0):XY{
    const reach=holder.who===1?mix(3,8,windup):3;
    const x=dir>0?holder.x+holder.w+reach:holder.x-payload.w-reach;
    const y=holder.who===1?holder.y+mix(21,10,windup):holder.y+holder.h-payload.h-7;
    return [x,y];
  }
  private footing(payload:CharState,holder:CharState,spot:XY):XY|undefined{
    const [x,y]=spot;
    if(y<0||!this.positionSafe(payload,x,y,holder))return;
    // Probe only a short drop. This rejects open ledges and holds just below a solid ceiling.
    const savedX=payload.x,savedY=payload.y;
    let rest:XY|undefined;
    payload.x=x;
    try{
      for(let test=y;test<=y+TILE+5&&test+payload.h<=this.room.H;test++){
        if(!this.positionSafe(payload,x,test,holder))break;
        payload.y=test;
        if(this.room.blockedBelow(payload)){rest=[x,test];break;}
      }
    }finally{payload.x=savedX;payload.y=savedY;}
    return rest;
  }
  private findRest(g:Grip,payload:CharState,holder:CharState):XY|undefined{
    for(const dir of [g.face,-g.face] as const){
      const spot=this.handSpot(payload,holder,dir as 1|-1);
      // Try nearby clear footing, not the far side of a wall.
      for(let d=0;d<=12;d++){
        const x=spot[0]+dir*d;
        if(!this.positionSafe(payload,x,spot[1],holder))break;
        const rest=this.footing(payload,holder,[x,spot[1]]);
        if(rest)return rest;
      }
    }
  }
  private startGrip(who:Who){
    const holder=this.room.s.chars[who],payload=this.room.s.chars[1-who];
    if(this.grip||this.thrown||this.braced||holder.kickT||!holder.grounded||!payload.grounded
      ||Math.abs(cx(holder)-cx(payload))>54||Math.abs(holder.y+holder.h-payload.y-payload.h)>1)return;
    const dir=(cx(payload)>=cx(holder)?1:-1) as 1|-1;
    const [x,y]=this.handSpot(payload,holder,dir);
    if(!this.positionSafe(payload,x,y,holder))return;
    // Sweep the pickup route up, then across; never take someone through stone.
    for(let row=payload.y-1;row>=y;row--)if(!this.positionSafe(payload,payload.x,row,holder))return;
    for(let col=Math.min(payload.x,x);col<=Math.max(payload.x,x);col++)if(!this.positionSafe(payload,col,y,holder))return;
    holder.face=dir;
    this.followthrough=undefined;
    this.coconutToss.cancelWindup();
    this.grip={holder:who,phase:"pickup",face:dir,frame:0,origin:[payload.x-holder.x,payload.y-holder.y],rest:[payload.x,payload.y]};
    stop(payload);payload.grounded=false;
    if(who===0)stop(holder);
    this.action="boost_attach";
  }
  private carryAction(who:Who){
    const g=this.grip;
    if(!g){this.startGrip(who);return;}
    if(g.holder!==who||g.phase==="windup"||g.phase==="setdown")return;
    const payload=this.room.s.chars[1-who],holder=this.room.s.chars[who];
    g.phase=who===1?"windup":"setdown";g.frame=0;
    g.origin=[payload.x-holder.x,payload.y-holder.y];
    if(who===0)stop(holder);
  }
  private drop(g:Grip,payload:CharState,holder:CharState,preferred?:XY){
    let rest=preferred??this.findRest(g,payload,holder);
    if(!rest&&this.footing(payload,holder,g.rest))rest=g.rest;
    if(!rest&&this.lastHolder){
      // A step into a blind wall or off the bank can't trap the carried hero.
      [holder.x,holder.y]=this.lastHolder;stop(holder);
      holder.grounded=this.room.blockedBelow(holder);
      rest=this.findRest(g,payload,holder)??g.rest;
    }
    if(rest&&this.positionSafe(payload,rest[0],rest[1],holder))[payload.x,payload.y]=rest;
    stop(payload);payload.grounded=this.room.blockedBelow(payload);
    this.grip=undefined;
    this.followthrough={holder:g.holder,phase:"setdown",face:g.face,frame:0,duration:carryFrames.setdown};
  }
  private canTurnGrip(g:Grip,payload:CharState,holder:CharState,wind:number){
    const from=this.handSpot(payload,holder,g.face,wind),to=this.handSpot(payload,holder,holder.face,wind);
    // The grip can change hands through Milo’s silhouette, never through the room geometry.
    for(let x=Math.min(from[0],to[0]);x<=Math.max(from[0],to[0]);x++)
      if(!this.positionSafe(payload,x,to[1]))return false;
    return !!this.footing(payload,holder,this.handSpot(payload,holder,holder.face));
  }
  canShiftCarry(dir:number){
    const g=this.grip;
    if(!g||g.holder!==1)return true;
    const [payload,holder]=this.room.s.chars;
    const oldX=holder.x;
    const deltaWind=g.phase==="windup"?Math.min(1,(g.frame+1)/carryFrames.windup):0;
    holder.x+=dir;
    try{
      const [x,y]=this.handSpot(payload,holder,g.face,deltaWind);
      if(this.positionSafe(payload,x,y,holder)&&this.findRest(g,payload,holder))return true;
      // A blocked forward hand may remain on the same side, but never snap through walls.
      if(holder.face!==g.face&&this.canTurnGrip(g,payload,holder,deltaWind))return true;
      this.carryObstructed=true;
      return false;
    }finally{holder.x=oldX;}
  }
  private tickCarry(){
    if(this.followthrough&&++this.followthrough.frame>=this.followthrough.duration)this.followthrough=undefined;
    const g=this.grip;
    if(!g)return;
    const holder=this.room.s.chars[g.holder],payload=this.room.s.chars[1-g.holder];
    if(this.carryObstructed){this.drop(g,payload,holder);return;}
    const frame=g.phase==="hold"?0:++g.frame;
    const t=Math.min(1,frame/carryFrames[g.phase]);
    const wind=g.phase==="windup"?t:0;
    // During a turn the carry side follows the holder, unless a wall blocks the hand on that side.
    if(g.holder===1&&g.phase!=="pickup"&&holder.face!==g.face&&this.canTurnGrip(g,payload,holder,wind))g.face=holder.face;
    const goal=this.handSpot(payload,holder,g.face,wind);
    const rest=this.findRest(g,payload,holder);
    let x=goal[0],y=goal[1];
    if(g.phase==="pickup"){
      x=mix(holder.x+g.origin[0],x,t);y=mix(holder.y+g.origin[1],y,t);
    }else if(g.phase==="setdown"&&rest){
      x=mix(holder.x+g.origin[0],rest[0],t);y=mix(holder.y+g.origin[1],rest[1],t);
    }
    if(!holder.grounded||!rest||!this.positionSafe(payload,x,y,holder)){this.drop(g,payload,holder,rest);return;}
    g.rest=rest;
    payload.x=x;payload.y=y;stop(payload);payload.grounded=false;
    if(g.phase==="pickup"&&t===1){g.phase="hold";g.frame=0;}
    else if(g.phase==="setdown"&&t===1){this.drop(g,payload,holder,rest);}
    else if(g.phase==="windup"&&t===1){
      // Release from the last clear hand pose at the animation contact beat.
      if(g.face!==holder.face||!this.positionSafe(payload,x+g.face*7,y-4,holder)){
        this.drop(g,payload,holder,rest);return;
      }
      this.grip=undefined;this.throwingFace=g.face;this.thrown=42;this.special?.onThrow(holder);
      this.archThrow=this.isArchway&&this.archStone&&this.archHead&&g.face===1&&holder.y+holder.h===6*TILE&&cx(holder)>=12*TILE&&cx(holder)<14*TILE;
      this.totemThrow=this.isTotem&&g.face===1&&holder.y+holder.h===8*TILE&&cx(holder)>=4*TILE&&cx(holder)<9*TILE;
      this.courtyardThrow=this.id===1&&this.miloBank&&holder.y+holder.h===courtyard.bankRow*TILE&&g.face===1&&cx(holder)>=12*TILE&&cx(holder)<14*TILE;
      payload.vx=g.face*190;payload.vy=-425;payload.cut=true;payload.grounded=false;
      this.followthrough={holder:1,phase:"release",frame:0,duration:carryFrames.release,face:g.face};
      this.action="boost_release";
    }
  }
  private throwCoconut(target?:Site,airAim=false){
    const t=this.room.s.chars[0];
    return !this.grip&&this.coconutToss.start(t,target?{x:(target[0]+.5)*TILE,y:target[1]*TILE-18}:undefined,airAim);
  }
  private get roomSwitch():Site|undefined {
    return this.stoneSites?.lever;
  }
  private toggleRoomSwitch(){
    if(this.stoneSites&&this.sunShot)this.sunlight=!this.sunlight;
    else return false;
    this.action="switch";return true;
  }
  private coconutContact(point:{x:number;y:number}){
    if(this.special)return this.special.projectile(point);
    if(this.isArchway&&this.archStone){
      const [x,y]=archway.gong;
      if(Math.abs(point.x-(x+.5)*TILE)<=10&&Math.abs(point.y-(y*TILE-18))<=12){
        this.archGong=true;this.action="switch";return true;
      }
    }
    if(this.isTotem&&this.totemVine&&this.totemShot){
      const [x,y]=totemSites.bait;
      if(Math.abs(point.x-(x+.5)*TILE)<=10&&Math.abs(point.y-(y*TILE-18))<=12){
        this.snakeBait=174;this.totemShot=false;return true;
      }
    }
    if(this.isGatehouse)return gatehouse.gongs.some(({target:[x,y]},i)=>{
      if(Math.abs(point.x-(x+.5)*TILE)>10||Math.abs(point.y-(y*TILE-18))>12)return false;
      this.gatehouseTicks[i]=gatehouse.ticks;this.action="switch";return true;
    });
    if(this.stoneSites){
      const [x,y]=this.stoneSites.target;
      if(Math.abs(point.x-(x+.5)*TILE)>10||Math.abs(point.y-(y*TILE-18))>12)return false;
      this.sunShot=true;this.action="switch";return true;
    }
    const s=this.roomSwitch;
    return !!s&&Math.abs(point.x-(s[0]+.5)*TILE)<=10
      &&Math.abs(point.y-(s[1]*TILE-18))<=12&&this.toggleRoomSwitch();
  }
  private miloSpecial(pair:Pair){
    const [t,m]=this.room.s.chars;
    if(this.grip){this.carryAction(1);return;}
    if(this.special?.act(1,()=>false))return;
    if(this.special?.map.nodes.some(n=>n.kind==="head"&&n.who===1&&at(m,n.at,30))&&this.mount(1,pair)){this.action="boost_attach";return;}
    if(this.isTotem&&!this.totemSafe&&at(m,totemSites.brace)){
      if(!this.braced){this.braced=true;this.action="switch";return;}
      this.braced=false;
      if(cx(t)>cx(m)&&Math.abs(cx(t)-cx(m))<=54){
        this.startGrip(1);
        if(this.carried)return;
      }
      this.action="switch";return;
    }
    if(this.isTotem&&this.totemSafe&&at(m,totemSites.lever)){
      this.totemChest=true;this.action="switch";return;
    }
    if(((this.id===1&&m.y+m.h===8*TILE&&cx(m)>=4.5*TILE&&cx(m)<6*TILE)||(this.isArchway&&this.archTotoStep&&!this.archHead&&m.y+m.h===6*TILE))&&this.mount(1,pair)){this.action="boost_attach";return;}
    const reach=T.kickReach,hx=m.face>0?m.x+m.w:m.x-reach;
    const kickable=[...this.room.s.breaks.filter(b=>!b.broken),
      ...this.room.s.boxes.filter(b=>!b.gone&&!b.big)]
      .some(b=>rectHit(hx,m.y+14,reach,m.h-14,b.x,b.y,b.w,b.h));
    if(!kickable&&Math.abs(cx(t)-cx(m))<=54){
      this.startGrip(1);
      if(this.carried)return;
    }
    pair[1].K=true;
  }
  private totoAction(pair:Pair){
    const t=this.room.s.chars[0],stone=this.stoneSites;
    if(this.grip||this.special?.moving)return;
    if(this.special?.act(0,p=>this.throwCoconut(p)))return;
    if(this.id===1&&this.courtyardLanding&&at(t,courtyard.lever,24)){
      this.courtyardSwitch=true;this.courtyardBridge=true;this.action="switch";return;
    }
    if(this.isArchway&&this.thrown&&this.archThrow){this.throwCoconut(archway.gong,true);return;}
    if(this.isOvergrown&&!this.overgrownLadder&&at(t,overgrown.ladderDrop,19)){
      this.overgrownLadder=true;this.action="switch";return;
    }
    if(this.isTotem&&this.totemVine&&at(t,totemSites.toss,23)){this.totemShot=this.throwCoconut(totemSites.bait)||this.totemShot;return;}
    if(this.isGatehouse){
      const gong=gatehouse.gongs.find(g=>at(t,g.launch,22));
      if(gong){this.throwCoconut(gong.target);return;}
    }
    if(stone&&at(t,stone.launch,22)){this.throwCoconut(stone.target);return;}
    if(this.mount(0,pair)){this.coconutToss.cancelWindup();this.action="boost_attach";}
    else this.throwCoconut();
  }
  before(pair:Pair):Pair{
    this.action="";this.carryObstructed=false;
    if(this.room.s.status!=="play")return pair;
    const [t,m]=this.room.s.chars;
    if(pair[1].C)this.carryAction(1);
    if(pair[0].C&&!pair[1].C)this.carryAction(0);
    if(pair[1].H&&this.mount(1,pair))this.action="boost_attach";
    if(pair[1].A)this.miloSpecial(pair);
    if(pair[0].A)this.totoAction(pair);
    const plan:Pair=[{...pair[0],K:false},{...pair[1]}];
    if(this.braced&&this.isTotem)plan[1]={...still};
    if(this.grip){
      const g=this.grip,holder=this.room.s.chars[g.holder],payload=this.room.s.chars[1-g.holder];
      this.lastHolder=[holder.x,holder.y];stop(payload);
      plan[0]={...still};
      if(g.holder===0){stop(holder);plan[1]={...still};}
      else {plan[1].J=false;plan[1].K=false;}
    }else if(this.thrown)plan[0]={...plan[0],L:this.throwingFace<0,R:this.throwingFace>0,J:false};
    if(this.isTotem&&this.totemSwing){
      const u=Math.min(1,this.totemSwing/25);
      const [sx,sy]=this.totemSwingStart;
      const tx=Math.round(sx+(344-sx)*u-t.w/2),ty=Math.round(sy+(152-sy)*u-Math.sin(Math.PI*u)*32);
      stop(t);
      while(t.y!==ty&&this.room.stepY(t,Math.sign(ty-t.y))){}
      while(t.x!==tx&&this.room.stepX(t,Math.sign(tx-t.x),0)){}
      if(++this.totemSwing>25){this.totemSwing=0;t.vx=55;}
      plan[0]={...still};
    }
    if(this.isOvergrown){
      const [,right]=this.room.s.lifts;
      if(this.overgrownLadder&&!this.overgrownPlate)right.y1=7*TILE;
      const ladderX=(overgrown.ladder+.5)*TILE;
      if(this.overgrownLadder&&!pair[1].L&&!pair[1].R&&Math.abs(cx(m)-ladderX)<=18
        &&m.y+m.h>4*TILE&&(pair[1].J||this.overgrownClimbing)){
        stop(m);plan[1]={...still};this.overgrownClimbing=true;
        if(pair[1].J)for(let i=0;i<3&&m.y+m.h>4*TILE;i++)this.room.stepY(m,-1);
      }else this.overgrownClimbing=false;
    }
    const perched=stackPair(this.room.s.chars);
    if(perched)plan[perched.base].J=false;
    if(this.special&&!this.grip)this.special.before(plan);
    return plan;
  }
  private tickTotem(t:CharState,m:CharState){
    if(this.totemThrow&&this.thrown&&cx(t)>=8*TILE&&t.y+t.h<218){
      this.totemVine=true;this.totemSwing=1;this.totemSwingStart=[cx(t),t.y];
      this.totemThrow=false;this.thrown=0;
    }
    if(t.grounded||!this.thrown)this.totemThrow=false;
    if(this.totemSafe)this.totemDarts=[];
    else {
      const [start,y]=totemSites.emitter;
      if(this.room.s.frame%86===68)this.totemDarts.push(start);
      this.totemDarts=this.totemDarts.flatMap(px=>{
        const x=px+7;
        if(x>=9.5*TILE||this.room.solidIn(x,y-2,6,4)
          ||rectHit(px,y-3,14,6,m.x,m.y,m.w,m.h))return [];
        if(rectHit(px,y-2,12,4,t.x,t.y,t.w,t.h)){
          this.room.s.status="caught";return [];
        }
        return [x];
      });
    }
    if(this.totemSafe)return;
    const bait=(totemSites.bait[0]+.5)*TILE;
    if(this.snakeBait>0){
      this.snakeBait--;
      this.snakeDirection=Math.sign(bait-this.snakeX)||this.snakeDirection;
      this.snakeX+=this.snakeDirection*Math.min(2.1,Math.abs(bait-this.snakeX));
      if(this.snakeX===bait){this.totemSafe=true;this.braced=false;this.action="switch";}
    }else {
      this.snakeX+=1.35*this.snakeDirection;
      if(this.snakeX>=totemSites.biteMax||this.snakeX<=totemSites.biteMin)this.snakeDirection*=-1;
    }
  }
  after(){
    const [t,m]=this.room.s.chars;
    if(this.id===1){
      if(this.courtyardBridge&&this.courtyardBridgeTicks<18)this.courtyardBridgeTicks++;
      if((this.miloMounted&&m.grounded&&m.y+m.h===6*TILE&&cx(m)>=6*TILE)
        ||(this.totoMounted&&t.grounded&&t.y+t.h===6*TILE&&cx(t)>=6*TILE))this.miloBank=true;
      if(this.courtyardThrow&&t.grounded){
        if(t.y+t.h===6*TILE&&cx(t)>=courtyard.landing[0]*TILE){this.courtyardLanding=true;this.action="switch";}
        this.courtyardThrow=false;
      }
      if(!this.thrown)this.courtyardThrow=false;
    }
    if(this.isArchway){
      const b=this.room.s.boxes[0],x=(archway.stone[0]+.5)*TILE;
      if(!this.archStone&&this.archHead&&b?.grounded&&b.y+b.h===8*TILE&&Math.abs(cx(b)-x)<=29){this.archStone=true;this.action="switch";}
      if(this.archThrow&&t.grounded){
        if(t.y+t.h===6*TILE&&cx(t)>=archway.landing[0]*TILE){this.archBridge=true;this.action="switch";}
        this.archThrow=false;
      }
      if(!this.thrown)this.archThrow=false;
    }
    if(this.isTotem)this.tickTotem(t,m);
    if(this.isOvergrown&&this.overgrownClimbing){m.vy=0;m.ry=0;}
    if(this.isGatehouse)for(const [i,d] of this.room.s.doors.entries()){
      if(this.gatehouseTicks[i]>0)this.gatehouseTicks[i]--;
      if(m.x>=d.x+d.w)this.gatehousePassed[i]=true;
    }
    if(this.special){
      this.special.after(this.thrown>0,!!this.carried);
      if(this.special.moving)this.thrown=0;
      if(this.special.changed){this.action="switch";this.special.changed=false;}
    }
    if(this.thrown&&(t.grounded||--this.thrown<=0))this.thrown=0;
    this.tickCarry();
    const stone=this.stoneSites, site=this.roomSwitch;
    if(site){
      const touching=this.room.s.chars.some(c=>at(c,site,this.touchingSwitch?19:12));
      if(!touching)this.touchingSwitch=false;
      else if(!this.touchingSwitch)this.touchingSwitch=this.toggleRoomSwitch();
    }
    this.coconutToss.step(t,this.room,p=>this.coconutContact(p));
    if(stone){
      const cube=this.room.s.boxes[0],gem=this.room.lv.stars[1];
      if(cube&&!cube.gone&&cube.vy>0&&gem&&!this.room.s.stars[1]
        &&rectHit(cube.x,cube.y,cube.w,cube.h,gem.x*TILE+6,gem.y*TILE+6,20,20)){
        this.room.s.stars[1]=true;this.room.s.events.push("star");
      }
    }
    if(stone&&this.sunlight&&!this.bridge){
      const b=this.room.s.boxes[0],[x,floor]=stone.socket;
      if(b&&!b.gone&&b.grounded&&b.y+b.h===floor*TILE&&b.x<x*TILE+24&&b.x+b.w>x*TILE+8){
        this.bridge=true;this.action="switch";
      }
    }
    if(this.action)this.room.s.events.push(this.action);
  }
}
