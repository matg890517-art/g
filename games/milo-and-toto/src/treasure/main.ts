import "./game.css";
import { platform } from "../shell/platform";
import { readSwitches } from "../shell/switches";
import { DT, type CharInput } from "../sim/types";
import { Player } from "../sim/tape";
import { inputs, Room } from "./room";
import { chapters, chapterOf, level, order, plannedRooms, ROOMS_PER_CHAPTER } from "../levels/campaign";
import { emptyProgress, isOpen, mergeProgress, progressKey, totalGems, type Progress } from "./progress";
import type { View, Scene } from "./view";
import { mountTreasureStage } from "./phaser-stage";
import { sceneSeconds } from "./choreography";
import { celebrationSeconds } from "./celebration";

const get = <T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
let view:View;
const play=get<HTMLButtonElement>("play");
const title=get("title-screen"), game=get("game"), roomFrame=get("room-frame");
const titlePlay=get<HTMLButtonElement>("title-play"), titleLevels=get<HTMLButtonElement>("title-levels");
const pause=get<HTMLButtonElement>("pause");
const pauseSettings=get<HTMLButtonElement>("pause-settings");
const overlay=get("overlay"), next=get<HTMLButtonElement>("next");
const celebration=get<HTMLCanvasElement>("win-celebration");
const campaign=get<HTMLDialogElement>("campaign");
const settings=get<HTMLDialogElement>("settings-dialog");
const motionSetting=get<HTMLInputElement>("reduce-motion");
const story=get("story"), skip=get<HTMLButtonElement>("skip-story");

// ---------------- saves ----------------
let progress:Progress=emptyProgress();
let progressRevision=0;
let progressQueue=Promise.resolve();
function applyProgress(stored:unknown){progress=mergeProgress(progress,stored);updateLevelCards();}
function saveProgress(){
  progressQueue=progressQueue.catch(()=>{}).then(async()=>{
    const current=progress;
    const result=await platform.save(progressKey,current,progressRevision,0,stored=>{
      const merged=mergeProgress(stored,current);progress=merged;updateLevelCards();return merged;
    });
    if(result)progressRevision=result.revision;
  });
}

// ---------------- settings ----------------
const motionKey="milo-and-toto:reduce-motion";
function storedReduced(){try{return localStorage.getItem(motionKey)==="true";}catch{return false;}}
const systemReduced=matchMedia("(prefers-reduced-motion: reduce)");
let reduced=systemReduced.matches||storedReduced();
let switches=readSwitches(false);

// ---------------- state ----------------
const held=new Set<string>();
const kickQueued=new Set<0|1>();
let selected=order[0], room=new Room(level(selected));
let state:"loading"|"menu"|"intro"|"playing"|"paused"|"outro"|"won"|"failed"|"caught"="loading";
let byHost=false, stepBudget=0, drawTime=0, beat=0, flow=Promise.resolve();
let autoplay:Player|null=null;
/** Tries per room this session: each failed or restarted try shows a bigger hint in the pause card. */
const tries=new Map<string,number>();

const roomLabel=(id:string)=>id;
const nextRoom=():string|null=>order[order.indexOf(selected)+1]??null;
const chamberOf=(id:string)=>chapters[chapterOf(id)].chamber;
function hintFor(id:string){
  const lv=level(id), list=[lv.hint,...(lv.hints??[])];
  return list.slice(0,1+Math.min(list.length-1,Math.floor((tries.get(id)??0)/2)));
}

