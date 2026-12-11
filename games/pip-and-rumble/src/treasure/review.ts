import { T } from "../sim/world";
import { kickElapsed, smooth } from "./choreography";
import { Actors, drawBoostHands } from "./actor";
import { CLIPS, SPECIAL_CLIPS, type ClipId } from "./motion-clips";
import { backingSize } from "./view";
import { TILE, type CharState, type Who, type WorldState } from "../sim/types";
import { boostLabel, BOOST, templeBoost } from "./boost";
import { stackPair } from "./stack";
import { inputs, TreasureRoom } from "./room";
import type { MotionContext } from "./choreography";
import { paintCrystal } from "./crystal";
import { glass, lanternBeam, liftPlatform, sentinel } from "./sentinel";
import { crackedDoor, exitLeaves, plate, stone } from "./objects";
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
    case "exit_wait":c.inExit=true; context.exitWait=face;break;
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

const templeClips=["milo_kick_door","milo_kick_box","milo_push_small","toto_push_small","plate_light_hold","plate_heavy_hold"] as const;
type TempleClip=(typeof templeClips)[number];
function templeReplay(clip:TempleClip){
  const who:Who=CLIPS[clip].actors==="milo"?1:0;
  const id=clip==="milo_kick_door"?6:clip==="milo_kick_box"?7:clip==="plate_heavy_hold"?8:5;
  const room=new TreasureRoom(id), hero=room.s.chars[who];
  const heavy=clip==="plate_heavy_hold", hold=heavy||clip==="plate_light_hold", kick=!!room.puzzle.kick;
  if(id===6)hero.x=room.s.breaks[0].x-hero.w-7;
  if(id===5&&!hold){
    // Keep the old light-stone demonstration independent of the live Moon Plate layout.
    Object.assign(room.s.boxes[0],{x:288,y:224,w:32,h:32,big:false});
  }
  if(!kick&&!hold)hero.x=room.s.boxes[0].x-hero.w-15;
  const plateIndex=heavy?1:0;
  if(hold){
    const b=room.lv.buttons![plateIndex];
    hero.x=b.x*TILE-hero.w-12;
    if(!heavy)room.s.chars[1].x=68;
    if(heavy)for(const [i,b] of room.s.boxes.entries())b.x=96+80*i;
  }
  for(let i=0;i<4;i++)room.step(inputs());
  const samples=[];
  for(let f=0;f<=frames(clip);f++){
    const pair=inputs(), b=room.lv.buttons?.[plateIndex];
    if(kick)pair[who].K=f===12;
    else if(clip==="plate_light_hold"&&f>=81&&f<=103)pair[who].L=true;
    else if(f>=7&&(clip!=="plate_light_hold"||f<81))pair[who].R=!hold||hero.x+hero.w/2<b!.x*TILE+16;
    room.step(pair);
    samples.push({char:{...hero},context:room.motionContext(hero),state:room.snapshot()});
  }
  return {clip,room,samples,kick,hold,who,
    focus:id===7?380:id===6?330:hold?room.lv.buttons![plateIndex].x*TILE+16:292};
}

const guardianClips=["milo_knockout","guard_patrol","caught_reaction","lift_ride","crystal_glass_patrol","crystal_stone_drop"] as const;
type GuardianClip=(typeof guardianClips)[number];
function guardianReplay(clip:GuardianClip){
  const room=new TreasureRoom(clip==="caught_reaction"?9:clip==="lift_ride"?11:clip==="crystal_glass_patrol"?16:clip==="crystal_stone_drop"?13:10);
  const [t,m]=room.s.chars, lift=room.s.lifts[0], guard=room.s.guards[0];
  if(clip==="caught_reaction"){t.x=245;t.y=5*TILE-t.h;}
  if(clip==="milo_knockout")m.x=guard.x-12-m.w-5;
  if(clip==="crystal_stone_drop")t.x=room.s.boxes[0].x-t.w-5;
  if(clip==="guard_patrol"){t.x=5;m.x=35;}
  if(clip==="lift_ride"){t.x=lift.x+38;m.x=lift.x+64;lift.wait=20;}
  const samples=[];
  for(let f=0;f<=frames(clip);f++){
    const pair=inputs();
    if(clip==="caught_reaction"&&f>=14)pair[0].R=true;
    if(clip==="crystal_stone_drop"&&f>=8&&room.s.boxes[0].y===4*TILE)pair[0].R=true;
    if(clip==="milo_knockout"&&f===11)pair[1].K=true;
    room.step(pair);
    samples.push({state:room.snapshot(),contexts:room.s.chars.map(c=>room.motionContext(c))});
  }
  return {room,samples};
}

