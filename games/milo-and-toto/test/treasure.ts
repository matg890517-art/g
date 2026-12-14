import { kickElapsed, kickKeyframe } from "../src/treasure/choreography";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { TreasureRoom, inputs } from "../src/treasure/room";
import type { CharInput, Who } from "../src/sim/types";

const active = (world: TreasureRoom, count: number, who: Who = 0, keys: Partial<CharInput> = {}) => {
  for (let frame = 0; frame < count; frame++) {
    const pair = inputs();
    Object.assign(pair[who], keys);
    world.step(pair);
  }
};
const until = (world: TreasureRoom, done: () => boolean, who: Who, keys: Partial<CharInput>, max = 180) => {
  for (let frame = 0; frame < max && !done(); frame++) active(world, 1, who, keys);
  assert.ok(done(), JSON.stringify({ who, keys, chars:world.s.chars.map(c=>[c.x,c.y,c.grounded]), crate: world.s.boxes[0]?.x, switched:world.switched, status:world.s.status, caught:world.s.caught }));
};

const room = new TreasureRoom();
const [toto,milo] = room.s.chars;
const crate = room.s.boxes[0];
active(room, 5);
const start = crate.x;
active(room, 37, 0, {R:true});
assert.equal(crate.x,start,"Toto must not move the heavy crate");
assert.equal(room.linkActive("exit-gate"),false);
until(room,()=>toto.grounded&&toto.y+toto.h===192,0,{R:true,J:true},80);
until(room,()=>room.seated,1,{R:true});
assert.ok(crate.x > start,"Milo seats the heavy crate");
assert.equal(room.linkActive("exit-gate"),false,"crate alone must not open the gate");
until(room,()=>toto.x >= 322 && toto.grounded && toto.y+toto.h===192,0,{R:true,J:true},80);
active(room,8);
until(room,()=>room.switched,0,{R:true,J:true});
assert.equal(room.linkActive("exit-gate"),true);
until(room,()=>room.starCount()===1,0,{R:true});
until(room,()=>milo.inExit,1,{L:true});
assert.equal(room.s.status,"play","one character isn't enough");
until(room,()=>room.s.status==="won",0,{L:true},300);
assert.ok(toto.inExit && milo.inExit);
const fake = new TreasureRoom();
fake.s.switched[0]=true;
assert.equal(fake.linkActive("exit-gate"),false,"switch alone must not open the gate");
assert.equal(new TreasureRoom().s.status,"play","restart makes a new playable room");
console.log("Milo & Toto: only Milo moves the crate; Toto reaches the switch; both must exit; reset works.");

const { Choreography, poses, sceneSeconds } = await import("../src/treasure/choreography");
for (const hero of ["milo","toto"]) for (const pose of poses) {
  assert.ok(existsSync(new URL(`../src/treasure/art/${hero}-${pose}.webp`,import.meta.url)),`Missing ${hero} / ${pose} artwork`);
}
const motion = new Choreography();
const heavy = { ...new TreasureRoom().s.chars[1], grounded:true };
motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"idle");
heavy.vx=115;
const footfalls = new Set();
for(let i=0;i<28;i++){heavy.x+=2;motion.tick([heavy]);footfalls.add(motion.sample(heavy,i/60,"play",false,false).pose);}
assert.deepEqual([...footfalls].sort(),["contact","passing","recover","reverse"]);
heavy.pushing=true;
motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"land","heavy hero braces before extension");
for(let i=0;i<5;i++)motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"action");
heavy.pushing=false;heavy.grounded=false;heavy.vy=-180;motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).clip,"jump_anticipate");
for(let i=0;i<4;i++)motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"leap");
heavy.vy=0;motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"apex");
heavy.vy=180;motion.tick([heavy]);
assert.equal(motion.sample(heavy,0,"play",false,false).pose,"drop");
heavy.grounded=true;motion.tick([heavy]);
assert.ok(motion.sample(heavy,0,"play",false,false).sy<1,"ground impact compresses the pose");
const light = new TreasureRoom().s.chars[0];
assert.equal(motion.sample(light,0,"play",true,false).pose,"action");
const crawl=new Set();
light.grounded=true;light.vx=140;
for(let i=0;i<26;i++){light.x+=2.4;motion.tick([light]);crawl.add(motion.sample(light,0,"play",true,false).pose);}
assert.deepEqual([...crawl].sort(),["action","action-step"]);
assert.equal(motion.sample(light,sceneSeconds.intro,"intro",false,false).x,0,"intro settles at the true spawn");
assert.equal(motion.sample(light,1,"outro",false,true).y,0,"reduced-motion results stay planted");
console.log("Milo & Toto animation: gait, brace, launch, landing, crawl, intro and reduced motion verified.");

const { parseRoom } = await import("../src/treasure/room");
assert.equal(parseRoom("2"),2);
assert.equal(parseRoom("3"),3);
for(const invalid of [null,"0","17","2abc","-1"])assert.equal(parseRoom(invalid),1);

const canopy = new TreasureRoom(2);
const [canopyToto,canopyMilo] = canopy.s.chars;
active(canopy,4);
until(canopy,()=>canopyToto.x>=134&&canopyToto.grounded&&canopyToto.y+canopyToto.h===192,0,{R:true,J:true});
assert.ok(canopy.s.doors.every(d=>d.id!=="exit-gate"),"the reward has no physical gate");
assert.equal(canopy.linkActive("exit-gate"),false);
assert.equal(canopy.goals[0],true,"Toto reaches the hanging shelf");
active(canopy,4);
until(canopy,()=>canopyToto.x>=228&&canopyToto.grounded&&canopyToto.y+canopyToto.h===160,0,{R:true,J:true});
until(canopy,()=>canopy.switched,0,{R:true});
assert.equal(canopy.linkActive("exit-gate"),true);
until(canopy,()=>canopy.starCount()===1,0,{R:true});
until(canopy,()=>canopyToto.inExit,0,{R:true});
assert.equal(canopy.s.status,"play","Toto alone cannot win the canopy room");
until(canopy,()=>canopy.s.status==="won",1,{R:true},400);