// ---------------- level select ----------------
let planChapter=0;
function gemMarks(n:number){return "◆".repeat(n)+"◇".repeat(3-n);}
function showChapter(index:number){
  planChapter=index;
  const ch=chapters[index];
  get("chapter-number").textContent="Chapter "+(index+1);
  get("world-title").textContent=ch.name;
  get("level-caption").textContent=ch.rooms.length?"Five rooms · three gems in each.":"New rooms are on the way.";
  const tabs=get("chapter-tabs");tabs.replaceChildren();
  chapters.forEach((c,i)=>{
    const b=document.createElement("button");b.type="button";b.textContent=String(i+1);
    b.setAttribute("aria-label",c.name);b.setAttribute("aria-pressed",String(i===index));
    b.addEventListener("click",()=>{showChapter(i);get("chapter-tabs").querySelectorAll("button")[i]?.focus();});
    tabs.append(b);
  });
  const grid=get("chapter-plan");grid.replaceChildren();
  for(let k=0;k<ROOMS_PER_CHAPTER;k++){
    const id=ch.rooms[k], ready=!!id&&order.includes(id);
    const b=document.createElement("button");b.type="button";b.className="level-tile";
    const n=document.createElement("span"),label=document.createElement("span"),mark=document.createElement("span");
    n.className="level-number";n.textContent=(index+1)+"-"+(k+1);
    label.className="level-name";mark.className="plan-state";
    if(!ready){label.textContent="Coming next";mark.textContent="—";b.disabled=true;}
    else{
      const open=isOpen(progress,id,switches.unlock);
      label.textContent=level(id).name;
      mark.textContent=!open?"Locked":progress.cleared.includes(id)?gemMarks(progress.gems[id]??0):"Play";
      mark.setAttribute("aria-label",!open?"Locked":progress.cleared.includes(id)?(progress.gems[id]??0)+" of 3 gems":"Not played yet");
      b.disabled=!open||state==="loading";
      if(selected===id)b.setAttribute("aria-current","step");
      b.addEventListener("click",()=>{if(byHost)return;campaign.close();start(id);});
    }
    b.append(n,label,mark);grid.append(b);
  }
}
function updateLevelCards(){
  get<HTMLOutputElement>("level-relics").value=`${totalGems(progress)} / ${order.length*3}`;
  get("level-progress").textContent=`${order.filter(id=>progress.cleared.includes(id)).length} of ${order.length} rooms cleared · ${plannedRooms} planned`;
  if(campaign.open)showChapter(planChapter);
}

