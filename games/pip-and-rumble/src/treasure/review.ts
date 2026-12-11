import { Actors, drawBoostHands } from "./actor";
import { CLIPS, type ClipId } from "./motion-clips";
import { backingSize } from "./view";
import type { CharState, Who } from "../sim/types";
import { boostLabel, BOOST, templeBoost } from "./boost";
import { inputs, TreasureRoom } from "./room";
import type { MotionContext } from "./choreography";
import backdrop from "./art/temple.webp";

const W=720,H=300,BASE=232;
const bound=(n:number,l:number,h:number)=>Math.max(l,Math.min(h,n));
const frames=(clip:ClipId)=>Math.max(1,Math.round(CLIPS[clip].seconds*60));

function probe(clip:ClipId,who:Who,frame:number,face:1|-1){
  const big=who===1,t=Math.max(0,frame)/60,w=big?40:20,h=big?56:26;
  const c:CharState={who,x:(big?208:506)-w/2,y:BASE-h,w,h,rx:0,ry:0,vx:0,vy:0,
    grounded:true,face,coyote:0,jumpBuf:0,jumpHeld:false,cut:false,kickT:0,kickCd:0,pushing:false,inExit:false};
  const context:MotionContext={};
  let low=false;
  let phase:"play"|"outro"="play";
  switch(clip){
    case "move_start":if(frame>=0){c.vx=face*Math.min(68,16+frame*9);c.x+=face*frame*.9;}break;
    case "walk_loop":case "run_loop":
      c.vx=face*(clip==="walk_loop"?(big?50:62):(big?116:143));c.x+=t*c.vx*.44;break;
    case "brake_stop":
      c.vx=face*(frame<0?108:Math.max(0,60-frame*10));c.x+=face*Math.min(Math.max(frame,0),7)*1.7;break;
    case "turn_180":c.face=frame<0?face:face===1?-1:1;c.vx=c.face*(frame<0?40:13);break;
    case "jump_anticipate":case "jump_rise":case "jump_apex":case "jump_fall":
      if(frame>=0){
        const clipOffset={jump_anticipate:0,jump_rise:.09,jump_apex:.31,jump_fall:.43}[clip];
        const q=clipOffset+t;
        c.grounded=false;c.vy=(big?1:1.05)*(q*1200-410);
        c.y-=Math.max(6,(410*q-600*q*q)*(big?.61:.77));
      }
      break;
    case "land_soft":case "land_hard":
      if(frame<0){c.grounded=false;c.vy=clip==="land_hard"?430:177;c.y-=11;}
      break;
    case "edge_balance":context.edge=true;break;
    case "exit_enter":
      if(frame>=0){c.inExit=true;c.vx=face*Math.max(0,43-frame*7);c.x+=face*Math.min(10,frame)*2;}
      break;
    case "victory_loop":phase="outro";break;
    case "milo_push_large":
      if(big){c.pushing=frame>=0;c.vx=frame>=0?face*76:0;c.x+=face*Math.min(Math.max(frame,0)*1.25,68);}
      break;
    case "toto_narrow_passage":
      if(!big){low=true;c.vx=face*90;c.x+=face*Math.max(0,frame)*1.45;}
      break;
    case "partner_support":
      c.x=W/2-c.w/2;
      if(big)context.loaded=true;
      else{context.onPartner=true;c.y=BASE-56-c.h;}
      break;
  }
  return {c,context,low,phase,t};
}
function warmup(clip:ClipId){
  return clip==="idle_fidget_01"?220:clip==="idle_fidget_02"?550:clip==="jump_rise"?7:1;
}

function buildBoostReview(cancel:boolean){
  const room=new TreasureRoom(4), samples=[];
  for(let i=0;i<4;i++)room.step(inputs());
  for(let i=0;i<=BOOST.ticks;i++){
    const pair=inputs();
    pair[1].K=i===1||(cancel&&i===43);
    room.step(pair);
    samples.push({chars:room.s.chars.map(c=>({...c})), boost:room.boost&&{...room.boost},
      hand:room.hand, events:[...room.s.events]});
  }
  return samples;
}

