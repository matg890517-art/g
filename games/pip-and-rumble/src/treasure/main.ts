import "./game.css";
import { platform } from "../shell/platform";
import { DT } from "../sim/types";
import { inputs, parseLaunchRoom, rooms, launchRoomIds, TreasureRoom, type RoomId } from "./room";
import { View, type Scene } from "./view";
import { sceneSeconds } from "./choreography";
import { BOOST } from "./boost";
import { mountReview } from "./review";
import { celebrationSeconds } from "./celebration";

const get = <T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const view=new View(get<HTMLCanvasElement>("stage"));
const play=get<HTMLButtonElement>("play");
const title=get("title-screen"), game=get("game");
const titlePlay=get<HTMLButtonElement>("title-play"), titleLevels=get<HTMLButtonElement>("title-levels");
const pause=get<HTMLButtonElement>("pause");
const overlay=get("overlay"), next=get<HTMLButtonElement>("next");
const celebration=get<HTMLCanvasElement>("win-celebration");
const roomButtons=[...document.querySelectorAll<HTMLButtonElement>("[data-room]")];
const cleared=new Set<RoomId>(), relics=new Set<RoomId>();
const actionStatus=get<HTMLOutputElement>("action-status");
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
let selected:RoomId=1, room=new TreasureRoom();
let state:"loading"|"menu"|"intro"|"playing"|"paused"|"outro"|"won"|"caught"|"failed"="loading";
let byHost=false, before=0, stepBudget=0, drawTime=0, flow=Promise.resolve();
let previousHint="", actionQueued=false;
let beat=0;
const story=get("story"), skip=get<HTMLButtonElement>("skip-story");