// ---------------- room ----------------
function selectRoom(id:string){
  selected=id;room=new Room(level(id));
  view.reset(room);beat=0;stepBudget=0;drawTime=0;
  autoplay=switches.autoplay?new Player(room.lv.solve):null;
  get("chapter").textContent=roomLabel(id)+" · "+room.lv.name;
  const note=get("title-note");
  note.textContent=id===order[0]?"2 players · Shared keyboard":"Next: "+roomLabel(id)+" · "+room.lv.name;
  note.hidden=false;
  roomFrame.setAttribute("aria-label",room.lv.name);
  roomFrame.dataset.chamber=chamberOf(id);
  get("stage").setAttribute("aria-label",room.lv.name+": "+room.lv.hint);
  updateGems();
}
function updateGems(){
  const out=get<HTMLOutputElement>("hud-relic"), count=room.starCount();
  const value=count+" / "+room.lv.stars.length;
  if(out.value!==value){out.value=value;out.parentElement!.classList.toggle("found",count>0);}
}
function clearInput(){held.clear();kickQueued.clear();}
function showScreen(which:typeof state){
  state=which;
  celebration.hidden=which!=="won";
  if(which==="won")beat=0;
  const front=which==="menu"||which==="loading";
  title.hidden=!front;game.hidden=front;
  for(const b of [titlePlay,titleLevels])b.disabled=which==="loading";
  const cinematic=which==="intro"||which==="outro";
  overlay.hidden=front||which==="playing"||cinematic||which==="caught";overlay.dataset.screen=which;
  story.hidden=!cinematic;pause.disabled=which!=="playing";
  if(which==="caught")beat=0;
  if(cinematic){
    beat=0;
    get("story-kicker").textContent=which==="intro"?"ROOM "+roomLabel(selected):room.lv.name.toUpperCase();
    get("story-title").textContent=which==="intro"?room.lv.intro??room.lv.name:"Treasure found!";
  }
  get<HTMLButtonElement>("reset").disabled=which==="loading"||which==="menu";
  if(which==="playing"&&campaign.open)campaign.close();
  play.disabled=which==="loading";
  next.hidden=which!=="won"||nextRoom()===null;
  pauseSettings.hidden=which!=="paused";
  const text=get("popup-text");
  if(which==="paused"){
    get("kicker").textContent="ROOM "+roomLabel(selected)+" · "+room.lv.name.toUpperCase();
    get("popup-title").textContent="Paused";
    if(byHost)text.textContent="Resume play from DareHop.";
    else{
      // Hints grow with each try: the first is a nudge, the last one nearly the answer.
      text.replaceChildren(...hintFor(selected).map((h,i)=>{const p=document.createElement("span");p.className="hint";p.textContent=(i?"Hint "+(i+1)+": ":"")+h;return p;}));
    }
    play.textContent="Resume";play.disabled=byHost;
  }else if(which==="failed"){
    const spotted=room.s.status==="caught";
    const bitten=room.s.caught?.snake!==undefined;
    get("kicker").textContent=spotted?(bitten?"SNAKE BITE":room.s.caught?.alarm?"THE ALARM RANG":"SPOTTED"):"TOO FAR DOWN";
    get("popup-title").textContent="Try again";
    text.textContent=bitten?"A snake chases anyone on its floor. Toto can hop over one; Milo can't."
      :spotted?"Stay out of the lantern light, or come at the watchman from behind.":"Both explorers have to reach the treasure.";
    play.textContent="Try again";
  }else if(which==="won"){
    const n=room.starCount();
    get("kicker").textContent=n===3?"◆ ◆ ◆  ALL GEMS":"ROOM CLEARED · "+gemMarks(n);
    get("popup-title").textContent="Treasure found together!";
    text.textContent=nextRoom()?"Next up: "+level(nextRoom()!).name+".":"That is every room so far. More chapters are on the way.";
    play.textContent="Play again";
  }
}
function enterPlay(){stepBudget=0;showScreen(byHost?"paused":"playing");if(!byHost)platform.gameplayStart();}
function skipScene(){
  if(state==="intro")enterPlay();
  else if(state==="outro")showScreen("won");
  skip.blur();
}
function start(id:string=selected){
  const fromMenu=state==="menu"||state==="won";
  const restarting=state==="playing"||state==="paused"||state==="intro";
  if(id===selected&&restarting)tries.set(id,(tries.get(id)??0)+1);
  clearInput();selectRoom(id);
  if(fromMenu&&!reduced&&!byHost&&!switches.autoplay)showScreen("intro");else enterPlay();
  flow=flow.then(async()=>{if(restarting)await platform.roundEnd(null);await platform.roundStart();});
}
function setPause(value:boolean){
  if(value&&state==="playing"){clearInput();platform.gameplayStop();showScreen("paused");}
  else if(!value&&state==="paused"&&!byHost&&!settings.open){clearInput();stepBudget=0;showScreen("playing");platform.gameplayStart();}
  else if(state==="paused")showScreen("paused");
}
function scan():[CharInput,CharInput]{
  if(autoplay)return autoplay.at(room.s.frame).map(i=>({...i})) as [CharInput,CharInput];
  const pair=inputs();
  Object.assign(pair[1],{L:held.has("KeyA"),R:held.has("KeyD"),J:held.has("KeyW")});
  Object.assign(pair[0],{L:held.has("ArrowLeft"),R:held.has("ArrowRight"),J:held.has("ArrowUp")});
  for(const who of kickQueued)pair[who].K=true;
  kickQueued.clear();
  return pair;
}
function finish(){
  if(room.s.status==="won"){
    clearInput();
    if(!progress.cleared.includes(selected))progress.cleared.push(selected);
    progress.gems[selected]=Math.max(progress.gems[selected]??0,room.starCount());
    updateLevelCards();saveProgress();platform.gameplayStop();showScreen(reduced?"won":"outro");
    const score=100+25*room.starCount();flow=flow.then(()=>platform.roundEnd(score)).then(()=>{});
  }else{
    clearInput();platform.gameplayStop();tries.set(selected,(tries.get(selected)??0)+1);
    flow=flow.then(()=>platform.roundEnd(null)).then(()=>{});
    showScreen(reduced?"failed":"caught");
  }
}
function tick(delta:number){
  if(state==="loading")return;
  if((state==="intro"||state==="outro"||state==="caught")&&!byHost&&!campaign.open){
    beat+=delta;
    if(state==="intro"&&beat>=sceneSeconds.intro)enterPlay();
    else if(state==="outro"&&beat>=sceneSeconds.outro)showScreen("won");
    else if(state==="caught"&&beat>=.52)showScreen("failed");
  }
  if(state==="playing"){
    stepBudget+=delta*switches.speed;
    while(stepBudget>=DT&&state==="playing"){
      stepBudget-=DT;room.step(scan());view.tick(room);updateGems();
      if(room.s.status!=="play")finish();
    }
  }
  if(state!=="paused"&&!reduced)drawTime+=delta;
  const scene:Scene=state==="intro"?"intro":state==="outro"?"outro":state==="won"?"win":"play";
  view.draw(room,drawTime,scene,beat,reduced,chamberOf(selected),switches.flat);
  if(state==="won"&&!campaign.open){
    if(!byHost)beat=Math.min(celebrationSeconds,beat+delta);
    view.drawWinCelebration(celebration,beat,reduced);
  }
}

