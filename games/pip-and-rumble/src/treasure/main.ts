import "./game.css";
import { platform } from "../shell/platform";
import { DT, type Key, type Who } from "../sim/types";
import { inputs, parseLaunchRoom, rooms, launchRoomIds, TreasureRoom, type RoomId } from "./room";
import { View, type Scene } from "./view";
import { sceneSeconds } from "./choreography";
import { BOOST } from "./boost";
import { mountReview } from "./review";

const get = <T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const view=new View(get<HTMLCanvasElement>("stage"));
const play=get<HTMLButtonElement>("play");
const title=get("title-screen"), game=get("game");
const titlePlay=get<HTMLButtonElement>("title-play"), titleCoop=get<HTMLButtonElement>("title-coop"), titleLevels=get<HTMLButtonElement>("title-levels");
const pause=get<HTMLButtonElement>("pause"), swap=get<HTMLButtonElement>("swap");
const overlay=get("overlay"), next=get<HTMLButtonElement>("next");
const roomButtons=[...document.querySelectorAll<HTMLButtonElement>("[data-room]")];
const cleared=new Set<RoomId>();
const boost=get<HTMLButtonElement>("boost");
const campaign=get<HTMLDialogElement>("campaign");
const settings=get<HTMLDialogElement>("settings-dialog"), keyboard=get<HTMLDialogElement>("keyboard-dialog");
const motionSetting=get<HTMLInputElement>("reduce-motion");
const motionKey="pip-and-rumble:reduce-motion";
function storedReduced(){
  try{return localStorage.getItem(motionKey)==="true";}catch{return false;}
}
const touchOnly=matchMedia("(pointer: coarse) and (hover: none)").matches;
const systemReduced=matchMedia("(prefers-reduced-motion: reduce)");
let reduced=systemReduced.matches||storedReduced();
const held=new Set<string>();
const fingers=new Map<number,Key>();
let selected:RoomId=1, room=new TreasureRoom(), active:Who=1, dual=false;
let state:"loading"|"menu"|"intro"|"playing"|"paused"|"outro"|"won"|"caught"|"failed"="loading";
let byHost=false, before=0, stepBudget=0, drawTime=0, flow=Promise.resolve();
let previousHint="", actionQueued=false;
let beat=0;
const story=get("story"), skip=get<HTMLButtonElement>("skip-story");