function partnerPushReplay(mover:Who){
  const world=new TreasureRoom(4),[t,m]=world.s.chars;
  const leader=world.s.chars[mover], partner=world.s.chars[mover===0?1:0];
  leader.x=180;partner.x=leader.x+leader.w+15;
  leader.face=1;partner.face=1;
  t.y=256-t.h;m.y=256-m.h;
  const samples:{chars:[CharState,CharState];contact:WorldState["partnerContact"]}[]=[];
  for(let f=0;f<=120;f++){
    const pair=inputs();
    pair[mover].R=f>=8&&f<79;
    pair[mover].L=f>=92;
    world.step(pair);
    samples.push({chars:world.s.chars.map(c=>({...c})) as [CharState,CharState],contact:world.s.partnerContact});
  }
  return samples;
}

function pairedStackReplay(top:Who){
  const w=new TreasureRoom(4), upper=w.s.chars[top], base=w.s.chars[top===1?0:1];
  base.x=222-base.w/2;base.y=256-base.h;
  upper.x=222-upper.w/2;upper.y=base.y-upper.h-16;
  const samples=[];
  for(let f=0;f<=120;f++){
    const pair=inputs();
    pair[base.who].R=f>=40&&f<(top===0?68:65);
    w.step(pair);
    samples.push(w.s.chars.map(c=>({...c})) as [CharState,CharState]);
  }
  return samples;
}