const relay = new TreasureRoom(3);
const [relayToto,relayMilo] = relay.s.chars;
active(relay,4);
active(relay,105,1,{R:true});
assert.ok(relayMilo.x+relayMilo.w<=relay.s.doors.find(d=>d.id==="stone-gate")!.x,"Milo cannot enter the stone chamber first");
assert.equal(relay.s.boxes[0].x,11*32);
assert.equal(relay.linkActive("stone-gate"),false);
until(relay,()=>relayToto.x>=134&&relayToto.grounded&&relayToto.y+relayToto.h===192,0,{R:true,J:true});
active(relay,4);
until(relay,()=>relayToto.x>=200&&relayToto.grounded&&relayToto.y+relayToto.h===160,0,{R:true,J:true});
until(relay,()=>relay.sealActive(0),0,{R:true});
assert.equal(relay.linkActive("stone-gate"),true);
assert.equal(relay.linkActive("exit-gate"),false,"the first seal opens only the stone chamber");
assert.equal(relay.sealReady(1),false);
until(relay,()=>relay.seated,1,{R:true},320);
assert.equal(relay.sealReady(1),false,"the east seal still needs Milo at the west plate");
assert.equal(relay.linkActive("exit-gate"),false,"the stone alone does not open the exit");
active(relay,4);
until(relay,()=>relayToto.x+relayToto.w===relayMilo.x,0,{R:true});
until(relay,()=>relayToto.x>=452&&relayToto.grounded&&relayToto.y+relayToto.h===192,0,{R:true,J:true});
active(relay,4);
until(relay,()=>!!relay.s.onSwitch[1],0,{R:true,J:true});
assert.equal(relay.switched,false,"Toto cannot operate the unpowered east seal");
until(relay,()=>relay.relayEastReady,1,{L:true},350);
assert.equal(relay.switched,true);
active(relay,4);
until(relay,()=>relayToto.x+relayToto.w<=17*32,0,{L:true},55);
until(relay,()=>relayToto.grounded&&relayToto.y+relayToto.h===4*32,0,{L:true,J:true},110);
active(relay,3);
until(relay,()=>relayToto.grounded&&relayToto.y+relayToto.h===3*32,0,{L:true,J:true},110);
until(relay,()=>relay.starCount()===1,0,{L:true},100);
until(relay,()=>relayMilo.inExit,1,{L:true},400);
assert.equal(relay.s.status,"play","Milo alone cannot win the relay");
until(relay,()=>relay.s.status==="won",0,{L:true},400);
assert.deepEqual(relay.goals,[true,true,true]);
assert.deepEqual(new TreasureRoom(3).goals,[false,false,false]);
console.log("Canopy Passage and Sunstone Relay: complete recorded-input clears, correct role order, relics, resets, and both-at-exit wins.");

const baseline=new TreasureRoom(2), scout={...baseline.s.chars[0],grounded:true};
function animationRun(batch:number){
  const a=new Choreography(), c={...scout};
  const result=[];
  for(let base=0;base<600;base+=batch)for(let step=base;step<Math.min(600,base+batch);step++){
    if(step===1)c.vx=24;
    if(step===8)c.vx=55;
    if(step===15)c.vx=146;
    if(step===27)c.vx=49;
    if(step===30){c.vx=-26;c.face=-1;}
    if(step===42){c.vy=-455;c.grounded=false;}
    if(step===50)c.vy=-240;
    if(step===62)c.vy=0;
    if(step===69)c.vy=360;
    if(step===76){c.grounded=true;c.vy=0;}
    if(step===91){c.grounded=false;c.vy=150;}
    if(step===95){c.grounded=true;c.vy=0;}
    if(step===110)c.vx=0;
    if(step===180)c.inExit=true;
    if(step===198)c.inExit=false;
    c.x+=c.vx/60;
    a.tick([c]);
    const p=a.sample(c,step/60,"play",false,false,{edge:step===165,onPartner:step===167});
    result.push([p.clip,p.pose,p.facing,p.sx,p.sy] as const);
  }
  return result;
}
const normal=animationRun(1);
assert.deepEqual(normal,animationRun(8),"grouping steps into 8x batches must not change render state");
const clipsShown=new Set(normal.map(s=>s[0]));
for(const expected of ["idle_loop","move_start","walk_loop","run_loop","brake_stop","turn_180","jump_anticipate","jump_rise","jump_apex","jump_fall","land_hard","land_soft","edge_balance","partner_support","exit_enter","idle_fidget_01"] as const){
  assert.ok(clipsShown.has(expected),expected);
}
assert.equal(normal[30][2],1,"turn initially holds the old direction");
assert.equal(normal[34][2],-1,"turn finishes facing the real direction");
const steady=new Choreography();
for(let i=0;i<555;i++)steady.tick([scout]);
assert.equal(steady.sample(scout,0,"play",false,false).clip,"idle_fidget_02");
assert.equal(steady.sample(scout,0,"play",false,true).clip,"idle_loop");
const [upper,lower]=baseline.s.chars;
upper.x=lower.x+5;upper.y=lower.y-upper.h;upper.grounded=true;
assert.equal(baseline.motionContext(upper).onPartner,true);
assert.equal(baseline.motionContext(lower).loaded,true);
upper.x=lower.x+lower.w;
assert.equal(baseline.motionContext(upper).onPartner,false);
console.log("Foundation clips: low/full speed, left hand-off, both landings, support, timed idles, exit and grouped replay verified.");

const { BOOST, templeBoost }=await import("../src/treasure/boost");
assert.equal(parseRoom("4"),4);
const helping=new TreasureRoom(4),[raised,lifter]=helping.s.chars;
active(helping,4);
assert.ok(helping.boostReady,"the spawn is on the carved station and both heroes are grounded");
const framesByEvent:Record<string,number[]>={};
const origin=[raised.x,raised.y,lifter.x,lifter.y];
for(let tick=1;tick<=72;tick++){
  const pair=inputs();
  pair[1]={K:tick===1||tick===60,J:true,R:true,L:false}; // starting wins over move; locked until recovery
  pair[0]={K:false,J:true,R:true,L:false};
  helping.step(pair);
  for(const event of helping.s.events)(framesByEvent[event]??=[]).push(tick);
  if(tick>=BOOST.attach&&tick<=BOOST.release){
    assert.equal(raised.x+raised.w/2,Math.round(helping.hand!.x),"Toto is attached to the hands in X");
    assert.equal(raised.y+raised.h,Math.round(helping.hand!.y),"Toto is attached to the hands in Y");
  }
  assert.equal(lifter.x,origin[2]);
  assert.equal(lifter.y,origin[3]);
  assert.equal(helping.solidIn(raised.x,raised.y,raised.w,raised.h),false);
}
assert.deepEqual(framesByEvent.boost_attach,[BOOST.attach]);
assert.deepEqual(framesByEvent.boost_release,[BOOST.release]);
assert.deepEqual(framesByEvent.ledge_grab,[BOOST.release]);
assert.deepEqual(framesByEvent.boost_land,[BOOST.land]);
assert.equal(helping.boost,undefined);
assert.equal(raised.y+raised.h,templeBoost.top);
assert.ok(raised.grounded);
assert.equal(helping.linkActive("exit-gate"),false);
until(helping,()=>helping.switched,0,{R:true});
until(helping,()=>helping.starCount()===1,0,{R:true});
until(helping,()=>raised.inExit,0,{R:true},300);
assert.equal(helping.s.status,"play","Toto alone cannot win the boost room");
until(helping,()=>helping.s.status==="won",1,{R:true},350);
assert.deepEqual(helping.goals,[true,true,true]);

