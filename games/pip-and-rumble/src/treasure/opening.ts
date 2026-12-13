import { TILE, type CharState, type CharInput, type Body, type Who } from "../sim/types";
import { rectHit, overlap1, type World } from "../sim/world";
import { entranceSteps, entranceVine } from "./opening-entrance";
import { sunlitSites } from "./opening-sunlit";
import { totemSites } from "./opening-totem";
import { stackPair } from "./stack";

type Site=readonly [number,number];
type Pair=[CharInput,CharInput];
const still:CharInput={L:false,R:false,J:false,K:false};
const cx=(a:Body)=>a.x+a.w/2;
const face=(c:CharState)=>c.face;
const at=(c:CharState,site:Site,reach=19)=>c.grounded && c.y+c.h===site[1]*TILE && Math.abs(cx(c)-(site[0]+.5)*TILE)<=reach;
const stop=(c:CharState)=>{c.vx=0;c.vy=0;c.rx=0;c.ry=0;c.coyote=0;c.jumpBuf=0;};
const tossFlight=30;
type Coconut={x0:number;y0:number;x1:number;y1:number;tick:number;target:boolean};

export class OpeningPlay {
  vine=false;
  sunlight=false;
  bridge=false;
  braced=false;
  quiet=false;
  rising=false;
  ladder=false;
  carried=false;
  thrown=0;
  coconut?:Coconut;
  private heldSide:1|-1=1;
  private action="";
  constructor(readonly id:1|2|3,readonly room:World){}
  get ready(){return this.id===1?this.vine&&!!this.room.s.breaks[0]?.broken:this.id===2?this.bridge&&this.sunlight:this.ladder;}
  link(id:string){
    if(id==="sun-shutter")return this.sunlight;
    if(id==="dart-lane")return this.braced||this.quiet;
    if(id==="relay-lift")return this.rising;
    return false;
  }
  extraTile(x:number,y:number) {
    if(this.id===1&&this.vine&&entranceSteps.some(p=>p[0]===x&&p[1]===y))return 2;
    if(this.id===2&&this.bridge&&y===sunlitSites.bridge.row&&x>=sunlitSites.bridge.start&&x<sunlitSites.bridge.end)return 2;
    return 0;
  }
  private positionSafe(c:CharState,x:number,y:number,partner?:CharState){
    return !this.room.solidIn(x,y,c.w,c.h)
      && !this.room.s.boxes.some(b=>!b.gone&&rectHit(x,y,c.w,c.h,b.x,b.y,b.w,b.h))
      && (!partner||!rectHit(x,y,c.w,c.h,partner.x,partner.y,partner.w,partner.h));
  }
  private mount(who:Who,pair:Pair){
    const rider=this.room.s.chars[who],base=this.room.s.chars[1-who],move=pair[base.who];
    if(this.carried||this.thrown||!rider.grounded||!base.grounded||Math.abs(cx(rider)-cx(base))>54
      ||Math.abs(rider.y+rider.h-base.y-base.h)>1||Math.abs(base.vx)>1||move.L||move.R||move.J)return false;
    const x=Math.round(cx(base)-rider.w/2),y=base.y-rider.h;
    // Require headroom and an unobstructed approach; do not phase through a low ceiling.
    for(let row=rider.y-1;row>=y;row--)if(!this.positionSafe(rider,rider.x,row))return false;
    for(let col=Math.min(rider.x,x);col<=Math.max(rider.x,x);col++)if(!this.positionSafe(rider,col,y))return false;
    rider.x=x;rider.y=y;stop(rider);rider.grounded=true;
    return true;
  }
  private carriedSpot(t:CharState,m:CharState,dir:1|-1){
    return [dir>0?m.x+m.w+1:m.x-t.w-1,m.y+21] as const;
  }
  private swingCarry(){
    const [t,m]=this.room.s.chars;
    if(this.carried){
      this.carried=false;this.thrown=42;
      t.vx=this.heldSide*190;t.vy=-425;t.cut=true;t.grounded=false;t.coyote=t.jumpBuf=0;
      this.action="boost_release";return;
    }
    if(this.braced||!m.grounded||!t.grounded||Math.abs(cx(t)-cx(m))>54||Math.abs(t.y+t.h-m.y-m.h)>1)return;
    const dir=(cx(t)>=cx(m)?1:-1) as 1|-1;
    if(face(m)!==dir)return;
    const [x,y]=this.carriedSpot(t,m,dir);
    if(!this.positionSafe(t,x,y,m))return;
    for(let row=t.y-1;row>=y;row--)if(!this.positionSafe(t,t.x,row))return;
    for(let col=Math.min(t.x,x);col<=Math.max(t.x,x);col++)if(!this.positionSafe(t,col,y,m))return;
    this.carried=true;this.heldSide=dir;t.x=x;t.y=y;stop(t);t.grounded=false;this.action="boost_attach";
  }
  private throwCoconut(){
    const t=this.room.s.chars[0];if(this.coconut||this.carried||!t.grounded)return;
    const target=this.id===2&&!this.sunlight&&at(t,sunlitSites.launch,22);
    const x0=cx(t),y0=t.y+12;
    const [tx,ty]=sunlitSites.target;
    const x1=target?(tx+.5)*TILE:x0+face(t)*105,y1=target?ty*TILE-18:y0+9;
    this.coconut={x0,y0,x1,y1,tick:0,target};
  }
  coconutPoint(p=this.coconut){
    if(!p)return;
    const t=p.tick/tossFlight;
    return {x:p.x0+(p.x1-p.x0)*t,y:p.y0+(p.y1-p.y0)*t-Math.sin(t*Math.PI)*22};
  }
  private totoAction(pair:Pair){
    const t=this.room.s.chars[0];
    if(this.carried)return;
    if(this.id===1&&at(t,entranceVine)){this.vine=true;this.action="switch";return;}
    if(this.id===2&&at(t,sunlitSites.launch,22)){this.throwCoconut();return;}
    if(this.id===3&&at(t,totemSites.latch)&&(this.braced||this.quiet)){
      this.quiet=true;this.braced=false;this.action="switch";return;
    }
    if(this.id===3&&this.rising&&at(t,totemSites.release)){
      this.ladder=true;this.action="switch";return;
    }
    if(this.mount(0,pair))this.action="boost_attach";
    else this.throwCoconut();
  }
  before(pair:Pair):Pair{
    this.action="";
    if(this.room.s.status!=="play")return pair;
    const [t,m]=this.room.s.chars;
    if(pair[1].C)this.swingCarry();
    if(pair[1].H&&this.mount(1,pair))this.action="boost_attach";
    if(pair[1].A&&this.id===3&&!this.quiet&&at(m,totemSites.brace)&&!this.carried){
      this.braced=!this.braced;this.action="switch";
    }
    if(pair[0].A)this.totoAction(pair);
    const plan:Pair=[{...pair[0],K:false},{...pair[1]}];
    if(this.braced&&this.id===3)plan[1]={...still};
    if(this.carried)plan[0]={...still};
    else if(this.thrown)plan[0]={...plan[0],L:this.heldSide<0,R:this.heldSide>0,J:false};
    const perched=stackPair(this.room.s.chars);
    if(perched)plan[perched.base].J=false;
    if(this.id===3){
      const lift=this.room.s.lifts[0];
      if(!this.rising&&this.quiet&&!this.carried&&at(m,totemSites.plate,23)
        &&t.grounded&&t.y+t.h===lift.y&&overlap1(t.x,t.x+t.w,lift.x+5,lift.x+lift.w-5)){
        this.rising=true;t.x=Math.round(lift.x+(lift.w-t.w)/2);stop(t);this.action="switch";
      }
      if(this.rising&&lift.y!==lift.y2)plan[0]={...still};
      const route=totemSites.ladder;
      if(this.ladder&&pair[1].J&&!pair[1].L&&!pair[1].R&&Math.abs(cx(m)-(route.col+.5)*TILE)<=17
        &&m.y+m.h>route.top*TILE && m.y+m.h<=route.bottom*TILE){
        stop(m);plan[1]={...still};
        for(let p=0;p<3&&m.y+m.h>route.top*TILE;p++)if(!this.room.stepY(m,-1))break;
      }
    }
    return plan;
  }
  after(){
    const [t,m]=this.room.s.chars;
    if(this.carried){
      const turn=face(m);
      if(turn!==this.heldSide){
        const [nx,ny]=this.carriedSpot(t,m,turn);
        if(this.positionSafe(t,nx,ny,m))this.heldSide=turn;
      }
      const [x,y]=this.carriedSpot(t,m,this.heldSide);
      if(this.positionSafe(t,x,y,m)){t.x=x;t.y=y;stop(t);t.grounded=false;}
      else this.carried=false;
    }
    if(this.thrown&&(t.grounded||--this.thrown<=0))this.thrown=0;
    if(this.coconut){
      const p=this.coconut,pt=this.coconutPoint(p)!;
      if(++p.tick>=tossFlight){
        if(p.target){this.sunlight=true;this.action="switch";}
        this.coconut=undefined;
      }else if(!p.target&&this.room.solidIn(Math.floor(pt.x)-3,Math.floor(pt.y)-3,6,6))this.coconut=undefined;
    }
    if(this.id===2&&this.sunlight&&!this.bridge){
      const b=this.room.s.boxes[0],[x,floor]=sunlitSites.socket;
      if(b&&!b.gone&&b.grounded&&b.y+b.h===floor*TILE&&b.x<x*TILE+24&&b.x+b.w>x*TILE+8){
        this.bridge=true;this.action="switch";
      }
    }
    if(this.action)this.room.s.events.push(this.action);
  }
}