// ---------------- keys ----------------
const moveKeys=new Set(["KeyA","KeyD","KeyW","ArrowLeft","ArrowRight","ArrowUp"]);
window.addEventListener("keydown",e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if((state==="intro"||state==="outro")&&["Escape","Space","Enter"].includes(e.code)&&!e.repeat){e.preventDefault();skipScene();return;}
  if(campaign.open||settings.open)return;
  if(e.code==="Escape"){if(state==="playing"||state==="paused"){e.preventDefault();if(!e.repeat)setPause(state==="playing");}return;}
  if(e.code==="KeyR"&&!e.repeat&&(state==="playing"||state==="failed")){e.preventDefault();start();return;}
  if(state!=="playing")return;
  if(e.code==="KeyS"||e.code==="ArrowDown"){e.preventDefault();if(!e.repeat&&e.code==="KeyS")kickQueued.add(1);return;}
  if(moveKeys.has(e.code)){e.preventDefault();held.add(e.code);}
});
window.addEventListener("keyup",e=>held.delete(e.code));
window.addEventListener("blur",clearInput);
document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInput();});

// ---------------- buttons ----------------
play.addEventListener("click",()=>{if(state==="paused")setPause(false);else start();play.blur();});
function openMap(){
  if(state==="playing")setPause(true);
  updateLevelCards();
  showChapter(campaign.open?planChapter:chapterOf(selected));
  if(!campaign.open)campaign.showModal();
}
titlePlay.addEventListener("click",()=>{titlePlay.blur();start();});
titleLevels.addEventListener("click",openMap);
get("game-levels").addEventListener("click",openMap);
function openSettings(){motionSetting.checked=reduced;motionSetting.disabled=systemReduced.matches;settings.showModal();}
get("title-settings").addEventListener("click",openSettings);
pauseSettings.addEventListener("click",openSettings);
motionSetting.addEventListener("change",()=>{
  reduced=systemReduced.matches||motionSetting.checked;
  try{localStorage.setItem(motionKey,String(motionSetting.checked));}catch{/* Works for this session. */}
});
systemReduced.addEventListener("change",()=>{reduced=systemReduced.matches||storedReduced();});
get("return-title").addEventListener("click",()=>{
  clearInput();platform.gameplayStop();
  if(state==="paused"||state==="failed")flow=flow.then(()=>platform.roundEnd(null)).then(()=>{});
  showScreen("menu");titlePlay.focus();
});
next.addEventListener("click",()=>{const id=nextRoom();if(state==="won"&&id!==null)start(id);next.blur();});
skip.addEventListener("click",skipScene);
pause.addEventListener("click",()=>setPause(true));
get("reset").addEventListener("click",()=>start());

// ---------------- test helper (local and the playable test link; not for portal players) ----------------
function installTestHelper(){
  const firstOpen=()=>order.find(id=>!progress.cleared.includes(id))??order[order.length-1];
  (window as unknown as {__milo:unknown}).__milo={
    rooms:order.slice(),
    unlockAll(){switches={...switches,unlock:true};updateLevelCards();return "every room open (save unchanged)";},
    goto(n:number|string){const id=typeof n==="number"?order[n-1]:n;if(!id||!order.includes(id))return "no room "+n;start(id);return "room "+id;},
    win(){if(state!=="playing"&&state!=="paused")return "not playing";room.s.stars=room.s.stars.map(()=>true);room.s.status="won";updateGems();finish();return "won";},
    lose(){if(state!=="playing"&&state!=="paused")return "not playing";room.s.status="fell";finish();return "lost";},
    setCoins(){return "Milo & Toto has no coins";},
    resetSave(){progress=emptyProgress();saveProgress();updateLevelCards();selectRoom(firstOpen());return "save cleared";},
  };
}

async function boot(){
  platform.loading(.1);
  await platform.init();
  switches=readSwitches(platform.isPortal);
  void platform.load(progressKey).then(({value,revision})=>{
    progressRevision=Math.max(progressRevision,revision);applyProgress(value);
    if(state==="menu"&&switches.level===null){
      const resume=order.find(id=>!progress.cleared.includes(id));
      if(resume&&resume!==selected)selectRoom(resume);
    }
  }).catch(()=>{});
  view=await mountTreasureStage(get<HTMLCanvasElement>("stage"),{frame:tick});
  platform.onPause(()=>{byHost=true;setPause(true);});
  platform.onResume(()=>{byHost=false;setPause(false);});
  if(!platform.isPortal)installTestHelper();
  selectRoom(order[0]);
  platform.loading(1);showScreen("menu");
  if(switches.level!==null){
    const id=order[Math.max(0,Math.min(order.length-1,switches.level-1))];
    start(id);
  }
}
void boot().catch(()=>{get("title-note").hidden=false;get("title-note").textContent="The art didn’t load. Reload this page to try again.";});