for(const cancelTick of [4,22,37,55]){
  const r=new TreasureRoom(4),[a,b]=r.s.chars;
  active(r,4);
  const start=[a.x,a.y,b.x,b.y], events:string[]=[];
  for(let f=0;f<100;f++){
    active(r,1,1,{K:f===0||f===cancelTick});events.push(...r.s.events);
  }
  assert.equal(events.filter(e=>e==="boost_cancel").length,1);
  assert.ok(!events.includes("boost_release"));
  assert.equal(r.boost,undefined);
  assert.ok(a.grounded);
  assert.deepEqual([a.x,a.y,b.x,b.y],start,"cancel lowers Toto back to the original safe ground");
  assert.ok(r.boostReady,"the move can be retried after cancellation");
}

const wrong=new TreasureRoom(4);
active(wrong,4);
wrong.s.chars[1].face=-1;
assert.equal(wrong.boostReady,false);
active(wrong,1,1,{K:true});
assert.equal(wrong.boost,undefined);
wrong.s.chars[1].face=1;
wrong.s.chars[0].x-=60;
active(wrong,1);
assert.equal(wrong.boostReady,false);
const blocked=new TreasureRoom(4);
active(blocked,4);
blocked.s.doors.push({id:"test-obstruction",x:326,y:134,w:32,h:28,open:0});
assert.equal(blocked.boostReady,false,"an obstructed ledge is rejected before attaching");
const moved=new TreasureRoom(4);
active(moved,4);
active(moved,1,1,{K:true});active(moved,45);
moved.s.doors.push({id:"test-obstruction",x:326,y:134,w:32,h:28,open:0});
active(moved,10);
assert.equal(moved.boost?.returning,true,"an obstruction introduced mid-lift cancels");
active(moved,60);
assert.equal(moved.boost,undefined);
assert.ok(moved.s.chars[0].grounded);
assert.equal(moved.s.chars[0].y+raised.h,256);
const solo=new TreasureRoom(4),plain=solo.s.chars[0];
active(solo,4);
active(solo,90,0,{R:true,J:true});
assert.equal(solo.goals[0],false,"a normal floor jump does not reach the balcony");
assert.equal(plain.y+plain.h,256);

function boostReplay(batch:number){
  const r=new TreasureRoom(4),trace:unknown[]=[];
  for(let f=0;f<105;f+=batch)for(let i=f;i<Math.min(105,f+batch);i++){
    active(r,1,1,{K:i===5});
    trace.push([r.boost&&{...r.boost},...r.s.chars.map(c=>[c.x,c.y,c.grounded]),[...r.s.events]]);
  }
  return trace;
}
assert.deepEqual(boostReplay(1),boostReplay(8));
console.log("Helping Hand: complete clear, anchor, one-shot markers, four cancellation windows, invalid/blocked ledge, and grouped replay verified.");

const {T}=await import("../src/sim/world");
const stepper=(r:TreasureRoom,who:Who,keys:Partial<CharInput>,n=1)=>active(r,n,who,keys);
const right={R:true},jump={R:true,J:true};
const bothOut=(r:TreasureRoom)=>{
  assert.equal(r.s.status,"won");
  assert.equal(r.starCount(),1);
  assert.deepEqual(r.goals,[true,true,true]);
};
const moon=new TreasureRoom(5),[moonToto,moonMilo]=moon.s.chars;
active(moon,4);
assert.equal(moon.linkActive("moon-shutter"),false);
until(moon,()=>moon.s.pressed[0],0,{R:true},90);
active(moon,5);
assert.equal(moon.linkActive("moon-shutter"),true,"Toto powers the shutter while standing below the scaffold");
until(moon,()=>moonMilo.x+moonMilo.w>=moonToto.x,1,right);
until(moon,()=>moonMilo.x>=6*32,1,jump,115);
active(moon,8);
until(moon,()=>moon.s.boxes[0].x+moon.s.boxes[0].w===11*32,1,right,265);
active(moon,4);
assert.equal(moon.linkActive("exit-gate"),true,"only the heavy stone anchors the east gate");
// Back out from beneath the west ledge before jumping onto it.
until(moon,()=>moonToto.x+moonToto.w<4*32,0,{L:true},90);
active(moon,4);
until(moon,()=>moonToto.grounded&&moonToto.y+moonToto.h===7*32,0,jump,100);
active(moon,4);
until(moon,()=>moonToto.grounded&&moonToto.y+moonToto.h===5*32,0,jump,110);
assert.equal(moon.linkActive("moon-shutter"),false,"the high route bypasses a closed shutter");
active(moon,4);
until(moon,()=>moonToto.x>=8*32&&moonToto.grounded,0,right,120);
until(moon,()=>moonToto.x>=12*32&&moonToto.grounded&&moonToto.y+moonToto.h===6*32,0,jump,170);
until(moon,()=>moon.starCount()===1,0,right,150);
until(moon,()=>moonToto.inExit,0,right,240);
until(moon,()=>moonMilo.grounded&&moonMilo.y+moonMilo.h===7*32,1,{J:true},100);
active(moon,4);
active(moon,1);
until(moon,()=>moonMilo.x>=9*32&&moonMilo.grounded&&moonMilo.y+moonMilo.h===6*32,1,jump,130);
until(moon,()=>moon.s.status==="won",1,right,230);
bothOut(moon);
const personPlate=new TreasureRoom(5);
active(personPlate,4);
Object.assign(personPlate.s.chars[0],{x:5*32+5});
active(personPlate,3);
assert.ok(personPlate.s.pressed[0],"Toto’s weight activates the light plate");
assert.equal(personPlate.motionContext(personPlate.s.chars[0]).plate,"light");
assert.equal(personPlate.goals[1],false,"standing there is not parking a stone");
Object.assign(personPlate.s.chars[0],{x:12*32+5});
active(personPlate,3);
assert.equal(personPlate.linkActive("moon-shutter"),false);

// Replay the same contacts that drive the renderer. Test both kinds of release.
for(const jumpOff of [false,true]){
  const r=new TreasureRoom(5),[t,m]=r.s.chars, animated=new Choreography();
  let beat=0;
  const frame=(keys:Partial<CharInput>={},reduced=false)=>{
    const pair=inputs();Object.assign(pair[0],keys);
    r.step(pair);animated.tick(r.s.chars,r.totoPlate());
    return animated.sample(t,++beat/60,"play",r.inLowPassage(t.x,t.y,t.w,t.y+t.h),reduced,r.motionContext(t));
  };
  for(let i=0;i<5;i++)frame();
  const b=r.lv.buttons![0];
  assert.notEqual(frame().clip,"plate_light_hold","Toto does not animate before the plate depresses");
  t.x=b.x*32+16-t.w/2;
  const press=frame();
  assert.equal(press.clip,"plate_light_hold");
  assert.equal(press.pose,"land");
  assert.ok(press.sy<.88);
  for(let i=0;i<18;i++)frame();
  const hold=frame();
  assert.equal(hold.pose,"idle");
  assert.equal(hold.facing,-1,"Toto checks on Milo to the left");
  assert.equal(hold.y,0,"soles stay anchored during the hold");
  assert.equal(frame({},true).sy,1,"reduced motion uses a static pose");
  const oldX=m.x;
  let sprung=false;
  for(let i=0;i<25;i++){
    const pose=frame({L:true,J:jumpOff&&i===0});
    sprung ||= !r.totoPlate()&&pose.clip==="plate_light_hold"&&pose.sy>1;
  }
  assert.ok(sprung,jumpOff?"spring on takeoff":"spring on step-off");
  assert.equal(m.x,oldX);
  assert.ok(!r.linkActive("moon-shutter"),"plate and gate release normally");
  animated.reset();
  assert.notEqual(animated.sample(t,0,"play",false,false,r.motionContext(t)).clip,"plate_light_hold");
}

