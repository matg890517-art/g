import "./game.css";
import { platform } from "../shell/platform";
import { DT } from "../sim/types";
import { inputs, TreasureRoom } from "./room";
import { expeditions, expeditionId as parseLaunchRoom, expeditionIds as launchRoomIds } from "./expedition";
type RoomId=number;
const makeRoom=(id:RoomId)=>new TreasureRoom(1,expeditions[id-1]);
import type { View, Scene } from "./view";
import { mountTreasureStage } from "./phaser-stage";
import { sceneSeconds } from "./choreography";
import { mergeExpeditionProgress } from "./expedition-progress";
import { chapterNames, plannedRoomNames, rebuiltRooms, chapterOf } from "./chapter-plan";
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
const roomButtons=[...document.querySelectorAll<HTMLButtonElement>("[data-room]")];
const cleared=new Set<RoomId>(), relics=new Set<RoomId>();
const progressKey="milo-toto.physical-jungle.v1";
let progressRevision=0;
let progressQueue=Promise.resolve();
function applyProgress(stored:unknown){
  const save=mergeExpeditionProgress(stored);
  for(const id of save.cleared)cleared.add(id);
  for(const id of save.relics)relics.add(id);
  updateLevelCards();
}
function saveProgress(){
  progressQueue=progressQueue.catch(()=>{}).then(async()=>{
    const current={cleared:[...cleared],relics:[...relics]};
    const result=await platform.save(progressKey,current,progressRevision,0,stored=>{
      const merged=mergeExpeditionProgress(stored,current);applyProgress(merged);return merged;
    });
    if(result)progressRevision=result.revision;
  });
}
const campaign=get<HTMLDialogElement>("campaign");
const settings=get<HTMLDialogElement>("settings-dialog");
const motionSetting=get<HTMLInputElement>("reduce-motion");
const motionKey="pip-and-rumble:reduce-motion";
function storedReduced(){
  try{return localStorage.getItem(motionKey)==="true";}catch{return false;}
}
const systemReduced=matchMedia("(prefers-reduced-motion: reduce)");
let reduced=systemReduced.matches||storedReduced();
const held=new Set<string>();
let selected:RoomId=1, room=makeRoom(1);
let state:"loading"|"menu"|"intro"|"playing"|"paused"|"outro"|"won"|"caught"|"failed"="loading";
let byHost=false, stepBudget=0, drawTime=0, flow=Promise.resolve();
const actionQueued=new Set<0|1>();

let beat=0;
const story=get("story"), skip=get<HTMLButtonElement>("skip-story");