export async function mountReview(){
  const stage=document.querySelector<HTMLCanvasElement>("#review-canvas")!;
  const ctx=stage.getContext("2d",{alpha:false})!;
  const actors=new Actors(ctx);
  const bg=new Image();bg.src=backdrop;
  const select=document.querySelector<HTMLSelectElement>("#review-clip")!;
  const scrub=document.querySelector<HTMLInputElement>("#review-frame")!;
  const speed=document.querySelector<HTMLSelectElement>("#review-speed")!;
  const mirror=document.querySelector<HTMLButtonElement>("#review-mirror")!;
  const pause=document.querySelector<HTMLButtonElement>("#review-pause")!;
  const zoom=document.querySelector<HTMLSelectElement>("#review-zoom")!;
  const status=document.querySelector<HTMLOutputElement>("#review-status")!;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ids=Object.keys(CLIPS) as ClipId[];
  for(const group of [...new Set(ids.map(id=>CLIPS[id].category))]){
    const options=document.createElement("optgroup");options.label=group;
    for(const id of ids.filter(id=>CLIPS[id].category===group))options.append(new Option(CLIPS[id].label,id));
    select.append(options);
  }
  await Promise.all([actors.load(),bg.decode()]);

  const boostReview=buildBoostReview(false), cancelReview=buildBoostReview(true);
  let clip:ClipId="idle_loop",paused=reduced,face:1|-1=1,frame=0,last=0,queued=false;
  function draw(){
    const rect=stage.getBoundingClientRect(),size=backingSize(rect.width,rect.height,devicePixelRatio);
    if(stage.width!==size.width)stage.width=size.width;
    if(stage.height!==size.height)stage.height=size.height;
    ctx.setTransform(size.width/W,0,0,size.height/H,0,0);
    ctx.imageSmoothingQuality="high";
    ctx.drawImage(bg,0,0,W,H);ctx.fillStyle="#11382bc0";ctx.fillRect(0,0,W,H);
    ctx.strokeStyle="#bada955e";ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(0,BASE);ctx.lineTo(W,BASE);ctx.stroke();
    ctx.setLineDash([4,6]);ctx.strokeStyle="#aacdad50";
    ctx.beginPath();ctx.moveTo(0,BASE-56);ctx.lineTo(W,BASE-56);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle="#f0dfb0";ctx.textAlign="center";ctx.font="700 17px system-ui";
    if(clip==="partner_support")ctx.fillText("TOTO BALANCES ON MILO",W/2,270);
    else if(!clip.startsWith("hand_boost")){ctx.fillText("MILO",208,270);ctx.fillText("TOTO",506,270);}
    const f=Math.floor(frame), meta=CLIPS[clip];
    if(clip==="hand_boost"||clip==="hand_boost_cancel"){
      const data=(clip==="hand_boost"?boostReview:cancelReview)[f];
      const enlargement=Number(zoom.value)>1?1.44:1;
      ctx.save();ctx.translate(W/2,BASE-8);ctx.scale(face*enlargement,enlargement);ctx.translate(-305,-256);
      ctx.fillStyle="#7b7750";ctx.fillRect(160,256,280,8);
      ctx.fillStyle="#c19b51";ctx.fillRect(templeBoost.edge,templeBoost.top,108,9);
      ctx.fillStyle="#ffe19c";ctx.fillRect(templeBoost.edge,templeBoost.top,108,2);
      actors.reset();actors.tick(data.chars);
      for(const c of [...data.chars].reverse()){
        actors.draw(c,f/60,false,"play",false,false,{boost:data.boost});
        if(c.who===1&&data.hand&&data.boost)drawBoostHands(ctx,c,data.hand,data.boost.tick);
      }
      ctx.restore();
      const label=data.boost?boostLabel(data.boost):f===0?"Ready":clip==="hand_boost_cancel"?"Back on the ground":"Toto is on the ledge";
      ctx.fillStyle="#f0dfb0";ctx.fillText(label.toUpperCase(),W/2,270);
      scrub.value=String(f);
      status.value=label+" · pose "+Math.min(24,1+Math.floor((data.boost?.tick??(f===0?0:clip==="hand_boost_cancel"?0:f))/3))+"/24"+
        (data.events.length?" · "+data.events.join(", "):"");
      stage.dataset.clip=clip;
      return;
    }
    actors.reset();
    for(let i=-warmup(clip);i<=f;i++){
      const phaseFrame=clip.startsWith("idle_fidget")?Math.max(0,i):i;
      actors.tick([probe(clip,0,phaseFrame,face).c,probe(clip,1,phaseFrame,face).c]);
    }
    const names:string[]=[];
    for(const who of [1,0] as const){
      const show=meta.actors==="both"||meta.actors===(who===1?"milo":"toto");
      if(!show)continue;
      const {c,context,phase,low,t}=probe(clip,who,f,face);
      const enlargement=Number(zoom.value),pivot=clip==="partner_support"?W/2:who===1?208:506;
      ctx.save();ctx.translate(pivot,BASE);ctx.scale(enlargement,enlargement);ctx.translate(-pivot,-BASE);
      if(clip==="milo_push_large"){
        const bx=c.face===1?c.x+c.w+3:c.x-65;
        ctx.fillStyle="#817054";ctx.fillRect(bx,BASE-62,62,62);
        ctx.strokeStyle="#e7cb8d";ctx.lineWidth=2;ctx.strokeRect(bx+6,BASE-56,50,50);
      }
      const sample=actors.draw(c,t,false,phase,low,false,context);
      ctx.restore();
      names.push((who===1?"Milo":"Toto")+": "+sample.pose);
    }
    scrub.value=String(f);
    status.value=names.join("  ·  ")+"  |  "+f+"/"+frames(clip)+" frames";
    stage.dataset.clip=clip;
  }
  function resize(){requestDraw();}
  function requestDraw(){if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;draw();});}}
  function controls(){
    scrub.max=String(frames(clip));pause.textContent=paused?"Play":"Pause";
    mirror.textContent=face===1?"Facing right":"Facing left";
    requestDraw();
  }
  select.addEventListener("change",()=>{clip=select.value as ClipId;frame=0;controls();});
  scrub.addEventListener("input",()=>{paused=true;frame=Number(scrub.value);controls();});
  pause.addEventListener("click",()=>{if(frame>=frames(clip)&&paused)frame=0;paused=!paused;controls();});
  zoom.addEventListener("change",requestDraw);
  mirror.addEventListener("click",()=>{face=face===1?-1:1;controls();});
  document.querySelector("#review-replay")!.addEventListener("click",()=>{frame=0;controls();});
  new ResizeObserver(resize).observe(stage);
  function tick(now:number){
    if(last&&!paused){
      frame+=Math.min(75,now-last)*Number(speed.value)*.06;
      if(frame>=frames(clip)){
        if(CLIPS[clip].loop)frame%=frames(clip);
        else{frame=frames(clip);paused=true;controls();}
      }
      requestDraw();
    }
    last=now;requestAnimationFrame(tick);
  }
  controls();requestAnimationFrame(tick);
}