const cracked=new TreasureRoom(6),[crackToto,crackMilo]=cracked.s.chars;
active(cracked,4);
until(cracked,()=>crackToto.x+crackToto.w===crackMilo.x,0,right);
until(cracked,()=>crackToto.x+crackToto.w===cracked.s.breaks[0].x&&crackToto.grounded,0,jump);
active(cracked,20,0,{K:true});
assert.equal(cracked.switched,false,"Toto cannot kick open the door");
active(cracked,1,1,{K:true});active(cracked,16);
assert.equal(cracked.switched,false,"kicking from out of range cannot open a door");
until(cracked,()=>crackToto.x+crackToto.w<crackMilo.x-9&&crackToto.grounded,0,{L:true,J:true});
until(cracked,()=>cracked.kickReachable&&!crackMilo.kickCd,1,right);
const kicks:string[][]=[];
const chop=new Choreography();
for(let f=0;f<=T.kickFrames;f++){
  stepper(cracked,1,f===0?{K:true}:{L:true,J:true});
  chop.tick(cracked.s.chars);
  if(f===0)assert.equal(chop.sample(crackMilo,0,"play",false,false,cracked.motionContext(crackMilo)).clip,"milo_kick_door");
  if(f<T.kickFrames)assert.equal(crackMilo.face,1,"kick locks facing until recovery");
  kicks.push([...cracked.s.events]);
  if(f<T.kickHitFrame)assert.equal(cracked.switched,false);
  if(f===T.kickHitFrame){
    assert.equal(cracked.switched,true);
    assert.equal(kickElapsed(crackMilo.kickT),T.kickHitFrame,"full extension meets the real contact tick");
    assert.equal(chop.sample(crackMilo,0,"play",false,false,cracked.motionContext(crackMilo)).pose,"action");
    assert.ok(kickKeyframe(f).footX>kickKeyframe(f-1).footX&&kickKeyframe(f).footX>=kickKeyframe(f+1).footX);
    assert.ok(kickKeyframe(f-2).kneeY<kickKeyframe(f).kneeY,"the knee chambers before extension");
  }
}
assert.deepEqual(kicks[T.kickHitFrame],["kick_contact","break"]);
assert.equal(kicks.flat().filter(e=>e==="break").length,1);
until(cracked,()=>crackMilo.inExit,1,right,330);
until(cracked,()=>cracked.s.status==="won",0,right,330);
bothOut(cracked);

const gap=new TreasureRoom(7),[gapToto,gapMilo]=gap.s.chars;
assert.equal(gap.kickReachable,true);
active(gap,1,1,{K:true});
let impulse=0,airborne=false;
for(let n=0;n<100;n++){
  active(gap,1);
  if(gap.s.events.includes("kick-box")){
    impulse++;
    assert.ok(gap.s.boxes[0].vx>450);
  }
  if(gap.s.boxes[0].x>10*32&&!gap.s.boxes[0].grounded)airborne=true;
}
assert.equal(impulse,1);
assert.ok(airborne,"stone is airborne over the drop");
assert.ok(gap.goals[1],"a clean kick lands directly on the plate: "+JSON.stringify(gap.s.boxes[0]));
for(const [who,hero] of [[0,gapToto],[1,gapMilo]] as const){
  until(gap,()=>hero.x>=12*32&&hero.grounded,who,right,280);
  // Jump onto (or over) the stone, then over the low step.
  until(gap,()=>hero.x+hero.w>=gap.s.boxes[0].x,who,right,280);
  until(gap,()=>hero.grounded&&hero.y+hero.h===224,who,jump);
  until(gap,()=>hero.inExit,who,right,360);
}
bothOut(gap);

const heavyProbe=new TreasureRoom(8),[tester,heavyTester]=heavyProbe.s.chars;
active(heavyProbe,4);
tester.x=13*32+8;
active(heavyProbe,4);
assert.equal(heavyProbe.s.pressed[1],false,"Toto alone is too light for the heavy plate");
heavyTester.x=13*32;
active(heavyProbe,4);
assert.equal(heavyProbe.s.pressed[1],true,"Milo can depress the heavy plate");
assert.equal(heavyProbe.motionContext(heavyTester).plate,"heavy");
assert.equal(heavyProbe.switched,false,"temporary weight does not replace positioning both stones");
const weight=new TreasureRoom(8),[weightToto,weightMilo]=weight.s.chars;
active(weight,4);
until(weight,()=>weight.goals[0],0,right);
// Move Toto forward past the light plate, leaving space for Milo.
until(weight,()=>weightToto.x+weightToto.w>=weight.s.boxes[0].x,0,right);
until(weight,()=>weightToto.x>=9*32&&weightToto.grounded,0,jump);
active(weight,4);
until(weight,()=>weightMilo.x+weightMilo.w>=weight.s.boxes[0].x,1,right);
until(weight,()=>weightMilo.x>=9*32,1,jump);
active(weight,5);
until(weight,()=>weight.goals[1],1,right);
assert.ok(weight.s.pressed[1]||weight.goals[1]);
assert.equal(weight.linkActive("exit-gate"),true);
until(weight,()=>weight.s.boxes[1].x+64===14*32,1,right);
for(const [who,hero] of [[1,weightMilo],[0,weightToto]] as const){
  if(hero.x<10*32-hero.w)until(weight,()=>hero.x>=10*32-hero.w,who,right);
  until(weight,()=>hero.grounded&&hero.y+hero.h<=224||hero.x>=16*32,who,jump);
  if(hero.y+hero.h===224&&hero.x<16*32){
    active(weight,4);
    until(weight,()=>hero.grounded&&hero.y+hero.h===192,who,jump);
  }
  until(weight,()=>hero.inExit,who,right,360);
}
bothOut(weight);
assert.deepEqual(new TreasureRoom(8).goals,[false,false,false]);
for(const id of [5,6,7,8])assert.equal(parseRoom(String(id)),id);

console.log("Action rooms: light plate releases, kick frame and cancellation gates, real projectile path and heavy threshold verified.");