const roomNumber=(id:RoomId)=>String(id).padStart(2,"0");
let planChapter=0, fromLegacy=false;
const nextRoom=():RoomId|null=>{
  const n=launchRoomIds[launchRoomIds.findIndex(id=>id===selected)+1]??null;
  return n!==null&&(fromLegacy||n<=rebuiltRooms)?n:null;
};
function showChapter(index:number){
  planChapter=index;
  get("chapter-number").textContent="Chapter "+(index+1);
  get("world-title").textContent=chapterNames[index];
  get("level-caption").textContent=index===0?"Six playable Jungle Edge rooms.":"Planned rooms · not yet playable in this redesign.";
  const tabs=get("chapter-tabs");tabs.replaceChildren();
  const grid=get("chapter-plan");grid.replaceChildren();
  for(const [i,_] of chapterNames.entries()){
    const b=document.createElement("button");b.type="button";b.textContent=String(i+1);
    b.setAttribute("aria-label",chapterNames[i]);b.setAttribute("aria-pressed",String(i===index));
    b.addEventListener("click",()=>{showChapter(i);get("chapter-tabs").querySelectorAll("button")[i]?.focus();});
    tabs.append(b);
  }
  for(let id=index*6+1;id<=index*6+6;id++){
    const b=document.createElement("button");b.type="button";b.className="level-tile";
    const n=document.createElement("span"),label=document.createElement("span"),mark=document.createElement("span");
    n.className="level-number";n.textContent=roomNumber(id);
    label.className="level-name";label.textContent=plannedRoomNames[id-1];
    mark.className="plan-state";mark.textContent=id>rebuiltRooms?"Planned":cleared.has(id)?"Cleared":"Play";
    b.disabled=id>rebuiltRooms||state==="loading";
    if(selected===id)b.setAttribute("aria-current","step");
    b.addEventListener("click",()=>{if(byHost)return;fromLegacy=false;campaign.close();start(id);});
    b.append(n,label,mark);grid.append(b);
  }
}
function selectRoom(id:RoomId){
  selected=id;room=makeRoom(id);
  view.reset();beat=0;stepBudget=0;drawTime=0;
  get("chapter").textContent="C"+(chapterOf(id)+1)+"–"+roomNumber(id)+" · "+room.lv.name;
  const titleNote=get("title-note");
  titleNote.textContent=id===1?"2 players · Shared keyboard":"Selected: "+roomNumber(id)+" · "+room.lv.name;
  titleNote.hidden=false;
  roomFrame.setAttribute("aria-label",room.lv.name);
  roomFrame.dataset.chamber=id===24?"vault":id>=17?"lower":id>=7?"gallery":"interior";
  get("stage").setAttribute("aria-label",room.lv.name+": "+room.lv.hint);
  updateLevelCards();
  updateRelic();
}
function updateLevelCards(){
  get<HTMLOutputElement>("level-relics").value=`${relics.size} / ${launchRoomIds.length}`;
  get("level-progress").textContent=`${cleared.size} of ${launchRoomIds.length} rooms cleared`;
  for(const b of roomButtons){
    const id=parseLaunchRoom(b.dataset.room??null);
    const status=relics.has(id)?" · Relic found":cleared.has(id)?" · Cleared":"";
    b.toggleAttribute("data-cleared",cleared.has(id));
    b.toggleAttribute("data-relic",relics.has(id));
    b.setAttribute("aria-label",`${roomNumber(id)} · ${expeditions[id-1].level.name}${status}`);
    if(id===selected)b.setAttribute("aria-current","step");
    else b.removeAttribute("aria-current");
  }
}
function updateRelic(){
  const relic=get<HTMLOutputElement>("hud-relic"), count=room.starCount();
  const value=count+" / "+room.lv.stars.length;
  if(relic.value!==value){relic.value=value;relic.parentElement!.classList.toggle("found",count>0);}
}
function clearInput(){
  held.clear();actionQueued.clear();
}
function showScreen(which:typeof state){
  state=which;
  celebration.hidden=which!=="won";
  if(which==="won")beat=0;
  const front=which==="menu"||which==="loading";
  title.hidden=!front;
  game.hidden=front;
  for(const b of [titlePlay,titleLevels])b.disabled=which==="loading";
  const cinematic=which==="intro"||which==="outro";
  overlay.hidden=front||which==="playing"||cinematic||which==="caught";overlay.dataset.screen=which;
  story.hidden=!cinematic;pause.disabled=which!=="playing";
  if(which==="caught")beat=0;
  if(cinematic){
    beat=0;
    get("story-kicker").textContent=which==="intro"?"ROOM "+roomNumber(selected):room.lv.name.toUpperCase();
    get("story-title").textContent=which==="intro"?room.puzzle.intro:"Treasure found!";
  }
  get<HTMLButtonElement>("reset").disabled=which==="loading"||which==="menu";
  if(which==="playing"&&campaign.open)campaign.close();
  play.disabled=which==="loading";
  for(const b of roomButtons)b.disabled=which==="loading";
  next.hidden=which!=="won"||nextRoom()===null;
  pauseSettings.hidden=which!=="paused";
  if(which==="paused"){
    get("kicker").textContent="LOST TREASURE";
    get("popup-title").textContent="Paused";
    get("popup-text").textContent=byHost?"Resume play from DareHop.":room.hint;
    play.textContent="Resume";play.disabled=byHost;
  }else if(which==="failed"){
    const spotted=room.s.status==="caught";
    get("kicker").textContent=spotted?"GUARDIAN ALERT":"TRY AGAIN";
    get("popup-title").textContent=spotted?"Spotted!":"Missed the landing";
    get("popup-text").textContent=spotted?(selected===9?"Stay below the balcony. The lantern sees through glass.":selected===16?"The lantern sees through glass. Climb the left shelves and cross above it.":"Wait for the lantern to face away before moving."):
      "Both explorers need to reach the treasure. Try another route.";
    play.textContent="Try again";
  }else if(which==="won"){
    get("kicker").textContent=room.starCount()?"★ RELIC FOUND":"ROOM COMPLETE";
    get("popup-title").textContent="Treasure found together!";
    get("popup-text").textContent=(room.starCount()?"You also found the relic. ":"")+
      (!fromLegacy&&selected===rebuiltRooms?"Jungle Edge complete!":selected===24?(cleared.size===launchRoomIds.length?"Jungle Temple complete!":`Sunstone Vault cleared. ${cleared.size} of ${launchRoomIds.length} rooms complete.`):nextRoom()?"Next up: "+expeditions[nextRoom()!-1].level.name+".":"Jungle Temple complete!");
    play.textContent="Play again";
  }
}
function enterPlay(){
  stepBudget=0;showScreen(byHost?"paused":"playing");
  if(!byHost)platform.gameplayStart();
}
function skipScene(){
  if(state==="intro")enterPlay();
  else if(state==="outro")showScreen("won");
  skip.blur();
}
function start(id:RoomId=selected){
  const newOpening=state==="menu"||state==="won";
  const restarting=state==="playing"||state==="paused"||state==="intro";
  clearInput();selectRoom(id);
  if(newOpening&&!reduced&&!byHost)showScreen("intro");else enterPlay();
  flow=flow.then(async()=>{if(restarting)await platform.roundEnd(null);await platform.roundStart();});
}
function setPause(value:boolean){
  if(value && state==="playing"){clearInput();platform.gameplayStop();showScreen("paused");}
  else if(!value && state==="paused"&&!byHost&&!settings.open){clearInput();stepBudget=0;showScreen("playing");platform.gameplayStart();}
  else if(state==="paused")showScreen("paused");
}
function scan(){
  const pair=inputs();
  Object.assign(pair[1],{L:held.has("KeyA"),R:held.has("KeyD"),J:held.has("KeyW")});
  Object.assign(pair[0],{L:held.has("ArrowLeft"),R:held.has("ArrowRight"),J:held.has("ArrowUp")});
  if(room.opening){
    if(actionQueued.has(1)){
      if(pair[1].J){pair[1].H=true;pair[1].J=false;}
      else pair[1].A=true;
    }
    if(actionQueued.has(0)){
      if(pair[0].J){pair[0].C=true;pair[0].J=false;}
      else pair[0].A=true;
    }
  }else for(const who of actionQueued)pair[who].K=true;
  
  actionQueued.clear();
  return pair;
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
    stepBudget+=delta;
    while(stepBudget>=DT && state==="playing"){
      stepBudget-=DT;room.step(scan());view.tick(room);updateRelic();
      if(room.s.status==="won"){
        clearInput();cleared.add(selected);if(room.starCount())relics.add(selected);updateLevelCards();saveProgress();platform.gameplayStop();showScreen(reduced?"won":"outro");
        const score=100+25*room.starCount();flow=flow.then(()=>platform.roundEnd(score)).then(()=>{});
      }else if(room.s.status==="caught"||room.s.status==="fell"){
        clearInput();platform.gameplayStop();
        flow=flow.then(()=>platform.roundEnd(null)).then(()=>{});
        showScreen(reduced?"failed":"caught");
      }
    }
  }
  if(state!=="paused"&&!reduced)drawTime+=delta;
  const scene:Scene=state==="intro"?"intro":state==="outro"?"outro":state==="won"?"win":"play";
  view.draw(room,null,drawTime,scene,beat,reduced);
  if(state==="won"&&!campaign.open){
    // Keep the Next Room button available throughout. No gameplay or portal timer waits on this.
    if(!byHost)beat=Math.min(celebrationSeconds,beat+delta);
    view.drawWinCelebration(celebration,beat,reduced);
  }
}

