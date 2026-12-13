import { TILE, type CharState, type CharInput, type Body, type Who } from "../sim/types";
import { rectHit, overlap1, T, type World } from "../sim/world";
import { entranceSteps, entranceVine } from "./opening-entrance";
import { sunlitSites } from "./opening-sunlit";
import { totemSites } from "./opening-totem";
import { stackPair } from "./stack";
import { OpeningCoconut } from "./opening-coconut";
import { gallerySites } from "./opening-gallery";
import { canopySites } from "./opening-canopy";
import { vaultSites } from "./opening-vault";
import { RoutePlay } from "./route-play";
import type { Route, Site } from "./temple-routes";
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
  vine=false;
  private vineRamp=false;
  sunlight=false;
  bridge=false;
  braced=false;
  quiet=false;
  rising=false;
  ladder=false;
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
  readonly route?:RoutePlay;
  constructor(readonly id:TraversalId,readonly room:World,route?:Route){if(route)this.route=new RoutePlay(route,room);}
  get vineSites(){return this.id===1?{vine:entranceVine,steps:entranceSteps}:this.id===5?canopySites:undefined;}
  get stoneSites(){return this.id===2?sunlitSites:this.id===4?gallerySites:undefined;}
  get chamberSites(){return this.id===3?totemSites:this.id===6?vaultSites:undefined;}
  get carried(){return this.grip?.holder===1;}
  get totoHolding(){return this.grip?.holder===0;}
  get carryMotion():CarryMotion|undefined{
    const g=this.grip;
    return g?{holder:g.holder,phase:g.phase,frame:g.frame,duration:carryFrames[g.phase],face:g.face}:this.followthrough;
  }
  get ready(){if(this.route)return this.route.ready;return this.vineSites?this.vineRamp&&!!this.room.s.breaks[0]?.broken:this.stoneSites?this.bridge&&this.room.s.breaks.every(b=>b.broken):this.ladder;}
  link(id:string){
    if(this.route)return this.route.link(id);
    if(id==="sun-shutter")return this.sunlight;
    if(id==="dart-lane")return this.braced||this.quiet;
    if(id==="relay-lift")return this.rising;
    return false;
  }
  extraTile(x:number,y:number) {
    if(this.route)return this.route.tile(x,y);
    if(this.vineRamp&&this.vineSites?.steps.some(p=>p[0]===x&&p[1]===y))return 2;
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
    rider.x=x;rider.y=y;stop(rider);rider.grounded=true;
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
      this.grip=undefined;this.throwingFace=g.face;this.thrown=42;
      payload.vx=g.face*190;payload.vy=-425;payload.cut=true;payload.grounded=false;
      this.followthrough={holder:1,phase:"release",frame:0,duration:carryFrames.release,face:g.face};
      this.action="boost_release";
    }
  }
  private throwCoconut(target?:Site){
    const t=this.room.s.chars[0];
    return !this.grip&&this.coconutToss.start(t,target?{x:(target[0]+.5)*TILE,y:target[1]*TILE-18}:undefined);
  }
  private get roomSwitch():Site|undefined {
    return this.vineSites?.vine??this.stoneSites?.target??this.chamberSites?.latch;
  }
  private toggleRoomSwitch(){
    if(this.vineSites){this.vine=!this.vine;this.vineRamp||=this.vine;}
    else if(this.stoneSites)this.sunlight=!this.sunlight;
    else if(this.chamberSites&&(this.braced||this.quiet||this.rising)){
      this.quiet=!this.quiet;this.braced=false;
    }else return false;
    this.action="switch";return true;
  }
  private coconutContact(point:{x:number;y:number}){
    if(this.route)return this.route.projectileAt(point);
    const s=this.roomSwitch;
    return !!s&&Math.abs(point.x-(s[0]+.5)*TILE)<=10
      &&Math.abs(point.y-(s[1]*TILE-18))<=12&&this.toggleRoomSwitch();
  }
  private miloSpecial(pair:Pair){
    const [t,m]=this.room.s.chars,chamber=this.chamberSites;
    if(this.grip){this.carryAction(1);return;}
    if(chamber&&!this.quiet&&at(m,chamber.brace)){
      this.braced=!this.braced;this.action="switch";return;
    }
    if(this.route?.act(1,()=>false))return;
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
    const t=this.room.s.chars[0],stone=this.stoneSites,chamber=this.chamberSites;
    if(this.grip)return;
    if(this.route?.act(0,target=>this.throwCoconut(target)))return;
    if(stone&&at(t,stone.launch,22)){this.throwCoconut(stone.target);return;}
    if(this.id===6&&at(t,vaultSites.launch,22)){
      this.throwCoconut(vaultSites.latch);return;
    }
    if(chamber&&this.rising&&at(t,chamber.release)){
      this.ladder=true;this.action="switch";return;
    }
    if(this.mount(0,pair)){this.coconutToss.cancelWindup();this.action="boost_attach";}
    else this.throwCoconut();
  }
  before(pair:Pair):Pair{
    this.action="";this.carryObstructed=false;
    if(this.room.s.status!=="play")return pair;
    const [t,m]=this.room.s.chars,chamber=this.chamberSites;
    if(pair[1].C)this.carryAction(1);
    if(pair[0].C&&!pair[1].C)this.carryAction(0);
    if(pair[1].H&&this.mount(1,pair))this.action="boost_attach";
    if(pair[1].A)this.miloSpecial(pair);
    if(pair[0].A)this.totoAction(pair);
    const plan:Pair=[{...pair[0],K:false},{...pair[1]}];
    if(this.braced&&chamber)plan[1]={...still};
    if(this.grip){
      const g=this.grip,holder=this.room.s.chars[g.holder],payload=this.room.s.chars[1-g.holder];
      this.lastHolder=[holder.x,holder.y];stop(payload);
      plan[0]={...still};
      if(g.holder===0){stop(holder);plan[1]={...still};}
      else {plan[1].J=false;plan[1].K=false;}
    }else if(this.thrown)plan[0]={...plan[0],L:this.throwingFace<0,R:this.throwingFace>0,J:false};
    const perched=stackPair(this.room.s.chars);
    if(perched)plan[perched.base].J=false;
    if(chamber){
      const lift=this.room.s.lifts[0];
      if(!this.rising&&this.quiet&&!this.grip&&at(m,chamber.plate,23)
        &&t.grounded&&t.y+t.h===lift.y&&overlap1(t.x,t.x+t.w,lift.x+5,lift.x+lift.w-5)){
        this.rising=true;t.x=Math.round(lift.x+(lift.w-t.w)/2);stop(t);this.action="switch";
      }
      if(this.rising&&lift.y!==lift.y2)plan[0]={...still};
      const route=chamber.ladder;
      if(this.ladder&&pair[1].J&&!pair[1].L&&!pair[1].R&&Math.abs(cx(m)-(route.col+.5)*TILE)<=17
        &&m.y+m.h>route.top*TILE && m.y+m.h<=route.bottom*TILE){
        stop(m);plan[1]={...still};
        for(let p=0;p<3&&m.y+m.h>route.top*TILE;p++)if(!this.room.stepY(m,-1))break;
      }
    }
    if(!this.grip)this.route?.before(plan);
    return plan;
  }
  after(){
    const [t]=this.room.s.chars;
    if(this.thrown&&(t.grounded||--this.thrown<=0))this.thrown=0;
    this.tickCarry();
    const stone=this.stoneSites, site=this.roomSwitch;
    if(site){
      const touching=this.room.s.chars.some(c=>at(c,site,this.touchingSwitch?19:12));
      if(!touching)this.touchingSwitch=false;
      else if(!this.touchingSwitch)this.touchingSwitch=this.toggleRoomSwitch();
    }
    this.coconutToss.step(t,this.room,p=>this.coconutContact(p));
    if(stone&&this.sunlight&&!this.bridge){
      const b=this.room.s.boxes[0],[x,floor]=stone.socket;
      if(b&&!b.gone&&b.grounded&&b.y+b.h===floor*TILE&&b.x<x*TILE+24&&b.x+b.w>x*TILE+8){
        this.bridge=true;this.action="switch";
      }
    }
    if(this.route?.after())this.action="switch";
    if(this.action)this.room.s.events.push(this.action);
  }
}