const panes=new TreasureRoom(9),[paneToto,paneMilo]=panes.s.chars;
active(panes,4);
assert.equal(panes.tileAt(10,3),3);
assert.equal(panes.solidIn(10*32,3*32,12,20),true);
const ray=panes.cone(0);
assert.equal(panes.lineBlocked(ray.ex,ray.ey,9*32-2,ray.ey),false,"glass transmits the beam");
const seen=new TreasureRoom(9), visible=seen.s.chars[0];
Object.assign(visible,{x:9*32,y:5*32-visible.h});
active(seen,1);
assert.equal(seen.s.status,"caught");
assert.equal(seen.motionContext(visible).caught,true);
assert.equal(new TreasureRoom(9).s.status,"play");
until(panes,()=>panes.switched,0,right,360);
until(panes,()=>paneToto.inExit,0,right,280);
until(panes,()=>panes.s.status==="won",1,right,390);
bothOut(panes);
assert.ok(paneMilo.inExit);

const patrol=new TreasureRoom(10),patrolStart=patrol.s.guards[0].x;
active(patrol,4);
until(patrol,()=>patrol.kickReachable,1,right,150);
assert.ok(patrol.s.guards[0].x>patrolStart,"the guardian really patrols");
active(patrol,1,1,{K:true});
for(let i=0;i<4;i++){active(patrol,1);assert.equal(patrol.guardianDown,false,"KO waits for contact");}
active(patrol,1);
assert.equal(patrol.guardianDown,true);
assert.ok(patrol.s.events.includes("kick_contact")&&patrol.s.events.includes("ko"));
until(patrol,()=>patrol.s.chars[1].inExit,1,right,300);
assert.equal(patrol.s.status,"play");
until(patrol,()=>patrol.s.status==="won",0,right,390);
bothOut(patrol);

const frontal=new TreasureRoom(10);
const fg=frontal.s.guards[0],fm=frontal.s.chars[1];
Object.assign(fm,{x:fg.x+T.guard.w/2+7,face:-1});
active(frontal,20,1,{K:true});
assert.equal(frontal.guardianDown,false);
assert.equal(frontal.s.status,"caught");

const stairs=new TreasureRoom(11),lift=stairs.s.lifts[0];
for(let i=0;i<120 && !stairs.s.chars.every(c=>stairs.liftUnder(c));i++){
  const pair=inputs();
  for(const c of stairs.s.chars)pair[c.who].R=c.x+c.w/2<lift.x+30;
  stairs.step(pair);
}
assert.ok(stairs.s.chars.every(c=>stairs.liftUnder(c)));
const low=lift.y;
until(stairs,()=>lift.y===lift.y2,1,{},300);
assert.ok(lift.y<low&&stairs.goals[0]);
assert.ok(stairs.s.chars.every(c=>c.grounded&&c.y+c.h===lift.y),"lift carries both bodies without separation");
for(let i=0;i<300&&stairs.s.status==="play";i++){
  const pair=inputs();pair[0].R=!stairs.s.chars[0].inExit;pair[1].R=!stairs.s.chars[1].inExit;
  stairs.step(pair);
}
bothOut(stairs);

const vault=new TreasureRoom(12),[vaultToto,vaultMilo]=vault.s.chars;
active(vault,4);
until(vault,()=>vault.kickReachable,1,right,120);
active(vault,1,1,{K:true});active(vault,18);
assert.equal(vault.guardianDown,true);
assert.equal(vault.linkActive("lift-route"),false,"KO alone must not open the lift route");
until(vault,()=>vault.s.boxes[0].x+32===7*32,0,right);
assert.equal(vault.linkActive("lift-route"),true);
until(vault,()=>vaultToto.x>=8*32,0,jump,110);
const VL=vault.s.lifts[0];
for(let i=0;i<620&&!vault.s.chars.every(c=>vault.liftUnder(c));i++){
  const pair=inputs();
  for(const c of vault.s.chars)pair[c.who].R=c.x+c.w/2<VL.x+34;
  vault.step(pair);
}
assert.ok(vault.s.chars.every(c=>vault.liftUnder(c)),"both heroes can board the vault lift");
until(vault,()=>VL.y===VL.y2,1,{},400);
assert.equal(vault.switched,false,"riding the lift does not open the vault");
// Toto takes the west gallery while Milo crosses right to the plate chamber.
for(let i=0;i<100;i++){
  const pair=inputs();
  pair[0].L=vaultToto.x>10.5*32;
  pair[1].R=!vault.kickReachable;
  if(vault.kickReachable&&vaultMilo.y+vaultMilo.h===4*32)break;
  vault.step(pair);
}
assert.ok(vault.kickReachable&&vaultMilo.y+vaultMilo.h===4*32,"Milo reaches the upper door");
active(vault,1,1,{K:true});active(vault,16);
assert.equal(vault.s.breaks[0].broken,true);
assert.equal(vault.switched,false,"the upper door does not open the exit on its own");
until(vault,()=>vaultToto.x<=8.6*32&&vaultToto.grounded&&vaultToto.y+vaultToto.h===2*32,0,{L:true,J:true},95);
assert.equal(vault.switched,false,"Toto cannot power the upper seal alone");
until(vault,()=>vault.vaultUpperReady,1,right,100);
until(vault,()=>vault.switched,0,{L:true},65);
assert.equal(VL.linked,true,"the lift is pinned as a bridge after the final handoff");
until(vault,()=>vaultToto.inExit,0,{L:true},350);
assert.equal(vault.starCount(),1);
assert.equal(vault.s.status,"play","Milo still has to return from the plate");
until(vault,()=>vault.s.status==="won",1,{L:true},440);
bothOut(vault);
assert.equal(vault.s.pressed[1],false,"the west seal remains latched after Milo leaves the gold plate");
assert.equal(new TreasureRoom(12).switched,false,"restart clears the vault seal");
for(const id of [9,10,11,12])assert.equal(parseRoom(String(id)),id);
console.log("Jungle Temple finale: glass blocks bodies not sight, catch/restart, rear-only KO, two riders and entire vault routing verified.");

const crystal=new TreasureRoom(13),[crystalToto,crystalMilo]=crystal.s.chars;
active(crystal,4);
until(crystal,()=>crystalToto.x>=9*32&&crystalToto.grounded,0,right,240);
assert.equal(crystal.s.boxes[0].y,224);
until(crystal,()=>crystalToto.x<=185&&crystalToto.grounded,0,{L:true,J:true},170);
active(crystal,4);
until(crystal,()=>crystal.s.boxes[0].x+32===14*32,0,right,440);
assert.deepEqual(crystal.goals,[true,true,false]);
assert.equal(crystal.s.boxes[0].y,224,"stone drops from raised shelf to the cave floor");
for(const [who,c] of [[0,crystalToto],[1,crystalMilo]] as const){
  until(crystal,()=>c.x+c.w>=crystal.s.boxes[0].x,who,right,440);
  until(crystal,()=>c.grounded&&c.y+c.h===224||c.x>=15*32,who,jump,140);
  until(crystal,()=>c.inExit,who,right,300);
}
bothOut(crystal);

