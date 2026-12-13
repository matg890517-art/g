import { TILE, type CharInput, type CharState, type Who } from "../sim/types";
import type { World } from "../sim/world";
import type { Route, Site, Station } from "./temple-routes";
const center=(c:CharState)=>c.x+c.w/2;
const foot=(c:CharState)=>c.y+c.h;
const column=(x:number)=>(x+.5)*TILE;
const at=(c:CharState,p:Site,reach=19)=>c.grounded&&foot(c)===p[1]*TILE&&Math.abs(center(c)-column(p[0]))<=reach;
const still:CharInput={L:false,R:false,J:false,K:false};

export class RoutePlay {
  readonly active = new Set<string>();
  // Relays remember delivered power so switching off a shutter cannot pull away a ladder already in use.
  private readonly poweredOnce = new Set<string>();
  private touching=new Set<string>();
  private climbing:[boolean,boolean]=[false,false];
  constructor(readonly map:Route,private world:World){}
  isLit(id:string):boolean{
    if(this.active.has(id))return true;
    const p=this.map.stations.find(p=>p.id===id&&p.kind==="hold");
    return !!p&&at(this.world.s.chars[p.who],p.at)&&this.canUse(p.needs);
  }
  canUse(keys:readonly string[]=[]){return keys.every(k=>this.poweredOnce.has(k)||this.isLit(k));}
  get ready(){return this.canUse(this.map.finish)&&this.world.s.breaks.every(b=>b.broken);}
  link(id:string){const flags=this.map.links[id];return !!flags&&flags.some(k=>this.isLit(k));}
  tile(x:number,y:number){return this.map.spans.some(s=>s.row===y&&x>=s.from&&x<=s.to&&this.canUse(s.needs))?2:0;}
  act(who:Who,start:(target:Site)=>boolean){
    const p=this.map.stations.find(p=>p.who===who&&(p.kind==="shot"||p.kind==="ride")&&at(this.world.s.chars[who],p.at));
    if(!p)return false;
    if((p.kind==="ride"&&this.active.has(p.id))||!this.canUse(p.needs))return true;

    if(p.kind==="ride"){
      const c=this.world.s.chars[who],l=this.world.s.lifts.find(l=>l.id===p.lift);
      if(l&&l.y===foot(c)&&l.x<center(c)&&l.x+l.w>center(c))this.light(p);
    }else if(p.target)start(p.target);
    return true;
  }
  switchSite(p:Station):Site|undefined{return p.kind==="shot"?p.target:p.kind==="seal"?p.at:undefined;}
  private toggle(p:Station){
    if(!this.canUse(p.needs))return false;
    if(this.active.has(p.id))this.active.delete(p.id);else {this.active.add(p.id);this.poweredOnce.add(p.id);}
    this.changed=true;return true;
  }
  projectileAt(point:{x:number;y:number}){
    return this.map.stations.some(p=>{
      const site=this.switchSite(p);
      return !!site&&Math.abs(point.x-column(site[0]))<=10
        &&Math.abs(point.y-(site[1]*TILE-18))<=12&&this.toggle(p);
    });
  }
  private touchSwitches(){
    const next=new Set<string>();
    for(const p of this.map.stations){
      const site=this.switchSite(p);
      if(!site)continue;
      const touching=this.world.s.chars.some(c=>at(c,site,this.touching.has(p.id)?19:12));
      if(touching){
        // Do not consume contact on an unpowered switch. A partner may power it while you wait.
        if(this.touching.has(p.id)||this.toggle(p))next.add(p.id);
      }
    }
    this.touching=next;
  }
  private light(p:Station){this.active.add(p.id);this.changed=true;}
  private changed=false;
  before(plan:[CharInput,CharInput]){
    for(const c of this.world.s.chars){
      const i=plan[c.who], previous=this.climbing[c.who];
      this.climbing[c.who]=false;
      if(i.L||i.R)continue;
      const l=this.map.ladders.find(l=>this.canUse(l.needs)&&(l.who===undefined||l.who===c.who)
        &&Math.abs(center(c)-column(l.at))<=14&&foot(c)>l.to*TILE&&foot(c)<=l.from*TILE);
      if(!l||(!i.J&&!previous))continue;
      const partner=this.world.s.chars[1-c.who];
      // A hero waiting on a rung can let go of the key without falling.
      // Never move a climbing hero through a partner standing at the dock.
      const targetX=Math.round(column(l.at)-c.w/2);
      const dx=Math.sign(targetX-c.x);
      for(let k=0;k<2&&c.x!==targetX;k++)if(!this.world.stepX(c,dx,0))break;
      if(i.J)for(let k=0;k<3&&foot(c)>l.to*TILE;k++){
        if(Math.abs(center(c)-center(partner))<(c.w+partner.w)/2&&c.y-1<foot(partner)&&foot(c)>partner.y&&partner.y<c.y)break;
        if(!this.world.stepY(c,-1))break;
      }
      c.vx=c.vy=c.rx=c.ry=c.coyote=c.jumpBuf=0;
      plan[c.who]={...still};
      this.climbing[c.who]=foot(c)>l.to*TILE;
    }
  }
  after(){
    for(const c of this.world.s.chars)if(this.climbing[c.who]){
      // The simulation applies one gravity tick after the rung step. Its
      // velocity and fractional remainder are discarded every rung tick.
      c.vy=c.ry=0;
    }
    this.touchSwitches();
    for(const p of this.map.stations){
      if(this.active.has(p.id)||!this.canUse(p.needs))continue;
      if(p.kind==="plate"&&at(this.world.s.chars[1],p.at))this.light(p);
      if(p.kind==="stone"){
        const [x,y]=p.at;
        const box=this.world.s.boxes.find(b=>b.big&&!b.gone&&b.grounded&&b.y+b.h===y*TILE
          &&b.x<x*TILE+24&&b.x+b.w>x*TILE+8);
        if(box)this.light(p);
      }
    }
    const changed=this.changed;this.changed=false;
    return changed;
  }
}