function buttonState(){
  swap.textContent=active===1?"Milo ⇄ Toto":"Toto ⇄ Milo";
  swap.setAttribute("aria-label","Switch to "+(active===1?"Toto":"Milo"));
  swap.hidden=dual;
  get("controls").classList.toggle("dual",dual);
  boost.disabled=false;
  boost.hidden=!room.puzzle.boost&&!room.puzzle.kick;
  get("keys").textContent=(dual?"Milo: A / D + W. Toto: ← / → + ↑. Escape pauses.":"Move: ← / → or A / D. Jump: ↑ / W / Space. Switch: Q.")+(room.puzzle.boost?" Boost: E.":room.puzzle.kick?" Milo kicks with F.":"");
}
const roomNumber=(id:RoomId)=>String(id).padStart(2,"0");
const nextRoom=():RoomId|null=>launchRoomIds[launchRoomIds.findIndex(id=>id===selected)+1]??null;
function selectRoom(id:RoomId,updateLink:boolean){
  selected=id;room=new TreasureRoom(id);active=room.puzzle.first;
  view.reset();beat=0;stepBudget=0;drawTime=0;previousHint="";
  get("chapter").textContent="W1–"+roomNumber(id)+" · "+room.lv.name;
  const titleNote=get("title-note");
  titleNote.textContent=id===1?"":"Selected: "+roomNumber(id)+" · "+room.lv.name;
  titleNote.hidden=id===1;
  showWorld(1);
  get("room-frame").setAttribute("aria-label",room.lv.name);
  get("stage").setAttribute("aria-label",room.lv.name+": "+room.lv.hint);
  for(const b of roomButtons){
    b.toggleAttribute("data-cleared",cleared.has(Number(b.dataset.room) as RoomId));
    if(Number(b.dataset.room)===id)b.setAttribute("aria-current","step");
    else b.removeAttribute("aria-current");
  }
  if(updateLink&&!platform.isPortal){
    const url=new URL(location.href);url.searchParams.set("level",String(id));
    try{history.replaceState(history.state,"",url);}catch{/* The local file picker still works. */}
  }
  note();buttonState();
}
function note(){
  const goals=room.goals;
  const current=goals.indexOf(false);
  for(const [i,id] of ["stone","switch","gate"].entries()){
    const elm=get(id),label=(i+1)+" · "+room.puzzle.goals[i];
    if(elm.textContent!==label)elm.textContent=label;
    elm.dataset.done=String(goals[i]);elm.dataset.current=String(i===current);
  }
  const action=room.boost;
  const hint=action?(action.returning?"Milo is lowering Toto safely.":action.tick<BOOST.release?"Lifting Toto. Press E or Boost again to lower him.":"Toto is climbing onto the ledge."):room.hint;
  if(hint!==previousHint){get("hint").textContent=hint;previousHint=hint;}
  if(selected===4){
    boost.textContent=action&&action.tick<BOOST.release&&!action.returning?"Lower":"Boost";
    boost.dataset.ready=String(room.boostReady||!!action);
  }else if(room.puzzle.kick){
    if(boost.textContent!=="Kick")boost.textContent="Kick";
    const milo=room.s.chars[1];
    boost.dataset.ready=String((dual||active===1)&&milo.grounded&&!milo.kickCd&&room.kickReachable);
    boost.disabled=!dual&&active!==1;
  }

}
function clearInput(){
  held.clear();fingers.clear();actionQueued=false;
  document.querySelectorAll<HTMLElement>("[data-held]").forEach(b=>delete b.dataset.held);
}
function showScreen(which:typeof state){
  state=which;
  const front=which==="menu"||which==="loading";
  title.hidden=!front;
  game.hidden=front;
  for(const b of [titlePlay,titleCoop,titleLevels])b.disabled=which==="loading";
  const cinematic=which==="intro"||which==="outro";
  overlay.hidden=which==="playing"||cinematic||which==="caught";overlay.dataset.screen=which;
  story.hidden=!cinematic;pause.disabled=which!=="playing";
  if(which==="caught")beat=0;
  if(cinematic){
    beat=0;
    get("story-kicker").textContent=which==="intro"?"CHAPTER "+roomNumber(selected):room.lv.name.toUpperCase();
    get("story-title").textContent=which==="intro"?room.puzzle.intro:"Out together!";
  }
  get<HTMLButtonElement>("reset").disabled=which==="loading"||which==="menu";
  get("controls").style.visibility=which==="playing"?"visible":"hidden";
  if(which==="playing"&&campaign.open)campaign.close();
  play.disabled=which==="loading";
  for(const b of roomButtons)b.disabled=which==="loading";
  next.hidden=which!=="won"||nextRoom()===null;
  if(which==="menu"){
    get("kicker").textContent="JUNGLE TEMPLE · TWO HEROES";
    get("popup-title").textContent="Milo & Toto: Lost Treasure";
    get("popup-text").textContent=roomNumber(selected)+" · "+room.lv.name+" — "+room.lv.hint;
    play.textContent="Play solo";
  }else if(which==="paused"){
    get("kicker").textContent="LOST TREASURE";
    get("popup-title").textContent="Paused";
    get("popup-text").textContent=byHost?"Resume play from DareHop.":"Take your time. The temple can wait.";
    play.textContent="Resume";play.disabled=byHost;
  }else if(which==="failed"){
    const spotted=room.s.status==="caught";
    get("kicker").textContent=spotted?"GUARDIAN ALERT":"TRY AGAIN";
    get("popup-title").textContent=spotted?"Spotted!":"Missed the landing";
    get("popup-text").textContent=spotted?(selected===9?"Stay below the balcony. The lantern sees through glass.":selected===16?"The lantern sees through glass. Climb the left shelves and cross above it.":"Wait for the lantern to face away before moving."):
      "Both explorers need to make it out. Try another route.";
    play.textContent="Try again";
  }else if(which==="won"){
    get("kicker").textContent=room.starCount()?"★ RELIC FOUND":"ROOM COMPLETE";
    get("popup-title").textContent="You escaped together!";
    get("popup-text").textContent=(room.starCount()?"You also found the relic. ":"")+
      (selected===12?"Jungle Temple complete!":nextRoom()?"Next up: "+rooms[nextRoom()!].level.name+".":"Jungle Temple complete!");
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
function start(coopMode:boolean,id:RoomId=selected){
  const newOpening=state==="menu"||state==="won";
  const restarting=state==="playing"||state==="paused"||state==="intro";
  clearInput();dual=coopMode;selectRoom(id,id!==selected);
  if(newOpening&&!reduced&&!byHost)showScreen("intro");else enterPlay();
  flow=flow.then(async()=>{if(restarting)await platform.roundEnd(null);await platform.roundStart();});
}
function setPause(value:boolean){
  if(value && state==="playing"){clearInput();platform.gameplayStop();showScreen("paused");}
  else if(!value && state==="paused"&&!byHost){clearInput();stepBudget=0;showScreen("playing");platform.gameplayStart();}
  else if(state==="paused")showScreen("paused");
}
function switchHero(){if(state!=="playing" || dual)return;clearInput();active=active===1?0:1;buttonState();}
function scan(){
  const pair=inputs();
  if(dual){
    Object.assign(pair[1],{L:held.has("KeyA"),R:held.has("KeyD"),J:held.has("KeyW")});
    Object.assign(pair[0],{L:held.has("ArrowLeft"),R:held.has("ArrowRight"),J:held.has("ArrowUp")});
  } else {
    const hit=(...keys:string[])=>keys.some(k=>held.has(k));
    Object.assign(pair[active],{L:hit("KeyA","ArrowLeft"),R:hit("KeyD","ArrowRight"),J:hit("KeyW","ArrowUp","Space")});
    for(const key of fingers.values())pair[active][key]=true;
  }
  if(actionQueued&&(room.puzzle.boost||(room.puzzle.kick&&(dual||active===1))))pair[1].K=true;
  actionQueued=false;
  return pair;
}
function tick(now:number){
  const delta=before?Math.min(.10,(now-before)/1000):0;before=now;
  if((state==="intro"||state==="outro"||state==="caught")&&!byHost){
    beat+=delta;
    if(state==="intro"&&beat>=sceneSeconds.intro)enterPlay();
    else if(state==="outro"&&beat>=sceneSeconds.outro)showScreen("won");
    else if(state==="caught"&&beat>=.52)showScreen("failed");
  }
  if(state==="playing"){
    stepBudget+=delta;
    while(stepBudget>=DT && state==="playing"){
      stepBudget-=DT;room.step(scan());view.tick(room);note();
      if(room.s.status==="won"){
        clearInput();cleared.add(selected);roomButtons[selected-1].setAttribute("data-cleared","");platform.gameplayStop();showScreen(reduced?"won":"outro");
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
  view.draw(room,dual?null:active,drawTime,scene,beat,reduced);
  requestAnimationFrame(tick);
}

const gameplayKeys=new Set(["KeyA","KeyD","KeyW","ArrowLeft","ArrowRight","ArrowUp","Space"]);
window.addEventListener("keydown",e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if((state==="intro"||state==="outro")&&["Escape","Space"].includes(e.code)&&!e.repeat){
    e.preventDefault();skipScene();return;
  }
  if(campaign.open||settings.open||keyboard.open)return;
  if(e.code==="Escape"){if(state==="playing"||state==="paused"){e.preventDefault();if(!e.repeat)setPause(state==="playing");}return;}
  if(state!=="playing")return;
  const focus=document.activeElement;
  if(e.code==="Space" && focus instanceof HTMLButtonElement)return;
  if(e.code==="KeyQ"&&!e.repeat){e.preventDefault();switchHero();}
  if((e.code==="KeyE"&&room.puzzle.boost)||(e.code==="KeyF"&&room.puzzle.kick)){e.preventDefault();if(!e.repeat)actionQueued=true;return;}
  if(gameplayKeys.has(e.code)){e.preventDefault();held.add(e.code);}
});
window.addEventListener("keyup",e=>held.delete(e.code));
window.addEventListener("blur",clearInput);
document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInput();});
document.querySelectorAll<HTMLButtonElement>("[data-hold]").forEach(b=>{
  const key=b.dataset.hold as Key;
  const up=(e:PointerEvent)=>{fingers.delete(e.pointerId);if(![...fingers.values()].includes(key))delete b.dataset.held;};
  b.addEventListener("pointerdown", e=>{
    if((dual&&key!=="K")||state!=="playing")return;
    e.preventDefault();b.setPointerCapture(e.pointerId);
    if(key==="K")actionQueued=true;
    fingers.set(e.pointerId,key);b.dataset.held="true";
  });
  b.addEventListener("pointerup",up);
  b.addEventListener("pointercancel",up);
  b.addEventListener("lostpointercapture",up);
  b.addEventListener("keydown",e=>{if(state==="playing"&&(e.key===" "||e.key==="Enter")){e.preventDefault();if(key==="K"&&!e.repeat)actionQueued=true;fingers.set(-1,key);b.dataset.held="true";}});
  b.addEventListener("keyup",e=>{if(e.key===" "||e.key==="Enter"){fingers.delete(-1);delete b.dataset.held;}});
});
play.addEventListener("click",()=>{if(state==="paused")setPause(false);else start((state==="won"||state==="failed")&&dual);play.blur();});
const worlds=["Jungle Temple","Crystal Caves","Lava Ruins","Sunken Kingdom","Lost City"];
const worldButtons=[...campaign.querySelectorAll<HTMLButtonElement>("[data-world]")];
function showWorld(world:number){
  for(const b of worldButtons)b.setAttribute("aria-pressed",String(Number(b.dataset.world)===world));
  const panel=get("world-panel");panel.dataset.theme=String(world);
  get("world-title").textContent="World "+world+" · "+worlds[world-1];
  get("world-note").textContent=world===1?"All 12 Jungle Temple rooms are playable.":"Will develop in the future";
  get("jungle-rooms").hidden=world!==1;
  get("future-rooms").hidden=world===1;
}
function openMap(){
  if(state==="playing")setPause(true);
  showWorld(1);
  if(!campaign.open)campaign.showModal();
}
for(const b of worldButtons)b.addEventListener("click",()=>showWorld(Number(b.dataset.world)));
titlePlay.addEventListener("click",()=>start(false));
titleLevels.addEventListener("click",openMap);
get("game-levels").addEventListener("click",openMap);
titleCoop.addEventListener("click",()=>{if(touchOnly)keyboard.showModal();else start(true);});
get("keyboard-start").addEventListener("click",()=>{keyboard.close();start(true);});
get("title-settings").addEventListener("click",()=>{
  motionSetting.checked=reduced;motionSetting.disabled=systemReduced.matches;settings.showModal();
});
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
next.addEventListener("click",()=>{const id=nextRoom();if(state==="won"&&id!==null)start(dual,id);next.blur();});
for(const button of roomButtons)button.addEventListener("click",()=>{
  const id=parseLaunchRoom(button.dataset.room??null);
  if(state==="loading")return;
  campaign.close();
  if(id===selected)return;
  const abandon=state==="playing"||state==="paused"||state==="intro";
  clearInput();platform.gameplayStop();
  if(abandon)flow=flow.then(()=>platform.roundEnd(null)).then(()=>{});
  selectRoom(id,true);showScreen("menu");
});
skip.addEventListener("click",skipScene);
pause.addEventListener("click",()=>setPause(true));
swap.addEventListener("click",()=>{switchHero();swap.blur();});
get("reset").addEventListener("click",()=>start(dual));
async function boot(){
  platform.loading(.1);
  await platform.init();
  const query=new URLSearchParams(location.search);
  if(query.has("anim")&&!platform.isPortal){
    title.hidden=true;game.hidden=true;get("motion-review").hidden=false;
    try{await mountReview();}catch{get("review-status").textContent="The character art didn’t load. Try reloading.";}
    platform.loading(1);return;
  }
  await view.load();
  get("game").style.setProperty("--cave-art",`url(${view.crystalArt})`);
  get<HTMLAnchorElement>("open-review").hidden=platform.isPortal;
  platform.onPause(()=>{byHost=true;setPause(true);});
  platform.onResume(()=>{byHost=false;setPause(false);});
  selectRoom(platform.isPortal?1:parseLaunchRoom(query.get("level")),false);
  platform.loading(1);showScreen("menu");requestAnimationFrame(tick);
}
void boot().catch(()=>{get("title-note").hidden=false;get("title-note").textContent="The art didn’t load. Reload this page to try again.";});