const counter=new TreasureRoom(14),[counterToto,counterMilo]=counter.s.chars;
active(counter,4);
const weightStart=counter.s.boxes[0].x;
active(counter,46,0,right);
assert.equal(counter.s.boxes[0].x,weightStart);
until(counter,()=>counter.s.boxes[0].x+64===12*32,1,right,400);
assert.ok(counter.s.pressed[0]&&counter.linkActive("exit-gate"));
for(const [who,c] of [[1,counterMilo],[0,counterToto]] as const){
  if(c.x<8*32-c.w)until(counter,()=>c.x>=8*32-c.w,who,right,250);
  until(counter,()=>c.grounded&&c.y+c.h<=224,who,jump,135);
  if(c.y+c.h===224){
    active(counter,4);
    until(counter,()=>c.grounded&&c.y+c.h===192,who,jump,160);
  }
  until(counter,()=>c.inExit,who,right,330);
}
bothOut(counter);

const gateProbe=new TreasureRoom(15);
const probeToto=gateProbe.s.chars[0];
probeToto.x=6*32+5;active(gateProbe,2);
assert.equal(gateProbe.linkActive("cave-gate"),true);
assert.equal(gateProbe.linkActive("exit-gate"),false);
probeToto.x=13*32+5;active(gateProbe,2);
assert.equal(gateProbe.linkActive("cave-gate"),false);
assert.equal(gateProbe.linkActive("exit-gate"),true);
assert.deepEqual(gateProbe.goals,[false,false,false],"standing on plates doesn't park either stone");
const gates=new TreasureRoom(15),[gateToto,gateMilo]=gates.s.chars;
active(gates,4);
until(gates,()=>gates.s.boxes[0].x+32===7*32,0,right,390);
assert.equal(gates.linkActive("cave-gate"),true);
assert.equal(gates.linkActive("exit-gate"),false);
until(gates,()=>gateToto.x>=8*32,0,jump,150);
until(gates,()=>gates.s.boxes[1].x+32===14*32,0,right,390);
assert.equal(gates.linkActive("exit-gate"),true);
until(gates,()=>gateToto.x>=15*32,0,jump,160);
until(gates,()=>gateToto.inExit,0,right,300);
for(const stone of gates.s.boxes){
  until(gates,()=>gateMilo.x+gateMilo.w>=stone.x,1,right,320);
  until(gates,()=>gateMilo.grounded&&gateMilo.y+gateMilo.h===224,1,jump,110);
  until(gates,()=>gateMilo.x>=stone.x+64&&gateMilo.grounded,1,right,140);
  active(gates,4);
}
until(gates,()=>gates.s.status==="won",1,right,390);
bothOut(gates);

const watch=new TreasureRoom(16);
active(watch,4);
const guardStart=watch.s.guards[0].x;
for(const [who,c] of [[0,watch.s.chars[0]],[1,watch.s.chars[1]]] as const){
  for(const [tile,floor] of [[4,7],[6,6],[8,5],[11,4]] as const){
    const allow=tile*32-c.w-2;
    if(c.x<allow)until(watch,()=>c.x>=allow,who,right,160);
    if(c.y+c.h>floor*32){
      until(watch,()=>c.grounded&&c.y+c.h<=floor*32,who,jump,160);
      active(watch,3);
    }
  }
  until(watch,()=>c.inExit,who,right,430);
}
assert.notEqual(watch.s.guards[0].x,guardStart,"patrol moves in the cave corridor");
assert.equal(watch.tileAt(10,7),3);
bothOut(watch);

const testGlass=new TreasureRoom(16);
const looking=testGlass.s.guards[0];
looking.face=-1;
const lightBeam=testGlass.cone(0);
assert.equal(testGlass.lineBlocked(lightBeam.ex,lightBeam.ey,9*32+16,lightBeam.ey),false,"moving guardian’s light sees through crystal glass");
assert.equal(testGlass.lineBlocked(lightBeam.ex,lightBeam.ey,7*32+16,lightBeam.ey),true,"opaque stone actually hides the heroes");
for(const id of [13,14,15,16])assert.equal(parseRoom(String(id)),id);
console.log("Crystal Caves: four complete clears, true block drop, heavy weight, independent gates, and moving sightlines.");

const { parseLaunchRoom,launchRoomIds }=await import("../src/treasure/room");
assert.deepEqual(launchRoomIds,[1,2,3,4,5,6,7,8,9,10,11,12]);
assert.equal(parseLaunchRoom("12"),12);
for(const value of ["13","14","15","16","24","60",null])assert.equal(parseLaunchRoom(value),1);
console.log("Launch menu allows only Jungle Temple; prototype URLs cannot launch future worlds.");

for(const name of ["temple-gate-backdrop","temple-gate-block"]){
  assert.ok(existsSync(new URL(`../src/treasure/art/${name}.webp`,import.meta.url)),`Missing raster art: ${name}`);
}

const { stackPair }=await import("../src/treasure/stack");
for(const id of ["milo","toto"])for(const pose of ["brace","carry","balance","catch"]){
  assert.ok(existsSync(new URL(`../src/treasure/art/${id}-stack-${pose}.webp`,import.meta.url)));
}
for(const top of [0,1] as const){
  const stack=new TreasureRoom(4),base=stack.s.chars[top===0?1:0],upper=stack.s.chars[top];
  base.x=210-base.w/2;upper.x=210-upper.w/2;
  const cm=new Choreography();
  active(stack,4);
  active(stack,1,top,{J:true});
  until(stack,()=>stackPair(stack.s.chars)?.top===top,top,{J:true},135);
  cm.tick(stack.s.chars);
  const clip=top===0?"partner_support":"partner_support_reverse";
  assert.equal(stack.motionContext(base).loaded,true);
  assert.equal(stack.motionContext(upper).onPartner,true);
  assert.equal(cm.sample(base,0,"play",false,false,stack.motionContext(base)).clip,clip);
  assert.equal(cm.sample(base,0,"play",false,false,stack.motionContext(base)).pose,top===0?"stack-reach":"idle");
  if(top===1)assert.equal(cm.sample(upper,0,"play",false,false,stack.motionContext(upper)).pose,"stack-catch");
  const x=upper.x;
  active(stack,10,base.who,{R:true});
  assert.equal(upper.x,x,"neither explorer sticks to a moving partner");
  assert.equal(stackPair(stack.s.chars)?.top,top);
  active(stack,4);
  cm.tick(stack.s.chars);
  active(stack,1,top,{J:true});
  cm.tick(stack.s.chars);
  assert.equal(stackPair(stack.s.chars),undefined);
  if(top===0)assert.equal(cm.sample(base,0,"play",false,true,stack.motionContext(base)).pose,"stack-brace","Milo still rebounds on dismount");
}
console.log("Both partner stacks: landing, directional support, distinct loading and dismount verified.");

