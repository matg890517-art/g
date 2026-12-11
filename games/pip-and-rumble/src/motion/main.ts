/// <reference types="vite/client" />
import "./style.css";

const files = import.meta.glob<string>("./art/*.webp", { eager: true, query: "?url", import: "default" });
const modes = ["idle", "walk", "run", "jump", "interact", "celebrate"] as const;
type Mode = typeof modes[number];
type Hero = "milo" | "toto";
const captions: Record<Mode, string> = {
  idle: "Idle · breathing, weight shifts and trailing scarves",
  walk: "Walk · steady footfalls and opposing arm swing",
  run: "Run · forward lean, longer strides and stronger follow-through",
  jump: "Jump · crouch, takeoff, tuck and soft landing",
  interact: "Push / Tap · Milo braces and shoves; Toto darts forward to tap",
  celebrate: "Celebrate · both bounce, grin and raise their arms",
};
const canvas = document.querySelector<HTMLCanvasElement>("#stage")!;
const g = canvas.getContext("2d")!;
const actions = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-action]"));
const readout = document.querySelector<HTMLElement>("#readout")!;
const pauseButton = document.querySelector<HTMLButtonElement>("#pause")!;
const facing = document.querySelector<HTMLSelectElement>("#facing")!;
const speed = document.querySelector<HTMLSelectElement>("#speed")!;
const art = new Map<string, HTMLImageElement>();
const backdrop = document.createElement("canvas");
backdrop.width = canvas.width;
backdrop.height = canvas.height;
const bg = backdrop.getContext("2d")!;
const floor = 382;
const tau = Math.PI * 2;

const ramp = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t-from)/(to-from)));
const beat = (t: number, from: number, mid: number, to: number) => ramp(t,from,mid)*(1-ramp(t,mid,to));
let mode: Mode = "idle";
let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
let elapsed = 0;
let before = 0;
let ready = false;

function stage() {
  const sky = bg.createLinearGradient(0,0,0,480);
  sky.addColorStop(0,"#123324"); sky.addColorStop(.56,"#287567"); sky.addColorStop(1,"#142b20");
  bg.fillStyle=sky; bg.fillRect(0,0,960,480);
  const glow=bg.createRadialGradient(484,159,10,484,171,329);
  glow.addColorStop(0,"#ebd98f99"); glow.addColorStop(.45,"#77c39744"); glow.addColorStop(1,"#42888000");
  bg.fillStyle=glow;bg.fillRect(0,0,960,440);
  for (let i=0;i<25;i++) {
    const x=(i*173)%978-14; const h=85+(i*43)%205;
    bg.fillStyle=i%2 ? "#214e42aa" : "#2e6555aa";
    bg.fillRect(x,306-h,12+i%13,h+57);
    bg.beginPath();bg.ellipse(x+13,308-h,33+i%21,37,i*.45,0,tau);bg.fill();
  }
  // Distant temple silhouettes. Keep this layer low contrast behind the characters.
  bg.fillStyle="#315d4e";
  for(let i=0;i<6;i++) bg.fillRect(48+i*19,147+i*18,171-i*6,18);
  bg.fillRect(163,239,131,114); bg.fillRect(692,122,168,236);
  bg.fillStyle="#49715c"; for(let y=129;y<336;y+=28) bg.fillRect(689,y,177,4);
  bg.fillStyle="#27493c";bg.beginPath();bg.arc(778,231,35,Math.PI,0);bg.rect(743,231,70,129);bg.fill();
  for(let i=0;i<28;i++){
    const x=(i*193)%990-15, y=10+(i*23)%41;
    bg.fillStyle=["#153c29","#174b35","#204e34"][i%3];
    bg.beginPath();bg.ellipse(x,y,58,15,Math.sin(i)*.82,0,tau);bg.fill();
  }
  bg.fillStyle="#24412d";bg.fillRect(0,floor,960,98);
  for(let row=0;row<3;row++) for(let c=-1;c<14;c++){
    const x=c*80+(row%2?38:0),y=floor+5+row*34;
    bg.fillStyle= ["#536451","#506154","#616c53"][(c+row+4)%3];
    bg.fillRect(x,y,77,31);bg.fillStyle="#84916e44";bg.fillRect(x+4,y+4,68,3);
  }
  bg.fillStyle="#74964b";bg.fillRect(0,floor-3,960,8);
  bg.fillStyle="#aad478";bg.fillRect(0,floor-4,960,2);
  for(let i=0;i<94;i++){
    bg.fillStyle=i%3?"#6e934c":"#98ba69";
    bg.beginPath();bg.ellipse(i*11,floor-2,4,3+i%5,i%3*.25,0,tau);bg.fill();
  }
}

