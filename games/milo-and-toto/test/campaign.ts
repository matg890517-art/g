import assert from "node:assert/strict";
import { expeditions } from "../src/treasure/expedition";
import { inputs,TreasureRoom } from "../src/treasure/room";
import type {CharInput,Who} from "../src/sim/types";
const bench=(id:number)=>{
 const w=new TreasureRoom(1,expeditions[id-1]),o=w.opening!,r=o.special!;
 const c=(i:Who)=>w.s.chars[i],x=(i:Who)=>c(i).x+c(i).w/2,y=(i:Who)=>c(i).y+c(i).h;
 const diag=()=>JSON.stringify({id,t:[x(0),y(0)],m:[x(1),y(1)],flags:[...r.latched],timers:[...r.timers],carry:o.carried,box:w.s.boxes.map(b=>[b.x,b.y]),state:w.s.status});
 const tick=(n=1,a:Partial<CharInput>={},b:Partial<CharInput>={})=>{
  for(let i=0;i<n;i++){const p=inputs();Object.assign(p[0],a);Object.assign(p[1],b);w.step(p);}
  assert.ok(w.s.status==="play"||w.s.status==="won",diag());
 };
 const key=(i:Who,n:number,p:Partial<CharInput>)=>i===0?tick(n,p):tick(n,{},p);
 const wait=(n=16)=>tick(n);
 const go=(i:Who,to:number,max=390)=>{
  const right=x(i)<to;
  for(let n=0;n<max&&w.s.status==="play"&&(right?x(i)<to:x(i)>to);n++)key(i,1,right?{R:true}:{L:true});
  wait();assert.ok(Math.abs(x(i)-to)<13||w.s.status==="won","go "+i+" "+to+" "+diag());
 };
 const floor=(i:Who,row:number)=>assert.equal(y(i),row*32,diag());
 const a=(i:Who,n=24)=>{key(i,1,{A:true});wait(n);};
 const flag=(id:string)=>assert.ok(r.has(id),id+" "+diag());
 const hop=(i:Who,n:number,dir:"L"|"R",waitN=20)=>{key(i,n,{J:true,[dir]:true});wait(waitN);};
 const climb=(i:Who,at:number,row:number)=>{
  go(i,at);for(let n=0;n<110&&y(i)>row*32;n++)key(i,1,{J:true});
  wait(8);floor(i,row);
 };
 const grab=()=>{a(1,9);assert.ok(o.carried,diag());};
 const toss=(id:string)=>{a(1,115);flag(id);};
 const won=()=>w.s.status==="won";
 const done=(_first?:Who)=>{
  if(won())return;
  const [a,b]=[w.lv.exit.x*32+25,(w.lv.exit.x+w.lv.exit.w)*32-23];
  const left=(x(0)<x(1)?0:1) as Who,right=(1-left) as Who;
  if(x(left)>a)go(left,a);else go(right,b);
  if(!won())go(left,a);
  if(!won())go(right,b);
  assert.equal(w.s.status,"won",diag());
 };
 wait();return {w,r,o,x,y,tick,key,wait,go,floor,a,flag,hop,climb,grab,toss,done,diag};
};
type B=ReturnType<typeof bench>;
const tests:Record<number,(b:B)=>void>={
 7:({go,a,hop,climb,grab,toss,flag,done,w})=>{
  go(0,84);go(1,124);a(1);assert.ok(w.s.breaks[0].broken);go(0,247);go(1,204);grab();toss("vine");
  go(0,302);a(0,80);flag("crosslink");go(0,464);a(0);flag("ladder");climb(0,592,3);go(0,638);climb(1,496,6);climb(1,592,3);done(0);
 },
 8:({go,a,climb,key,hop,wait,flag,done,floor})=>{
  go(0,176);a(0,72);flag("west");go(0,368);a(0,76);flag("east");go(0,480);
  climb(1,528,6);go(1,516);key(1,1,{H:true});
  hop(1,10,"R");floor(1,4);flag("head");
  hop(1,39,"R");go(1,592);a(1);flag("return");
  go(1,554);climb(0,624,3);done(0);
 },
 9:({go,a,hop,flag,climb,done,key})=>{
  go(1,421);flag("stone");go(0,197);hop(0,36,"R");hop(0,31,"R");go(0,528);flag("hold");go(1,591);a(1);flag("latch");
  go(0,542);climb(1,592,6);climb(0,560,3);go(0,609);climb(1,560,3);done(0);
 },
 10:({go,a,tick,wait,flag,climb,done,x})=>{
  a(1);
  for(let i=0;i<245&&x(0)<545;i++)tick(1,{R:x(0)-x(1)<47},{R:true});
  wait();flag("protected");go(0,560);a(0);flag("quiet");go(1,496);a(1);
  climb(0,592,3);go(0,643);climb(1,592,3);done(0);
 },
 11:({go,a,flag,climb,done})=>{
  go(0,144);a(0,70);flag("ride");go(0,501);a(0,120);flag("cut");flag("dropped");
  go(1,432);a(1);flag("winch");go(0,650);climb(1,464,6);done(1);
 },
 12:({go,a,flag,climb,wait,done,hop,floor,w})=>{
  go(1,300);go(0,205);hop(0,42,"R");climb(0,592,3);go(0,464);a(0,165);floor(1,6);
  go(1,368);a(1,160);floor(1,3);go(0,560);a(0);flag("roof");
  go(1,56);go(0,105);assert.equal(w.s.status,"won");
 },
 13:({go,a,flag,climb,done,w,hop,wait,key})=>{
  go(1,140);a(1);assert.ok(w.s.breaks[0].broken);a(0);flag("crawl");
  go(0,585);climb(1,208,6);go(1,409);wait(48);go(1,370);go(1,462);flag("drop");climb(0,560,6);go(0,592);a(0);
  climb(1,560,6);climb(0,592,3);go(0,643);climb(1,592,3);done(0);
 },
 14:({go,a,grab,flag,climb,done,hop,o,wait})=>{
  go(0,169);go(1,142);grab();go(1,463);flag("carried");
  a(1,65);assert.ok(!o.carried);
  climb(0,496,6);go(0,528);a(0);go(0,627);climb(1,560,6);done(0);
 },
 15:({go,a,flag,climb,done,wait})=>{
  go(1,330);go(0,304);wait(120);flag("roller");go(0,560);a(0);flag("return");go(0,640);climb(1,592,6);done(0);
 },
 16:({go,a,flag,climb,done})=>{
  go(0,208);a(0);go(1,360);go(0,432);a(0);go(1,514);flag("settled");
  go(0,510);climb(1,592,6);climb(0,560,3);go(0,609);climb(1,560,3);done(0);
 },
 17:({go,a,flag,climb,done})=>{
  go(0,365);a(0,135);flag("snake");go(1,560);a(1);flag("bridge");go(0,512);
  climb(1,592,6);climb(1,592,3);go(1,626);climb(0,592,3);done(0);
 },
 18:({go,a,grab,flag,climb,done,toss,wait,key,hop})=>{
  go(0,111);go(1,84);grab();go(1,304);flag("crossed");a(1,70);
  go(1,274);climb(0,304,6);go(0,369);go(1,315);hop(1,23,"R");go(1,409);flag("stone");climb(1,336,6);
  hop(0,24,"L");go(0,390);go(1,359);grab();toss("flight");go(0,560);a(0);go(0,650);climb(1,592,6);done(0);
 },
 19:({go,a,flag,climb,done})=>{
  go(0,176);a(0);go(1,272);a(1);go(0,464);a(0);go(1,560);a(1);flag("b2");
  climb(1,592,6);climb(0,560,3);go(0,609);climb(1,560,3);done(0);
 },
 20:({go,a,grab,flag,climb,done,toss})=>{
  go(1,75);a(1);
  go(0,152);go(1,124);grab();go(1,400);flag("carry");toss("shaft");
  go(0,592);a(0);go(0,645);climb(1,592,3);done(0);
 },
 21:({go,a,flag,climb,done})=>{
  go(1,336);a(1);go(0,560);a(0);flag("b");go(0,650);climb(1,560,6);done(0);
 },
 22:({go,a,flag,climb,done,w,wait,key,x,hop})=>{
  go(1,172);a(1);assert.ok(w.s.breaks[0].broken);go(1,312);go(0,176);a(0,175);
  assert.ok(w.s.stars[1],"Blue requires the lift");
  go(0,336);a(0,76);flag("pink");hop(0,41,"R");go(0,560);flag("all");go(0,620);go(1,500);
  climb(1,528,3);go(1,565);climb(0,528,3);done(0);
 },
 23:({go,a,grab,toss,climb,flag,done,hop,tick,x,wait})=>{
  go(1,79);a(1);for(let i=0;i<150&&x(0)<176;i++)tick(1,{R:x(0)-x(1)<42},{R:true});wait();a(0);
  for(let i=0;i<180&&x(1)<293;i++)tick(1,{R:x(0)-x(1)<38},{R:true});wait();grab();toss("first");
  go(0,464);a(0);flag("ladder");climb(1,432,3);go(0,502);go(1,467);grab();toss("second");done(0);
 },
 24:({go,a,flag,climb,grab,toss,done})=>{
  go(0,208);a(0,72);flag("weight");go(1,482);flag("stone");
  climb(1,112,6);climb(0,176,3);go(0,255);climb(1,176,3);
  go(0,335);go(1,303);grab();toss("finish");go(0,560);a(0);flag("gold");done(0);
 },
};
for(let id=7;id<=24;id++)if(!process.env.ROOM||+process.env.ROOM===id){
 tests[id](bench(id));console.log("Room",id,expeditions[id-1].level.name,"passed");
}