for(const pose of ["steady","reach"])assert.ok(existsSync(new URL(`../src/treasure/art/milo-stack-${pose}.webp`,import.meta.url)));
for(const direction of ["L","R"] as const){
  const pairRoom=new TreasureRoom(4),[t,m]=pairRoom.s.chars;
  m.x=185;t.x=195;t.y=m.y-t.h;
  active(pairRoom,5);
  assert.equal(stackPair(pairRoom.s.chars)?.top,0);
  const x=t.x;
  active(pairRoom,40,1,{[direction]:true});
  assert.equal(t.x,x,"unsteered Toto is not pulled horizontally");
  assert.equal(stackPair(pairRoom.s.chars),undefined);
  assert.ok(t.y>m.y-t.h,"Toto falls once Milo walks out from under him");
}
const still=new TreasureRoom(4),[stableToto,stableMilo]=still.s.chars;
stableMilo.x=185;stableToto.x=195;stableToto.y=stableMilo.y-stableToto.h;
active(still,120);
assert.equal(stackPair(still.s.chars)?.top,0,"still Milo gives stable support indefinitely");
for(const direction of ["L","R"] as const){
  const matched=new TreasureRoom(4),[mt,mm]=matched.s.chars;
  mm.x=185;mt.x=195;mt.y=mm.y-mt.h;
  active(matched,4);
  for(let f=0;f<33;f++){
    const keys=inputs();
    keys[1][direction]=true;
    keys[0][direction]=Math.abs(mm.x+mm.w/2-mt.x-mt.w/2)>2;
    matched.step(keys);
  }
  assert.equal(stackPair(matched.s.chars)?.top,0,"steering both explorers keeps the stack together");
}
console.log("ZOOM-BE-style head support: Toto stays put, slips when Milo moves away, and can steer to stay balanced.");

for(const direction of ["L","R"] as const){
  const room=new TreasureRoom(4),[toto,milo]=room.s.chars, motion=new Choreography();
  toto.x=216-toto.w/2;milo.x=216-milo.w/2;milo.y=toto.y-milo.h-16;
  const x=milo.x, floor=toto.y+toto.h;
  const advance=(count:number, move=false)=>{
    for(let i=0;i<count;i++){
      const pair=inputs();pair[0][direction]=move;
      room.step(pair);motion.tick(room.s.chars);
    }
  };
  const sample=()=>motion.sample(milo,0,"play",false,false,room.motionContext(milo));
  advance(60);
  assert.equal(stackPair(room.s.chars)?.top,1,"Milo stands securely on a stationary Toto");
  assert.equal(sample().pose,"stack-balance");
  let tipped=false, dropped=false;
  for(let f=0;f<32;f++){
    advance(1,true);
    assert.equal(milo.x,x,"Toto's horizontal movement never drags Milo");
    if(stackPair(room.s.chars)?.top===1&&sample().pose==="stack-catch"){
      assert.ok(direction==="R"?sample().lean*milo.face>0:sample().lean*milo.face<0);
      tipped=true;
    }
    if(!milo.grounded&&sample().pose==="stack-catch"&&!stackPair(room.s.chars))dropped=true;
  }
  assert.ok(tipped&&dropped,"Milo wobbles before the passive fall in either direction");
  advance(30);
  assert.equal(milo.y+milo.h,floor,"Milo drops to the floor rather than hopping");
  assert.equal(sample().pose,"idle");
}
console.log("Milo on Toto: stable hold, directional wobble, straight drop, and grounded recovery.");

for(const who of [0,1] as const)for(const dir of [-1,1] as const){
  const lane=new TreasureRoom(4), mover=lane.s.chars[who], target=lane.s.chars[who===0?1:0];
  mover.x=180;target.x=dir===1?180+mover.w+10:180-target.w-10;
  active(lane,4);
  const forward=dir===1?{R:true}:{L:true}, back=dir===1?{L:true}:{R:true};
  until(lane,()=>lane.s.partnerContact?.mover===who,who,forward,75);
  const startTarget=target.x, startMover=mover.x;
  active(lane,40,who,forward);
  assert.equal((target.x-startTarget)*dir,30,"automatic contact is capped at 45 pixels/second");
  assert.equal((mover.x-startMover)*dir,30,"both move together without overlap");
  assert.equal(dir===1?mover.x+mover.w:target.x+target.w,dir===1?target.x:mover.x);
  const stop=target.x;
  active(lane,22,who,back);
  assert.equal(target.x,stop,"backing away never drags the other explorer");
  assert.equal(lane.s.partnerContact,undefined);
}
const crowded=new TreasureRoom(4),[leftHero,rightHero]=crowded.s.chars;
leftHero.x=200;rightHero.x=220;active(crowded,4);
for(let tick=0;tick<35;tick++){
  const keys=inputs();keys[0].R=true;keys[1].L=true;
  crowded.step(keys);
}
assert.equal(leftHero.x,200);
assert.equal(rightHero.x,220,"opposing inputs do not cross");
until(crowded,()=>leftHero.x>=rightHero.x+rightHero.w&&leftHero.grounded,0,{R:true,J:true},80);
assert.equal(rightHero.x,220,"an airborne pass does not shove the hero below");

const wallPair=new TreasureRoom(4),[blocker,pusher]=wallPair.s.chars;
blocker.x=0;pusher.x=blocker.w;
active(wallPair,35,1,{L:true});
assert.equal(blocker.x,0);
assert.equal(pusher.x,blocker.w,"pushing against a wall cannot overlap bodies");
console.log("Partner collision: both directions, both heroes, slow speed, wall, opposing input, release, and jump-over verified.");

const pushMotion=new Choreography(), pusherSprite={...new TreasureRoom(4).s.chars[0],grounded:true};
const stepPoses=new Set<number>();
const closeContact={mover:0,dir:1,moved:true} as const;
for(let f=0;f<40;f++){
  pusherSprite.x+=.75;
  pushMotion.tick([pusherSprite]);
  const sample=pushMotion.sample(pusherSprite,f/60,"play",false,false,{partnerContact:closeContact});
  assert.equal(sample.pose,"stack-catch","Toto stays upright rather than reusing the crawl");
  assert.equal(sample.sy,1,"no crawl compression");
  stepPoses.add(sample.totoPushStep!);
}
assert.equal(stepPoses.size,12);
for(let f=0;f<30;f++)pushMotion.tick([pusherSprite]);
assert.equal(pushMotion.sample(pusherSprite,0,"play",false,false,{partnerContact:{...closeContact,moved:false}}).totoPushStep,0);
assert.equal(pushMotion.sample(pusherSprite,0,"play",true,false).pose,"action","narrow passage still uses Toto's crawl");
assert.equal(pushMotion.sample({...pusherSprite,who:1},0,"play",false,false,{partnerContact:{...closeContact,mover:1}}).totoPushStep,undefined);
console.log("Toto partner push: upright brace, distance-driven footfalls, planted stop, and separate crawl verified.");