const roomNumber=(id:RoomId)=>String(id).padStart(2,"0");
const nextRoom=():RoomId|null=>launchRoomIds[launchRoomIds.findIndex(id=>id===selected)+1]??null;
function selectRoom(id:RoomId,updateLink:boolean){
  selected=id;room=new TreasureRoom(id);
  view.reset();beat=0;stepBudget=0;drawTime=0;previousHint="";
  get("chapter").textContent="W1–"+roomNumber(id)+" · "+room.lv.name;
  const titleNote=get("title-note");
  titleNote.textContent=id===1?"2 players · Shared keyboard":"Selected: "+roomNumber(id)+" · "+room.lv.name;
  titleNote.hidden=false;
  get("room-frame").setAttribute("aria-label",room.lv.name);
  get("stage").setAttribute("aria-label",room.lv.name+": "+room.lv.hint);
  updateLevelCards();
  if(updateLink&&!platform.isPortal){
    const url=new URL(location.href);url.searchParams.set("level",String(id));
    try{history.replaceState(history.state,"",url);}catch{/* The local file picker still works. */}
  }
  actionStatus.hidden=!room.puzzle.boost&&!room.puzzle.kick;note();
}
function updateLevelCards(){
  get<HTMLOutputElement>("level-relics").value=`${relics.size} / 12`;
  get("level-progress").textContent=`${cleared.size} of 12 rooms cleared`;
  for(const b of roomButtons){
    const id=parseLaunchRoom(b.dataset.room??null);
    const status=relics.has(id)?" · Relic found":cleared.has(id)?" · Cleared":"";
    b.toggleAttribute("data-cleared",cleared.has(id));
    b.toggleAttribute("data-relic",relics.has(id));
    b.setAttribute("aria-label",`${roomNumber(id)} · ${rooms[id].level.name}${status}`);
    if(id===selected)b.setAttribute("aria-current","step");
    else b.removeAttribute("aria-current");
  }
}
function note(){
  const goals=room.goals;
  const current=goals.indexOf(false);
  for(const [i,id] of ["stone","switch","gate"].entries()){
    const elm=get(id),label=room.puzzle.goals[i],text=elm.firstElementChild!;
    if(text.textContent!==label)text.textContent=label;
    if(elm.dataset.done!==String(goals[i]))elm.dataset.done=String(goals[i]);
    if(elm.dataset.current!==String(i===current)){
      elm.dataset.current=String(i===current);
      if(i===current)elm.setAttribute("aria-current","step");else elm.removeAttribute("aria-current");
    }
  }
  const relic=get<HTMLOutputElement>("hud-relic"), count=room.starCount();
  const relicValue=count+" / "+room.lv.stars.length;
  if(relic.value!==relicValue){relic.value=relicValue;relic.parentElement!.classList.toggle("found",count>0);}
  const [totoAt,miloAt]=room.s.chars.map(c=>c.inExit);
  const waiting=totoAt!==miloAt;
  const action=room.boost;
  const hint=waiting?(totoAt?"Toto is at the exit. Bring Milo over.":"Milo is at the exit. Bring Toto over."):action?(action.returning?"Milo is lowering Toto safely.":action.tick<BOOST.release?"Lifting Toto. Press E again to lower him.":"Toto is climbing onto the ledge."):room.hint;
  if(hint!==previousHint){get("hint").textContent=hint;get("hint-title").textContent=waiting?"TEAM CHECK":"FIELD NOTE";previousHint=hint;}
  if(selected===4){
    const label=action&&action.tick<BOOST.release&&!action.returning?"E · Lower":"E · Boost";
    if(actionStatus.value!==label)actionStatus.value=label;
    actionStatus.dataset.ready=String(room.boostReady||!!action);
  }else if(room.puzzle.kick){
    if(actionStatus.value!=="F · Milo kicks")actionStatus.value="F · Milo kicks";
    const milo=room.s.chars[1];
    actionStatus.dataset.ready=String(milo.grounded&&!milo.kickCd&&room.kickReachable);
  }

}
function clearInput(){
  held.clear();actionQueued=false;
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
  overlay.hidden=which==="playing"||cinematic||which==="caught";overlay.dataset.screen=which;
  story.hidden=!cinematic;pause.disabled=which!=="playing";
  if(which==="caught")beat=0;
  if(cinematic){
    beat=0;
    get("story-kicker").textContent=which==="intro"?"CHAPTER "+roomNumber(selected):room.lv.name.toUpperCase();
    get("story-title").textContent=which==="intro"?room.puzzle.intro:"Out together!";
  }
  get<HTMLButtonElement>("reset").disabled=which==="loading"||which==="menu";
  if(which==="playing"&&campaign.open)campaign.close();
  play.disabled=which==="loading";
  for(const b of roomButtons)b.disabled=which==="loading";
  next.hidden=which!=="won"||nextRoom()===null;
  if(which==="menu"){
    get("kicker").textContent="JUNGLE TEMPLE · TWO HEROES";
    get("popup-title").textContent="Milo & Toto: Lost Treasure";
    get("popup-text").textContent=roomNumber(selected)+" · "+room.lv.name+" — "+room.lv.hint;
    play.textContent="Play";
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
function start(id:RoomId=selected){
  const newOpening=state==="menu"||state==="won";
  const restarting=state==="playing"||state==="paused"||state==="intro";
  clearInput();selectRoom(id,id!==selected);
  if(newOpening&&!reduced&&!byHost)showScreen("intro");else enterPlay();
  flow=flow.then(async()=>{if(restarting)await platform.roundEnd(null);await platform.roundStart();});
}
function setPause(value:boolean){
  if(value && state==="playing"){clearInput();platform.gameplayStop();showScreen("paused");}
  else if(!value && state==="paused"&&!byHost){clearInput();stepBudget=0;showScreen("playing");platform.gameplayStart();}
  else if(state==="paused")showScreen("paused");
}
function scan(){
  const pair=inputs();
  Object.assign(pair[1],{L:held.has("KeyA"),R:held.has("KeyD"),J:held.has("KeyW")});
  Object.assign(pair[0],{L:held.has("ArrowLeft"),R:held.has("ArrowRight"),J:held.has("ArrowUp")});
  if(actionQueued&&(room.puzzle.boost||room.puzzle.kick))pair[1].K=true;
  actionQueued=false;
  return pair;
}
function tick(now:number){
  const delta=before?Math.min(.10,(now-before)/1000):0;before=now;
  if((state==="intro"||state==="outro"||state==="caught")&&!byHost&&!campaign.open){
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
        clearInput();cleared.add(selected);if(room.starCount())relics.add(selected);updateLevelCards();platform.gameplayStop();showScreen(reduced?"won":"outro");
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
  requestAnimationFrame(tick);
}

const gameplayKeys=new Set(["KeyA","KeyD","KeyW","ArrowLeft","ArrowRight","ArrowUp"]);
window.addEventListener("keydown",e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if((state==="intro"||state==="outro")&&["Escape","Space"].includes(e.code)&&!e.repeat){
    e.preventDefault();skipScene();return;
  }
  if(campaign.open||settings.open)return;
  if(e.code==="Escape"){if(state==="playing"||state==="paused"){e.preventDefault();if(!e.repeat)setPause(state==="playing");}return;}
  if(state!=="playing")return;
  if((e.code==="KeyE"&&room.puzzle.boost)||(e.code==="KeyF"&&room.puzzle.kick)){e.preventDefault();if(!e.repeat)actionQueued=true;return;}
  if(gameplayKeys.has(e.code)){e.preventDefault();held.add(e.code);}
});
window.addEventListener("keyup",e=>held.delete(e.code));
window.addEventListener("blur",clearInput);
document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInput();});
play.addEventListener("click",()=>{if(state==="paused")setPause(false);else start();play.blur();});
function openMap(){
  if(state==="playing")setPause(true);
  updateLevelCards();
  if(!campaign.open)campaign.showModal();
}
titlePlay.addEventListener("click",()=>{titlePlay.blur();start();});
titleLevels.addEventListener("click",openMap);
get("game-levels").addEventListener("click",openMap);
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
next.addEventListener("click",()=>{const id=nextRoom();if(state==="won"&&id!==null)start(id);next.blur();});
for(const button of roomButtons)button.addEventListener("click",()=>{
  if(state==="loading"||byHost)return;
  const id=parseLaunchRoom(button.dataset.room??null);
  campaign.close();
  start(id);
});
skip.addEventListener("click",skipScene);
pause.addEventListener("click",()=>setPause(true));
get("reset").addEventListener("click",()=>start());
async function boot(){
  platform.loading(.1);
  await platform.init();
  const query=new URLSearchParams(location.search);
  if(query.has("anim")&&!platform.isPortal){
    title.hidden=true;game.hidden=true;get("motion-review").hidden=false;
    try{await mountReview(query.get("anim"));}catch{get("review-status").textContent="The character art didn’t load. Try reloading.";}
    platform.loading(1);return;
  }
  await view.load();
  get<HTMLAnchorElement>("open-review").hidden=platform.isPortal;
  platform.onPause(()=>{byHost=true;setPause(true);});
  platform.onResume(()=>{byHost=false;setPause(false);});
  selectRoom(platform.isPortal?1:parseLaunchRoom(query.get("level")??document.body.dataset.startRoom??null),false);
  platform.loading(1);showScreen("menu");requestAnimationFrame(tick);
}
void boot().catch(()=>{get("title-note").hidden=false;get("title-note").textContent="The art didn’t load. Reload this page to try again.";});