export async function mountReview(initialClip:string|null=null){
  const stage=document.querySelector<HTMLCanvasElement>("#review-canvas")!;
  const ctx=stage.getContext("2d",{alpha:false})!;
  const actors=new Actors(ctx);
  const bg=new Image();bg.src=backdrop;
  const cave=document.createElement("canvas");cave.width=W;cave.height=H;
  paintCrystal(cave.getContext("2d")!,W,H);
  const select=document.querySelector<HTMLSelectElement>("#review-clip")!;
  const scrub=document.querySelector<HTMLInputElement>("#review-frame")!;
  const speed=document.querySelector<HTMLSelectElement>("#review-speed")!;
  const mirror=document.querySelector<HTMLButtonElement>("#review-mirror")!;
  const pause=document.querySelector<HTMLButtonElement>("#review-pause")!;
  const zoom=document.querySelector<HTMLSelectElement>("#review-zoom")!;
  const status=document.querySelector<HTMLOutputElement>("#review-status")!;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ids=(Object.keys(CLIPS) as ClipId[]).filter(id=>!id.startsWith("crystal_"));
  const specials=document.createElement("optgroup");specials.label="Special moves";
  const featured=new Set<ClipId>(SPECIAL_CLIPS);
  for(const id of SPECIAL_CLIPS)specials.append(new Option(CLIPS[id].label,id));
  select.append(specials);
  for(const group of [...new Set(ids.map(id=>CLIPS[id].category))]){
    const options=document.createElement("optgroup");options.label=group;
    for(const id of ids.filter(id=>CLIPS[id].category===group&&!featured.has(id)))options.append(new Option(CLIPS[id].label,id));
    select.append(options);
  }
  await Promise.all([actors.load(),bg.decode()]);

  const guardianReview=new Map<ClipId,ReturnType<typeof guardianReplay>>(guardianClips.filter(id=>!id.startsWith("crystal_")).map(id=>[id,guardianReplay(id)]));
  const templeReview=new Map<ClipId,ReturnType<typeof templeReplay>>(templeClips.map(id=>[id,templeReplay(id)]));
  const partnerPushes=[partnerPushReplay(0),partnerPushReplay(1)];
  const stackOnMilo=pairedStackReplay(0),stackOnToto=pairedStackReplay(1);
  const boostReview=buildBoostReview(false), cancelReview=buildBoostReview(true);
  let clip:ClipId=ids.find(id=>id===initialClip)??"idle_loop",paused=reduced,face:1|-1=1,frame=0,last=0,queued=false;
  select.value=clip;
  function draw(){
    const rect=stage.getBoundingClientRect(),size=backingSize(rect.width,rect.height,devicePixelRatio);
    if(stage.width!==size.width)stage.width=size.width;
    if(stage.height!==size.height)stage.height=size.height;
    ctx.setTransform(size.width/W,0,0,size.height/H,0,0);
    ctx.imageSmoothingQuality="high";
    const crystal=clip.startsWith("crystal_");
    ctx.drawImage(crystal?cave:bg,0,0,W,H);ctx.fillStyle=crystal?"#14182b33":"#11382bc0";ctx.fillRect(0,0,W,H);
    ctx.strokeStyle="#bada955e";ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(0,BASE);ctx.lineTo(W,BASE);ctx.stroke();
    ctx.setLineDash([4,6]);ctx.strokeStyle="#aacdad50";
    ctx.beginPath();ctx.moveTo(0,BASE-56);ctx.lineTo(W,BASE-56);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle="#f0dfb0";ctx.textAlign="center";ctx.font="700 17px system-ui";
    if(!clip.startsWith("partner_")&&!clip.startsWith("hand_boost")&&!templeReview.has(clip)&&!guardianReview.has(clip)){ctx.fillText("MILO",208,270);ctx.fillText("TOTO",506,270);}
    const f=Math.floor(frame), meta=CLIPS[clip];
    if(clip==="partner_celebrate"){
      ctx.save();
      const z=Number(zoom.value)>1?2.32:1.45;
      ctx.translate(W/2,BASE-8);ctx.scale(face*z,z);ctx.translate(-74,-72);
      const beat=actors.drawCelebration(ctx,f/60,reduced);
      ctx.restore();
      ctx.fillText(meta.label,W/2,270);scrub.value=String(f);
      status.value=beat+" · "+f+"/"+frames(clip);stage.dataset.clip=clip;
      return;
    }
    if(clip==="exit_duo"){
      const t=f/60, middle=W/2, top=BASE-114;
      ctx.save();ctx.translate(middle,BASE);const z=Number(zoom.value)>1?1.42:1;
      ctx.scale(face*z,z);ctx.translate(-middle,-BASE);
      ctx.fillStyle="#315745";ctx.beginPath();ctx.roundRect(middle-63,top,126,114,[24,24,0,0]);ctx.fill();
      const shine=ctx.createRadialGradient(middle,BASE-40,8,middle,BASE-40,64);
      shine.addColorStop(0,"#fff4a8");shine.addColorStop(1,"#ecca5a00");ctx.fillStyle=shine;ctx.fillRect(middle-62,top,124,114);
      exitLeaves(ctx,middle-56,top+5,112,109,smooth((t-.23)/.46),"#ffcf70");
      for(const who of [1,0] as const){
        const {c}=probe(clip,who,f,1);const start=middle+(who===1?-36:40);
        c.x=start-c.w/2;c.inExit=true;
        actors.draw(c,t,false,"outro",false,reduced,{duoExit:{dx:middle+(who===1?-9:9)-start,face:who===1?1:-1}});
      }
      ctx.restore();
      ctx.fillStyle="#f0dfb0";ctx.fillText(meta.label,middle,270);
      scrub.value=String(f);status.value=(t<.42?"Both arrived":t<.99?"Door opens • step through":"Both inside")+" · "+f+"/"+frames(clip);
      stage.dataset.clip=clip;return;
    }
    if(clip==="partner_push"||clip==="partner_push_reverse"){
      const mover:Who=clip==="partner_push"?0:1, samples=partnerPushes[mover], sample=samples[f];
      actors.reset();
      for(let i=0;i<=f;i++)actors.tick(samples[i].chars);
      const enlargement=Number(zoom.value)>1?1.65:1;
      ctx.save();ctx.translate(W/2,BASE-8);ctx.scale(face*enlargement,enlargement);ctx.translate(-236,-256);
      ctx.fillStyle="#756d4c";ctx.fillRect(95,256,286,9);
      ctx.fillStyle="#c0ab77";ctx.fillRect(95,256,286,2);
      for(const c of [...sample.chars].reverse())actors.draw(c,f/60,false,"play",false,reduced,{partnerContact:sample.contact});
      ctx.restore();
      ctx.fillStyle="#f0dfb0";ctx.fillText(meta.label,W/2,270);
      const beat=sample.contact?"Shoulder contact • slow steps":f>=92?"Back away • partner stays put":f>=79?"Release • both stop":"Approach";
      scrub.value=String(f);status.value=beat+" · "+f+"/120";stage.dataset.clip=clip;return;
    }
    if(clip==="partner_support"||clip==="partner_support_reverse"){
      const top:Who=clip==="partner_support"?0:1;
      const samples=top===0?stackOnMilo:stackOnToto;
      const chars=samples[f], contact=stackPair(chars);
      const base=chars[top===1?0:1], upper=chars[top];
      actors.reset();
      for(let i=0;i<=f;i++)actors.tick(samples[i]);
      const enlargement=Number(zoom.value)>1?1.65:1;
      ctx.save();ctx.translate(W/2,BASE-8);ctx.scale(face*enlargement,enlargement);ctx.translate(-255,-256);
      ctx.fillStyle="#756d4c";ctx.fillRect(155,256,234,9);
      ctx.fillStyle="#c0ab77";ctx.fillRect(155,256,234,2);
      const basePose=actors.draw(base,f/60,false,"play",false,false,{stack:contact,loaded:!!contact});
      const stackY=contact?actors.stackOffset(base,f/60,false,{stack:contact,loaded:true}):0;
      const upperPose=actors.draw(upper,f/60,false,"play",false,false,{stack:contact,onPartner:!!contact,stackY});
      ctx.restore();
      ctx.fillStyle="#f0dfb0";ctx.fillText(top===0?"TOTO ON MILO":"MILO ON TOTO",W/2,270);
      const beat=contact?(top===0?(f<40?"Milo steadies Toto":"Toto balances as Milo moves away"):
        f>=40?"Toto steps out • Milo wobbles":upperPose.pose==="stack-catch"?"Milo lands with arms out":"Milo balances • Toto stays planted"):
        f<40?"Landing approach":top===0?"Lost footing • Toto drops":upper.grounded?"Milo settles on the floor":"Lost footing • Milo drops straight down";
      scrub.value=String(f);status.value=beat+" · "+basePose.pose+" / "+upperPose.pose+" · "+f+"/120";
      stage.dataset.clip=clip;
      return;
    }
    const guardReview=guardianReview.get(clip);
    if(guardReview){
      const room=guardReview.room, sample=guardReview.samples[f];
      room.restore(sample.state);
      actors.reset();
      for(let i=0;i<=f;i++)actors.tick(guardReview.samples[i].state.chars);
      const wide=clip==="caught_reaction"||clip==="lift_ride"||crystal;
      const enlargement=Number(zoom.value)>1?(wide?1.07:1.55):1;
      const focus=clip==="caught_reaction"?354:clip==="lift_ride"?366:clip==="crystal_glass_patrol"?398:clip==="crystal_stone_drop"?224:434;
      ctx.save();ctx.translate(W/2,BASE-9);ctx.scale(face*enlargement,enlargement);ctx.translate(-focus,-256);
      for(let y=2;y<room.rows;y++)for(let x=0;x<room.cols;x++){
        const tile=room.tileAt(x,y);
        if(tile===3)glass(ctx,x*TILE,y*TILE);
        if(tile===2){ctx.fillStyle="#84b7df";ctx.fillRect(x*TILE,y*TILE,TILE,5);}
        if(tile===1&&room.tileAt(x,y-1)!==1){
          ctx.fillStyle="#756d4c";ctx.fillRect(x*TILE,y*TILE,TILE,10);
          ctx.fillStyle="#c0ab77";ctx.fillRect(x*TILE,y*TILE,TILE,2);
        }
      }
      for(const l of sample.state.lifts)liftPlatform(ctx,l,1);
      for(const b of sample.state.boxes)if(!b.gone)stone(ctx,b,crystal);
      for(const [i,k] of sample.state.guards.entries()){
        lanternBeam(ctx,room,i,sample.state.caught?.guard===i);
        sentinel(ctx,k,sample.state.frame,sample.state.caught?.guard===i,false);
      }
      const tracked=clip==="guard_patrol"||clip==="crystal_glass_patrol"?[]:clip==="milo_knockout"?[1] as const:clip==="caught_reaction"||clip==="crystal_stone_drop"?[0] as const:[1,0] as const;
      const poses=tracked.map(id=>actors.draw(sample.state.chars[id],f/60,false,"play",false,false,sample.contexts[id]).clip);
      ctx.restore();ctx.fillStyle="#f0dfb0";ctx.fillText(CLIPS[clip].label,W/2,270);
      const event=sample.state.events.find(e=>e==="ko"||e==="caught"||e==="kick_contact"||e==="box-land");
      const g=sample.state.guards[0];
      const state=event??(sample.state.caught?"Spotted through glass":g?.mode??poses.join(" / "));
      scrub.value=String(f);status.value=state+" · "+f+"/"+frames(clip);
      stage.dataset.clip=clip;
      return;
    }
    const temple=templeReview.get(clip);
    if(temple){
      const sample=temple.samples[f], room=temple.room;
      actors.reset();
      for(let i=0;i<=f;i++){
        const frame=temple.samples[i];
        actors.tick(clip==="plate_light_hold"?frame.state.chars:[frame.char],frame.context.totoPlate);
      }
      const enlargement=Number(zoom.value)>1?(room.id===7?1.09:1.45):1;
      ctx.save();ctx.translate(W/2,BASE-7);ctx.scale(face*enlargement,enlargement);
      ctx.translate(-temple.focus,-256);
      for(let y=4;y<room.rows;y++)for(let x=0;x<room.cols;x++)if(room.tileAt(x,y)===1&&room.tileAt(x,y-1)!==1){
        ctx.fillStyle="#797651";ctx.fillRect(x*TILE,y*TILE,TILE,9);
        ctx.fillStyle="#bdad78";ctx.fillRect(x*TILE,y*TILE,TILE,2);
      }
      for(const b of sample.state.breaks)crackedDoor(ctx,b,false);
      for(const [i,b] of (room.lv.buttons??[]).entries())plate(ctx,b,sample.state.pressed[i],b.heavy?"#ffd162":room.puzzle.accent);
      for(const b of sample.state.boxes)stone(ctx,b);
      if(clip==="plate_light_hold")actors.draw(sample.state.chars[1],f/60,false,"play",false,false);
      const shown=actors.draw(sample.char,f/60,false,"play",false,clip==="plate_light_hold"&&reduced,sample.context);
      ctx.restore();
      ctx.fillStyle="#f0dfb0";ctx.fillText(CLIPS[clip].label,W/2,270);
      const events=sample.state.events.filter(e=>/kick|break|button|box/.test(e));
      let beat=shown.clip??shown.pose as string;
      if(clip==="plate_light_hold"&&shown.clip===clip){
        beat=shown.pose==="land"?"Plant both feet":sample.context.totoPlate
          ? "Hold and look to Milo" : "Spring off";
      }
      if((clip==="milo_kick_door"||clip==="milo_kick_box")&&sample.char.kickT){
        const kickFrame=kickElapsed(sample.char.kickT);
        beat=kickFrame<T.kickHitFrame?"Plant and chamber the knee":kickFrame===T.kickHitFrame?"Foot contact":kickFrame===T.kickHitFrame+1?"Follow-through":"Retract and plant";
      }
      scrub.value=String(f);status.value=beat+" · "+f+"/"+frames(clip)+(events.length?" · "+events.join(", "):"");
      stage.dataset.clip=clip;
      return;
    }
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
      const enlargement=Number(zoom.value),pivot=who===1?208:506;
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