for(const asset of ["sunstone-vault-chamber","temple-hud-panel"]){
  assert.ok(existsSync(new URL(`../src/treasure/art/${asset}.webp`,import.meta.url)));
}
for(const who of [0,1] as const){
  const choreography=new Choreography(),hero={...new TreasureRoom(4).s.chars[who],grounded:true,inExit:true};
  for(let f=0;f<24;f++)choreography.tick([hero]);
  const wave=choreography.sample(hero,.27,"play",false,false,{exitWait:-1});
  assert.equal(wave.clip,"exit_wait");
  assert.equal(wave.facing,-1);
  assert.equal(wave.pose,who===0?"stack-catch":"stack-steady");
  const duoExit={dx:20,face:1} as const;
  const intro=choreography.sample(hero,.05,"outro",false,false,{duoExit});
  const stride=choreography.sample(hero,.35,"outro",false,false,{duoExit});
  const done=choreography.sample(hero,1.28,"outro",false,false,{duoExit});
  assert.equal(intro.x,0);assert.equal(stride.clip,"exit_duo");assert.ok(stride.x>0&&stride.x<20);
  assert.equal(done.opacity,undefined);assert.equal(done.pose,"cheer");
  const reduced=choreography.sample(hero,.76,"outro",false,true,{duoExit});
  assert.equal(reduced.x,0);assert.equal(reduced.pose,"cheer");
}
console.log("Shared treasure: wait/beckon, approach, no fade-through, and reduced-motion handling verified.");

const { celebrationFrame,celebrationSeconds }=await import("../src/treasure/celebration");
const { SPECIAL_CLIPS,CLIPS }=await import("../src/treasure/motion-clips");
assert.equal(SPECIAL_CLIPS.length,8,"seven special moves, with two directional shove replays");
assert.equal(new Set(SPECIAL_CLIPS).size,SPECIAL_CLIPS.length);
for(const clip of SPECIAL_CLIPS)assert.ok(CLIPS[clip].seconds>0);
assert.equal(celebrationFrame(0).pose,"land");
assert.equal(celebrationFrame(.56).flash,0,"no contact flash during the reach");
assert.equal(celebrationFrame(.57).beat,"Fists meet");
assert.equal(celebrationFrame(.57).reach,1);
assert.equal(celebrationFrame(.57).flash,1);
assert.equal(celebrationFrame(.92).reach,0,"both fists retract before the cheer");
assert.ok(celebrationFrame(1.14).hop>.95);
assert.ok(Math.abs(celebrationFrame(celebrationSeconds).hop)<.0001);
assert.deepEqual(celebrationFrame(0,true),celebrationFrame(.57,true),"reduced motion holds a static cheer");
console.log("Special moves: all direct replays, paired celebration timing, and reduced motion verified.");

// The two heroes can visit the chest early; without the co-op solution it stays sealed.
const early=new TreasureRoom(1);
const [earlyT,earlyM]=early.s.chars;
Object.assign(earlyT,{x:16,y:256-earlyT.h});Object.assign(earlyM,{x:46,y:256-earlyM.h});
active(early,6);
assert.ok(early.s.chars.every(c=>c.inExit));
assert.equal(early.s.status,"play");
assert.equal(early.switched,false);
for(const id of launchRoomIds)assert.ok(new TreasureRoom(id).s.doors.every(d=>d.id!=="exit-gate"));
for(const key of ["chest-closed","chest-open","temple-interior","ledge","block-light","block-heavy","stopper","shutter","plate","seal","guardian","sleeping","lift","glass","relic","beam","socket","boost","spark","pair-ready","pair-bump","pair-cheer","kick-wind","kick-hit","kick-recover","boost-low","boost-mid","boost-high"]){
  assert.ok(existsSync(new URL(`../src/treasure/art/painted-${key}.webp`,import.meta.url)),`Missing generated art: ${key}`);
}

const {mergeCampaignProgress}=await import("../src/treasure/progress");
assert.deepEqual(mergeCampaignProgress(null,{cleared:[0,2,2,13,"4"],relics:[3,3]},
  {cleared:[1],relics:[12,12,15]}),{cleared:[1,2,3,12],relics:[3,12]});
for(const key of ["settings","play","map","restart","pause","back","relic","check"])
  assert.ok(existsSync(new URL(`../src/treasure/art/ui-${key}.webp`,import.meta.url)));
for(const key of ["temple-gallery","temple-lower"])
  assert.ok(existsSync(new URL(`../src/treasure/art/painted-${key}.webp`,import.meta.url)));

for(const who of [0,1] as const){
  const expected=who===0?"toto_wall_brace":"milo_wall_brace";
  for(const dir of [-1,1] as const){
    const wall=new TreasureRoom(6),hero=wall.s.chars[who];
    const stop=wall.s.breaks[0];
    hero.x=dir===1?stop.x-hero.w:stop.x+stop.w;
    const x=hero.x;
    const animated=new Choreography();
    const draw=(reduced=false)=>animated.sample(hero,0,"play",false,reduced,wall.motionContext(hero));
    const forward=dir===1?{R:true}:{L:true};
    active(wall,3);assert.equal(wall.motionContext(hero).wallBrace,undefined);
    active(wall,1,who,forward);
    assert.equal(draw().clip,expected);assert.equal(draw().pose,"action");assert.equal(draw().facing,dir);
    active(wall,14,who,forward);
    assert.equal(draw().pose,"action-step");assert.equal(draw(true).clip,expected);
    assert.equal(hero.x,x,"the animation does not shift the collision body");
    active(wall,1,who,{L:true,R:true});
    assert.equal(wall.motionContext(hero).wallBrace,undefined,"opposing input releases it");
    active(wall,4,who,forward);assert.equal(draw().clip,expected);
    active(wall,1,who,{});assert.notEqual(draw().clip,expected,"no pose sticks after releasing");
    active(wall,4,who,forward);
    active(wall,1,who,{...forward,J:true});
    assert.notEqual(draw().clip,expected,"jumping against the side does not show grounded effort");
    stop.broken=true;
    active(wall,24,who,forward);assert.notEqual(draw().clip,expected,"a removed stopper cannot be braced against");
  }
  const shove=new TreasureRoom(1), pushing=shove.s.chars[who], crate=shove.s.boxes[0];
  pushing.x=crate.x-pushing.w;shove.s.chars[who===0?1:0].x=48;
  active(shove,8,who,{R:true});
  assert.equal(shove.motionContext(pushing).wallBrace,undefined,"ordinary box push is not a wall brace");
}
const opening=new TreasureRoom(1).s.chars[1];
for(let f=84;f<=155;f++)assert.equal(new Choreography().sample(opening,f/60,"intro",false,false).pose,"idle");
for(const hero of ["milo","toto"])for(const variant of ["plant","push"])
  assert.ok(existsSync(new URL(`../src/treasure/art/painted-${hero}-wall-${variant}.webp`,import.meta.url)));
console.log("Each hero braces left and right, releases cleanly, and does not change puzzle physics.");
