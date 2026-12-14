import { TILE, type CharInput, type CharState, type Who } from "../sim/types";
import { overlap1,rectHit,type World } from "../sim/world";
import type { Campaign,Node,Site } from "./campaign-data";
type Pair=[CharInput,CharInput];
const stop=(c:CharState)=>{c.vx=c.vy=c.rx=c.ry=0;};
const blank:CharInput={L:false,R:false,J:false,K:false};
const mx=(x:number)=>(x+.5)*TILE;
const cx=(c:{x:number;w:number})=>c.x+c.w/2;
const feet=(c:{y:number;h:number})=>c.y+c.h;
const at=(c:CharState,p:Site,r=17)=>c.grounded&&feet(c)===p[1]*TILE&&Math.abs(cx(c)-mx(p[0]))<=r;
type Swing={node:Node;progress:number;x:number;y:number;frames:number};
export class CampaignPlay{
 readonly latched=new Set<string>();
 readonly timers=new Map<string,number>();
 readonly darts:{x:number;y:number;direction:number;end:number}[]=[];
 readonly snakes:{x:number;direction:number;bait:number}[];
 readonly rollers:{x:number;direction:number;active:boolean}[];
 readonly crumbled=new Map<string,number>();
 readonly mounted=new Set<string>();
 readonly climbing=[false,false];
 moving?:Swing;
 shield=false;
 private thrownAt?:Node;
 private expectedShot?:Node;
 private unsafeWater=0;
 private time=0;
 changed=false;
 failure="";
 constructor(readonly map:Campaign, private w:World){
  for(const [i,[from,to,row]] of map.logs.entries()){
   w.s.lifts.push({id:"swing-log-"+i,x:from*TILE,w:(to-from+1)*TILE,h:8,
     y:row*TILE,y1:row*TILE,y2:row*TILE,ry:0,dir:1,wait:0,linked:true});
  }
  this.snakes=map.snakes.map(z=>({x:mx(z.from),direction:1,bait:0}));
  this.rollers=map.rollers.map(z=>({x:mx(z.reverse?z.to:z.from),direction:z.reverse?-1:1,active:false}));
 }
 has(id:string):boolean{
  if(this.latched.has(id)||(this.timers.get(id)??0)>0)return true;
  const n=this.map.nodes.find(q=>q.kind==="hold"&&q.id===id);
  return !!n&&at(this.w.s.chars[n.who],n.at)&&this.hasAll(n.needs);
 }
 hasAll(ids:readonly string[]=[]){return ids.every(id=>id.startsWith("!")?!this.has(id.slice(1)):this.has(id));}
 private light(n:Node){if(n.ticks)this.timers.set(n.id,n.ticks);else this.latched.add(n.id);this.changed=true;}
 get ready(){return this.hasAll(this.map.goal)&&this.w.s.breaks.every(b=>b.broken);}
 door(id:string){return !!this.map.gates[id]&&this.hasAll(this.map.gates[id]);}
 tile(x:number,y:number){
  for(const [a,b,r,needs,fragile] of this.map.spans)if(r===y&&x>=a&&x<=b&&this.hasAll(needs)){
    if(!fragile||(this.crumbled.get(x+":"+y)??Infinity)>0)return 2;
  }

  return 0;
 }
 timer(id:string){return this.timers.get(id)??0;}
 act(who:Who,launch:(s:Site)=>boolean){
  const c=this.w.s.chars[who],n=this.map.nodes.find(x=>x.who===who&&(x.kind==="lever"||x.kind==="shot"||x.kind==="zip")&&at(c,x.at,20));
  if(n){
   if(!this.hasAll(n.needs))return true;
   if(n.kind==="lever"){this.light(n);return true;}
   if(n.kind==="zip"&&n.target){this.begin(n,c,44);return true;}
   if(n.target&&launch(n.target))this.expectedShot=n;
   return true;
  }
  if(who===1&&this.map.shield&&at(c,[2,6],36)&&!this.shield){this.shield=true;this.changed=true;return true;}
  return false;
 }
 projectile(point:{x:number;y:number}){
  const n=this.expectedShot;
  if(!n?.target||!this.hasAll(n.needs))return false;
  const [x,y]=n.target;
  if(Math.abs(point.x-mx(x))>11||Math.abs(point.y-(y*TILE-18))>12)return false;
  const k=this.map.snakes.findIndex(s=>s.node===n.id&&s.plate);
  if(k>=0)this.snakes[k].bait=156;else this.light(n);
  this.expectedShot=undefined;
  return true;
 }
 onMount(who:Who){
  for(const n of this.map.nodes)if(n.kind==="head"&&n.who===who&&this.hasAll(n.needs)&&Math.abs(cx(this.w.s.chars[who])-mx(n.at[0]))<48)this.mounted.add(n.id);
 }
 onThrow(c:CharState){
  this.thrownAt=this.map.nodes.find(n=>(n.kind==="throw"||n.kind==="vine")&&this.hasAll(n.needs)&&at(c,n.at,28));
 }
 private begin(node:Node,c:CharState,frames:number){this.moving={node,progress:0,x:cx(c),y:feet(c),frames};}
 private ride(c:CharState,plan:Pair){
  const m=this.moving;if(!m?.node.target)return;
  const [x,y]=m.node.target,u=Math.min(1,++m.progress/m.frames);
  const fx=Math.round(m.x+(mx(x)-m.x)*u-c.w/2);
  const fy=Math.round(m.y+(y*TILE-m.y)*u-(m.node.kind==="zip"?12:39)*Math.sin(u*Math.PI)-c.h);
  stop(c);
  for(let p=0;p<12&&c.y>fy;p++)if(!this.w.stepY(c,-1))break;
  for(let p=0;p<12&&c.x!==fx;p++)if(!this.w.stepX(c,Math.sign(fx-c.x),0))break;
  for(let p=0;p<12&&c.y<fy;p++)if(!this.w.stepY(c,1))break;
  plan[0]={...blank};c.grounded=false;
  if(u>=1){this.moving=undefined;if(Math.abs(cx(c)-mx(x))<24&&Math.abs(feet(c)-y*TILE)<24)this.light(m.node);}
 }
 before(plan:Pair){
  for(const [i,[from,,row]] of this.map.logs.entries()){
   const body=this.w.s.lifts.find(l=>l.id==="swing-log-"+i)!;
   const phase=this.time*.035+i*.54,dx=Math.round(from*TILE+Math.sin(phase)*11)-body.x;
   const targetY=row*TILE+Math.round((1-Math.cos(phase))/2*9);
   const riders=this.w.s.chars.filter(c=>feet(c)===body.y&&overlap1(c.x,c.x+c.w,body.x,body.x+body.w));
   for(const c of riders)if(dx)this.w.stepX(c,Math.sign(dx),0);
   if(targetY<body.y)for(const c of riders)this.w.stepY(c,-1);
   body.x+=Math.sign(dx);body.y+=Math.sign(targetY-body.y);
   body.y1=body.y2=body.y;
  }
  const [t]=this.w.s.chars;
  if(this.moving)this.ride(t,plan);
  for(const c of this.w.s.chars){
   if(c===t&&this.moving)continue;
   const i=plan[c.who], previous=this.climbing[c.who];this.climbing[c.who]=false;
   if(i.L||i.R)continue;
   const l=this.map.ladders.find(([x,lo,hi,needs,who])=>this.hasAll(needs)&&(who===undefined||who===c.who)
    &&Math.abs(cx(c)-mx(x))<=20&&feet(c)>hi*TILE&&feet(c)<=lo*TILE);
   if(!l||(!i.J&&!previous))continue;
   const other=this.w.s.chars[1-c.who];
   const [x,,hi]=l,tx=mx(x)-c.w/2;
   for(let n=0;n<2&&c.x!==tx;n++)if(!this.w.stepX(c,Math.sign(tx-c.x),0))break;
   if(i.J)for(let n=0;n<3&&feet(c)>hi*TILE;n++){
    if(other.y<c.y&&rectHit(c.x,c.y-1,c.w,c.h,other.x,other.y,other.w,other.h))break;
    if(!this.w.stepY(c,-1))break;
   }
   stop(c);c.coyote=c.jumpBuf=0;plan[c.who]={...blank};
   this.climbing[c.who]=feet(c)>hi*TILE;
  }
 }
 after(thrown:boolean,carried:boolean){
  this.time++;
  for(const [k,v] of this.timers)if(v<=1)this.timers.delete(k);else this.timers.set(k,v-1);
  for(const c of this.w.s.chars)if(this.climbing[c.who])c.vy=c.ry=0;
  const [t,m]=this.w.s.chars;
  const n=this.thrownAt;
  if(n?.target){
   const [x,y]=n.target;
   if(n.kind==="vine"&&thrown&&Math.abs(cx(t)-mx(x))<52&&feet(t)<y*TILE+72){
    this.begin(n,t,28);this.thrownAt=undefined;
   }else if(t.grounded&&at(t,n.target,33)){this.light(n);this.thrownAt=undefined;}
   else if(!thrown){this.thrownAt=undefined;}
  }
  for(const [a,b,row,,fragile] of this.map.spans)if(fragile){
   for(const c of this.w.s.chars)if(c.grounded&&feet(c)===row*TILE){
    const col=Math.floor(cx(c)/TILE),key=col+":"+row;
    if(col>=a&&col<=b&&!this.crumbled.has(key))this.crumbled.set(key,17);
   }
  }
  for(const [key,ticks] of this.crumbled){
   if(ticks===-162)this.crumbled.delete(key);else this.crumbled.set(key,ticks-1);
  }
  for(const n of this.map.nodes){
   if(this.has(n.id)||!this.hasAll(n.needs))continue;
   const box=this.w.s.boxes[n.box??0],c=this.w.s.chars[n.who],tile=n.target??n.at;
   if(n.kind==="stone"&&box?.grounded&&feet(box)===n.at[1]*TILE&&Math.abs(cx(box)-mx(n.at[0]))<42)this.light(n);
   if(n.kind==="fall"&&box?.grounded&&feet(box)>=n.at[1]*TILE&&Math.abs(cx(box)-mx(n.at[0]))<55)this.light(n);
   if(n.kind==="head"&&this.mounted.has(n.id)&&at(c,tile,35))this.light(n);
   if(n.kind==="mounted"&&carried&&at(m,n.at,23))this.light(n);
   if(n.kind==="cross"&&at(c,n.at,25))this.light(n);
   if(n.kind==="gems"&&this.w.s.stars.every(Boolean))this.light(n);
  }
  if(this.map.pool){
   const [from,to,row]=this.map.pool;
   const wet=feet(t)>row*TILE-24&&cx(t)>from*TILE&&cx(t)<(to+1)*TILE;
   if(wet&&!carried&&!this.moving&&!(overlap1(t.x,t.x+t.w,m.x,m.x+m.w)&&feet(t)<=m.y+3))this.unsafeWater++;
   else this.unsafeWater=0;
   if(this.unsafeWater>=21){this.failure="Toto needs a ride through the pool. Have Milo carry him.";this.w.s.status="caught";return;}
  }
  if(this.shield&&Math.abs(cx(m)-cx(t))<=60&&cx(m)>=13*TILE&&cx(t)>=12*TILE)this.latched.add("protected");
  for(const d of this.map.darts){
   if((d.off&&this.has(d.off))||!this.hasAll(d.needs))continue;
   if((this.time+d.phase)%184===0)this.darts.push({x:mx(d.from),y:d.row*TILE-20,direction:Math.sign(d.to-d.from),end:mx(d.to)});
  }
  for(let i=this.darts.length-1;i>=0;i--){
   const d=this.darts[i],x=d.x+4*d.direction;
   if((x-d.end)*d.direction>=0||this.w.solidIn(x,d.y-2,5,4)
    ||this.shield&&(rectHit(x-4,d.y-3,10,6,m.x-9,m.y,m.w+18,m.h)||Math.abs(cx(m)-cx(t))<78&&rectHit(x-4,d.y-3,10,6,t.x-9,t.y,t.w+18,t.h))
    ||this.w.s.boxes.some(b=>!b.gone&&rectHit(x-4,d.y-3,10,6,b.x,b.y,b.w,b.h))){this.darts.splice(i,1);continue;}
   if(!carried&&rectHit(x-4,d.y-2,9,4,t.x,t.y,t.w,t.h)){this.failure="A dart caught Toto. Stay inside Milo’s shield or behind cover.";this.w.s.status="caught";return;}
   d.x=x;
  }
  for(const [i,s] of this.map.snakes.entries()){
   if(!this.hasAll(s.needs))continue;
   const snake=this.snakes[i];
   if(s.node&&this.has(s.node))continue;
   if(s.plate&&snake.bait>0){
    const tx=mx(s.plate[0]);snake.direction=Math.sign(tx-snake.x)||snake.direction;
    snake.x+=snake.direction*Math.min(2.3,Math.abs(tx-snake.x));snake.bait--;
    if(snake.x===tx){const n=this.map.nodes.find(n=>n.id===s.node);if(n)this.light(n);}
   }else{
    snake.x+=snake.direction*1.15;
    if(snake.x>=mx(s.to)||snake.x<=mx(s.from))snake.direction*=-1;
   }
   if(s.lethal&&!carried&&rectHit(snake.x-12,s.row*TILE-11,24,11,t.x,t.y,t.w,t.h)){this.failure="Toto crossed the snake’s path. Distract it or have Milo carry Toto past it.";this.w.s.status="caught";return;}
  }
  for(const [i,r] of this.map.rollers.entries()){
   const roller=this.rollers[i];if(this.has(r.node))continue;
   if(at(t,r.trip))roller.active=true;
   if(!roller.active)continue;
   roller.x+=roller.direction*3.4;
   if(Math.abs(roller.x-cx(m))<31&&Math.abs(feet(m)-r.row*TILE)<11){
     roller.direction*=-1;this.latched.add(r.node);this.changed=true;
   }else if(roller.x<mx(r.from)||roller.x>mx(r.to)){
     roller.x=mx(r.reverse?r.to:r.from);roller.active=false;
   }else if(!carried&&Math.abs(roller.x-cx(t))<22&&Math.abs(feet(t)-r.row*TILE)<10){this.failure="Let Milo meet the boulder while Toto stays in the vent.";this.w.s.status="caught";return;}
  }
 }
}