const gameplayKeys=new Set(["KeyA","KeyD","ArrowLeft","ArrowRight"]);
window.addEventListener("keydown",e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if((state==="intro"||state==="outro")&&["Escape","Space"].includes(e.code)&&!e.repeat){
    e.preventDefault();skipScene();return;
  }
  if(campaign.open||settings.open)return;
  if(e.code==="Escape"){if(state==="playing"||state==="paused"){e.preventDefault();if(!e.repeat)setPause(state==="playing");}return;}
  if(state!=="playing")return;
  if(e.code==="KeyS"||e.code==="ArrowDown"){
    e.preventDefault();if(!e.repeat)actionQueued.add(e.code==="KeyS"?1:0);return;
  }
  if(gameplayKeys.has(e.code)||(room.opening&&["KeyW","ArrowUp"].includes(e.code))){e.preventDefault();held.add(e.code);}
});
window.addEventListener("keyup",e=>held.delete(e.code));
window.addEventListener("blur",clearInput);
document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInput();});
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
function openSettings(){
  motionSetting.checked=reduced;motionSetting.disabled=systemReduced.matches;settings.showModal();
}
get("title-settings").addEventListener("click",openSettings);
pauseSettings.addEventListener("click",openSettings);
motionSetting.addEventListener("change",()=>{
  reduced=systemReduced.matches||motionSetting.checked;
  try{localStorage.setItem(motionKey,String(motionSetting.checked));}catch{/* Works for this session. */}
});
systemReduced.addEventListener("change",()=>{reduced=systemReduced.matches||storedReduced();});
get("return-title").addEventListener("click",()=>{
  clearInput();platform.gameplayStop();
  if(state==="paused")flow=flow.then(()=>platform.roundEnd(null)).then(()=>{});
  showScreen("menu");titlePlay.focus();
});
next.addEventListener("click",()=>{const id=nextRoom();if(state==="won"&&id!==null)start(id);next.blur();});
for(const button of roomButtons)button.addEventListener("click",()=>{
  if(state==="loading"||byHost)return;
  const id=parseLaunchRoom(button.dataset.room??null);
  fromLegacy=id>rebuiltRooms;
  campaign.close();
  start(id);
});
skip.addEventListener("click",skipScene);
pause.addEventListener("click",()=>setPause(true));
get("reset").addEventListener("click",()=>start());
async function boot(){
  platform.loading(.1);
  await platform.init();
  // Start loading progress without putting a slow host save behind the Play button.
  void platform.load(progressKey).then(({value,revision})=>{
    progressRevision=Math.max(progressRevision,revision);applyProgress(value);
  }).catch(()=>{});
  view=await mountTreasureStage(get<HTMLCanvasElement>("stage"),{frame:tick});
  platform.onPause(()=>{byHost=true;setPause(true);});
  platform.onResume(()=>{byHost=false;setPause(false);});
  selectRoom(1);
  platform.loading(1);showScreen("menu");
}
void boot().catch(()=>{get("title-note").hidden=false;get("title-note").textContent="The art didn’t load. Reload this page to try again.";});