function sprite(who:Hero, part:string,x:number,y:number,w:number,h:number,angle=0) {
  const img=art.get(who+"-"+part);
  if(!img) return;
  g.save();g.translate(x,y);g.rotate(angle);g.drawImage(img,-w/2,-h/2,w,h);g.restore();
}
function limb(who:Hero,right:boolean, a:number, knee:number, f:number, lift:number) {
  const milo=who==="milo";
  g.save();g.translate(right?(milo?25:19):(milo?-28:-20),-53-lift);g.rotate(a);
  sprite(who,"thigh",0,7,milo?51:39,milo?56:48);
  g.translate(0,25);g.rotate(knee);
  if(milo) sprite(who,"shin",0,7,31,38);
  g.translate(2,milo?17:16);g.rotate(f);
  sprite(who,"foot",10,0,milo?46:38,milo?28:34);
  g.restore();
}
function arm(who:Hero,near:boolean,a:number, elbow:number) {
  const milo=who==="milo";
  g.save();g.translate(near?-27:27,-105);g.rotate(a);
  sprite(who,"arm",0,17,milo?48:30,milo?56:44);
  g.translate(0,milo?37:29);g.rotate(elbow);
  sprite(who,"forearm",0,9,milo?33:26,milo?37:28,milo?0:.72);
  sprite(who,"fist",4,milo?23:20,milo?35:24,milo?32:22);
  g.restore();
}
function puppet(who:Hero,x:number,time:number,dir:number) {
  const milo=who==="milo";
  const size=milo?1.20:.83;
  const run=mode==="run", gait=run||mode==="walk";
  const phase=time*tau*(run?2.5:1.55)+(milo?0:.8);
  const stride=Math.sin(phase), opos=Math.sin(phase+Math.PI);
  const j=(time+(milo?0:.14))%1.64;
  const launch=ramp(j,.23,.89);
  const air=mode==="jump"&&j>.23&&j<.89 ? Math.sin(launch*Math.PI)*(milo?75:104) : 0;
  const load=mode==="jump" ? beat(j,.035,.19,.28)+beat(j,.85,.94,1.15)*.66 : 0;
  const partyPhase=time*tau*(milo?1.45:1.85)+(milo?0:.38);
  const party=mode==="celebrate" ? Math.max(0,Math.sin(partyPhase))*(milo?15:25) : 0;
  const use=mode==="interact"?beat(time%1.65,milo?.19:.36,milo?.62:.81,1.24):0;
  const bodyBob=gait?-Math.abs(Math.cos(phase))*(run?8:3):Math.sin(time*3.4+(milo?0:1.4))*1.4;
  const slide=mode==="interact"?use*(milo?32:42):gait?Math.sin(phase*.23)*10:0;
  const ground=floor-3;
  g.save();g.fillStyle="rgba(9,26,22,.38)";
  g.beginPath();g.ellipse(x+slide*dir,ground-1,(milo?82:57)*(1-air/260),7,0,0,tau);g.fill();g.restore();
  g.save();g.translate(x+slide*dir,ground-air-party+bodyBob+load*9);g.scale(size*dir,size);
  const pitch=(run?.14:gait?.065:0)+use*.20;
  const legA=gait?stride*(run?.78:.44):air>.01?-.38:use*.36;
  const legB=gait?opos*(run?.78:.44):air>.01?.47:-use*.24;
  const liftA=gait?Math.max(0,stride)*(run?13:6):air*.125;
  const liftB=gait?Math.max(0,opos)*(run?13:6):air*.09;
  const swing=gait?stride*(run?.84:.48):mode==="celebrate"?Math.sin(partyPhase)*.26:0;
  const armsUp=mode==="celebrate"?2.18:0;
  const react=air/104;
  g.globalAlpha=.78;
  limb(who,false,legB,.08+liftB*.027,-.13,liftB);
  arm(who,false,swing-armsUp*.88-use*1.08, -.16-react*.9);
  g.globalAlpha=1;
  if(!milo) sprite(who,"tail",-64,-61,59,59, Math.sin(time*(gait?8:4)-.6)*.21+pitch);
  limb(who,true,legA,.08+liftA*.026,-.14,liftA);
  g.save();g.translate(0,-68);g.rotate(pitch);g.translate(0,68);
  sprite(who,"pack",-43,-103,milo?72:48,milo?78:58,-.16+Math.sin(time*5)*.018);
  sprite(who,"hips",0,-59,milo?94:68,milo?65:47);
  sprite(who,"body",0,-99,milo?103:75,milo?79:65);
  sprite(who,"scarf",15,-110,milo?57:51,milo?39:30, Math.sin(time*(gait?10:4))*.08);
  const face=mode==="celebrate"?"grin":react>.63?"surprise":mode==="idle" && time%5>4.78?"grin":"head";
  sprite(who,face,milo?11:6,-153,milo?103:98,milo?97:103, Math.sin(time*4.1)*.037-pitch*.4);
  arm(who,true,-swing-armsUp-use*(milo?1.35:1.6)-react*.72, -.31-use*.51-react*.3);
  g.restore();g.restore();
}
function centerText(value:string,x:number,y:number,size:number,color:string) {
  g.font="800 "+size+"px system-ui";g.textAlign="center";g.fillStyle=color;g.fillText(value,x,y);
}
function draw() {
  g.drawImage(backdrop,0,0);
  for(let i=0;i<20;i++){
    const y=69+(i*61)%277+Math.sin(elapsed*.65+i)*5;
    const x=(i*113+elapsed*(6+i%4))%960;
    g.fillStyle="rgba(255,225,132,"+(.30+.14*Math.sin(elapsed+i))+")";
    g.beginPath();g.arc(x,y,1.15+i%3*.35,0,tau);g.fill();
  }
  const dir=Number(facing.value) || 1;
  if (mode==="interact") {
    for (const [x,y,size,delay] of [[348,326,46,.19],[736,337,27,.36]]) {
      const p=beat(elapsed%1.65,delay,delay+.44,1.24);
      const worldX=dir<0?960-x:x;
      const shift=(size>30?34:13)*p*dir;
      g.fillStyle=size>30?"#8c8064":"#d99249";g.fillRect(worldX-size/2+shift,y,size,size);
      g.strokeStyle="#3c3628";g.lineWidth=4;g.strokeRect(worldX-size/2+shift,y,size,size);
      g.strokeStyle="#ffe4ac";g.lineWidth=2;g.strokeRect(worldX-size/2+5+shift,y+5,size-10,size-10);
    }
  }
  puppet("milo",dir===1?235:725,elapsed,dir);
  puppet("toto",dir===1?640:320,elapsed,dir);
  const label = mode === "interact" ? "PUSH / TAP" : mode.toUpperCase();
  centerText(label,480,52,21,"#eddca8");
  centerText("MILO",dir===1?235:725,418,23,"#ffde86");
  centerText("TOTO",dir===1?640:320,418,23,"#d2efa7");
}
function setPaused(value:boolean) {
  paused=value;
  pauseButton.textContent=paused?"Play":"Pause";
  pauseButton.setAttribute("aria-pressed",String(paused));
}
function select(key:Mode) {
  mode=key; elapsed=0;
  for(const button of actions) button.setAttribute("aria-pressed",String(button.dataset.action===key));
  readout.textContent=captions[key];
  if(ready) draw();
}
function tick(now:number) {
  if (before && !paused) elapsed+=Math.min(.05,(now-before)/1000)*Number(speed.value);
  before=now;
  if (!paused) draw();
  requestAnimationFrame(tick);
}
function load(key:string,url:string):Promise<void> {
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>{art.set(key,img);resolve();};
    img.onerror=()=>reject(new Error("Unable to load "+key));
    img.src=url;
  });
}
async function boot() {
  const controls=[...actions,pauseButton,document.querySelector<HTMLButtonElement>("#replay")!];
  controls.forEach(b=>b.disabled=true);
  stage();g.drawImage(backdrop,0,0);
  const subjects=Object.entries(files);
  await Promise.all(subjects.map(([p,url])=>load(p.split("/").pop()!.replace(/\.webp$/,""),url)));
  actions.forEach(b=>b.addEventListener("click",()=>select(b.dataset.action as Mode)));
  pauseButton.addEventListener("click",()=>setPaused(!paused));
  document.querySelector("#replay")!.addEventListener("click",()=>{elapsed=0;setPaused(false);draw();});
  facing.addEventListener("change",draw);
  ready=true;setPaused(paused);controls.forEach(b=>b.disabled=false);select("idle");
  requestAnimationFrame(tick);
}
void boot().catch((error:unknown)=>{readout.textContent=error instanceof Error?error.message:"Unable to load animation assets.";});
