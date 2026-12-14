'use strict';
(() => {
const $=s=>document.querySelector(s), cv=$('canvas'), c=cv.getContext('2d'), ui=$('aside'), hint=$('section');
const L=Number(new URLSearchParams(location.search).get('room'))||3;
const config={
 3:{name:'Sunken Terrace', start:[396,342], y:[760,760], ledges:[[963,490,637,69]],
    rope:[1033,489], launch:[681,840,1080,490], job:[1135,490],
    pad:[875,760], gate:[1327,330,490], chest:[1490,490], gems:[[486,690],[925,322],[1370,385]],
    card:'Milo carries Toto to the gold marker and throws him onto the balcony. Toto lowers the ladder; Milo opens the gate from the floor switch.'},
 4:{name:'Spike Corridor', start:[188,147], y:[760,760], ledges:[[298,560,329,67],[518,379,274,64]],
    gap:[864,1156], spikes:[714,842], rope:[416,560], job:[418,560],
    wall:[688,379], cube:[746,379,792,1008], gate:[1300,573,760], chest:[1490,760], gems:[[363,502],[591,277],[1010,620]],
    card:'Use each hero as a step to reach the upper ledges. Milo breaks the cracked wall to shut off the spikes, then drops a cube into the dry gap so both heroes can cross.'},
 5:{name:'Twin Gatehouse', start:[175,183], y:[476,760], ledges:[[0,476,625,60],[704,476,691,60]],
    targets:[[549,378,268,416],[1083,379,806,947]], gates:[[637,571,760],[1169,571,760]], rope:[1376,476],
    chest:[1490,760], gems:[[341,401],[922,648],[1413,627]],
    card:'Toto throws at each hanging target. Move Milo past the matching timed gate while it is open. Each target can be hit again.'},
 6:{name:'Mossy Archway', start:[236,150], y:[536,536], ledges:[[0,536,453,73],[1247,483,242,65]],
    spikes:[854,1018], cube:[327,536,453,614],
    pad:[614,760], launch:[1035,1180,1291,483], targets:[[1423,391,1253,1344]],
    gate:[1372,580,760], chest:[1490,760], gems:[[351,424],[1000,651],[1365,333]],
    card:'Drop the cube onto the floor socket to retract the spikes. Carry Toto across the dry causeway and throw him up to the final target.'}
};
const d=config[L]||config[3], level=config[L]?L:3;
const filenames={actor:'actors.webp',stone:'emerald/terrain-0.webp',ledge:'emerald/terrain-1.webp',pit:'emerald/pit-wall.webp',spike:'emerald/spikes.webp',wall:'pit.webp',cube:'r3.webp',off:'r4.webp',on:'r5.webp',gem:'r2.webp',shut:'r0.webp',open:'r1.webp',toto:'sprites/monkey.webp',milo:'sprites/gorilla.webp',rope:'sprites/ladder.webp',pad0:'emerald/plate-up.webp',pad1:'emerald/plate-down.webp'};
const a={};for(const [k,f] of Object.entries(filenames)){a[k]=new Image();a[k].src=f}
const touch=navigator.maxTouchPoints>0; $('footer').hidden=!touch;
$('strong').textContent=level+'  '+d.name; document.title='Milo & Toto · '+d.name;
$('main').dataset.room=level;
const prev=level===3?'sunlit.html':'chapter-room.html?room='+(level-1);
const next=level===6?'chapter-one.html':'chapter-room.html?room='+(level+1);
$('#old-room').href=prev;$('#old-room').textContent='Level '+(level-1);
let p,idx=0,duo=false,key,edge,clock,state,box,carry,fly,shots,gems,fx,mode,audio,sound=true;
let message,expires;
const BOTTOM=760, clamp=(x,m=0,M=1)=>Math.max(m,Math.min(M,x));
function ease(x){x=clamp(x);return x*x*(3-2*x)}
function save(k,v){try{localStorage.setItem(k,v)}catch{}}
function chirp(f,dt=.17,wait=0){
 if(!sound||!audio)return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+wait;
 o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.073,t);g.gain.exponentialRampToValueAtTime(.001,t+dt);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+dt);
}
function soundReady(){if(window.AudioContext){audio??=new AudioContext;audio.resume()}}
addEventListener('pointerdown',soundReady,{once:true});addEventListener('keydown',soundReady,{once:true});
function say(s){message=s;expires=clock+115}
function makeHero(x,y,i){return{x,y,h:i?103:74,r:i?31:22,v:0,on:true,head:false,face:1,held:false,walk:0,moving:false,climb:false,land:0}}
function reset(){
 clock=0;idx=0;carry=false;fly=null;shots=[];fx=[];expires=0;message='';
 p=d.start.map((x,i)=>makeHero(x,d.y[i],i));
 state={rope:level===5,wall:false,plate:false,targets:(d.targets||[]).map(()=>-9999),passed:[false,false],win:-1,recovery:-1,throwAt:-9999};
 box=d.cube?{x:d.cube[0],y:d.cube[1],held:true,fixed:false,vel:0}:null;
 gems=d.gems.map(([x,y],i)=>({x,y,i,on:false}));
 resume();hud();
}
function resume(){mode='play';key={};edge=[false,false];ui.hidden=true;cv.focus({preventScroll:true})}
function popup(m,s){mode=m;key={};edge=[false,false];ui.hidden=false;ui.innerHTML=s}
function pause(){if(mode==='win')return;if(mode!=='play'){resume();return}popup('pause','<h1>'+d.name+'</h1><button class="green" data-action="resume">Resume</button><div><button data-action="duo">'+(duo?'Switch to solo':'Two players · Keyboard')+'</button><button data-action="sound">Sound '+(sound?'on':'off')+'</button><button data-action="help">Controls</button></div><a href="chapter-one.html">Chapter 1 rooms</a>')}
function help(){popup('help','<h1>'+d.name+'</h1><b>'+d.card+'</b><span>Solo: arrows move and jump · ↓ acts · Space swaps<br>Two players: Toto A D W S · Milo arrows · R restarts<br>On a ladder, hold Up to climb. Milo can lift Toto with his action key.</span><button class="green" data-action="resume">Play</button>')}
function finish(){let n=gems.filter(g=>g.on).length;save('milo-jungle-room-'+level,n);popup('win','<h1>Treasure found!</h1><h1>'+'★'.repeat(n)+'☆'.repeat(3-n)+'</h1><span>'+n+' of 3 gems found in '+d.name+'.</span><div><button data-action="reset">Play again</button><a class="green" href="'+next+'">'+(level===6?'Chapter 1 rooms':'Next: '+config[level+1].name)+'</a></div>')}
function swap(){if(duo){pause();return}if(mode==='play'&&!carry&&state.win<0){idx^=1;hud();chirp(540,.11)}}
function command(q){
 if(q==='swap')swap();if(q==='pause')pause();if(q==='help')help();if(q==='resume')resume();if(q==='restart'||q==='reset')reset();
 if(q==='duo'){duo=!duo;resume();hud()}if(q==='sound'){sound=!sound;resume();pause()}
 if(mode==='play')cv.focus({preventScroll:true});
}
$('main').addEventListener('click',e=>{const n=e.target.closest('[data-action]');if(n)command(n.dataset.action)});
const keys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','KeyE','Space']);
addEventListener('keydown',e=>{
 if(e.code==='Escape'){if(!e.repeat)pause();return}if(e.code==='KeyR'){if(!e.repeat)reset();return}
 if(mode!=='play'||e.target?.closest?.('button,a'))return;
 if(keys.has(e.code))e.preventDefault();if(e.repeat)return;
 if(e.code==='Space'){swap();return}key[e.code]=true;
});
addEventListener('keyup',e=>{key[e.code]=false});addEventListener('blur',()=>{key={};edge=[false,false]});
for(const el of document.querySelectorAll('[data-key]')){
 const up=()=>{key[el.dataset.key]=false;el.classList.remove('held')};
 el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);key[el.dataset.key]=true;el.classList.add('held')};
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=up;
}
function cue(i){return touch&&!duo?'✦':duo&&!i?'S':'↓'}
function targetOpen(i){return level===5?clock-state.targets[i]<510:state.targets[i]>=0}
function solved(){
 if(level===3)return state.rope&&state.plate;
 if(level===4)return state.wall&&box.fixed;
 if(level===5)return state.passed.every(Boolean);
 return state.plate&&targetOpen(0);
}
function objective(){
 if(state.win>=0)return 'The treasure is yours!';
 if(clock<expires)return message;
 if(level===3){
  if(!state.rope){if(fly)return 'Toto: land on the dry balcony.';if(p[0].y===490)return 'Toto: '+cue(0)+' near the rolled ladder.';if(carry)return 'Milo: walk to the gold marker and press '+cue(1)+' to throw.';return 'Milo: stand beside Toto and press '+cue(1)+' to lift him.'}
  if(!state.plate)return 'Milo: step on the floor switch, then climb the ladder.';
  return 'Both heroes: meet at the chest.';
 }
 if(level===4){
  if(!state.rope)return 'Toto: head-step onto the first ledge and drop the ladder with '+cue(0)+'.';
  if(!state.wall)return 'Milo: climb up, use Toto as a step, then '+cue(1)+' at the cracked wall.';
  if(!box.fixed)return 'Milo: push the cube into the dry gap. Toto can jump across it.';
  return 'Cross the cube bridge and meet at the treasure.';
 }
 if(level===5){
  const i=state.passed[0]?1:0;
  if(!state.passed[i])return targetOpen(i)?'Milo: cross gate '+(i+1)+' while it’s open.':'Toto: stand at marker '+(i+1)+' and hit the hanging target with '+cue(0)+'.';
  return 'Toto: drop from the upper path. Meet at the chest.';
 }
 if(!state.plate)return 'Milo: push the stone cube onto the floor socket.';
 if(!targetOpen(0)){
  if(p[0].y===483)return 'Toto: face the hanging target and press '+cue(0)+'.';
  if(fly)return 'Toto: land beside the final target.';
  if(carry)return 'Milo: cross the pool and press '+cue(1)+' at the far gold marker.';
  return 'Milo: lift Toto and carry him to the far throw marker.';
 }
 return 'Both heroes: meet at the chapter treasure.';
}
function hud(){
 $('article').querySelectorAll('img').forEach((e,i)=>e.classList.toggle('on',gems[i].on));
 const swap=$('#swap');const k=String(duo?2:idx);
 if(swap.dataset.hero!==k){swap.dataset.hero=k;swap.innerHTML=duo?'P1 + P2':'<img alt="" src="'+filenames[idx?'milo':'toto']+'">'+(idx?'Milo':'Toto')+' ⇄'}
 const o=objective();if(hint.textContent!==o)hint.textContent=o;
}
function burst(x,y,col,count=14){for(let j=0;j<count;j++)fx.push({x,y,col,vx:(Math.random()-.5)*7,vy:-2-Math.random()*5,time:25+Math.random()*13})}
function collectGems(h){
 for(const g of gems)if(!g.on&&Math.abs(g.x-h.x)<h.r+23&&g.y>h.y-h.h-12&&g.y<h.y+12){g.on=true;burst(g.x,g.y,['#ff7770','#72dfff','#ff91d0'][g.i],16);chirp(882);chirp(1170,.18,.08)}
}
function hazardsOn(){return d.spikes&&(level===4?!state.wall&&(clock%160<102):!state.plate)}
function solid(p,x,at,top,bottom,w=25){
 if(p.y<=top||p.y-p.h>=bottom)return x;
 if(p.x<at&&x>at-w-p.r)return Math.min(x,at-w-p.r);
 if(p.x>at&&x<at+w+p.r)return Math.max(x,at+w+p.r);
 return x;
}
function doSmall(){
 const h=p[0];
 if(d.job&&!state.rope&&h.on&&Math.abs(h.y-d.job[1])<3&&Math.abs(h.x-d.job[0])<70){
   state.rope=true;burst(...d.job,'#eacc92');chirp(437);return;
 }
 if(!d.targets||carry||fly||shots.length)return;
 const i=d.targets.findIndex(([, ,lo,hi])=>h.x>=lo&&h.x<=hi&&(level===5?h.y===476:h.y===483));
 if(i<0){if(level===5||h.y===483)say('Stand on a coconut marker and face its target.');return}
 if(h.face!==1){say('Face the target to the right.');return}
 let [x,y]=d.targets[i];shots.push({i,x0:h.x+25,y0:h.y-49,x:h.x+25,y:h.y-49,at:clock,endX:x,endY:y});chirp(395,.13);
}
function doBig(){
 const [a,b]=p;
 if(d.wall&&!state.wall&&b.on&&Math.abs(b.y-d.wall[1])<4&&b.x>d.wall[0]-120&&b.x<d.wall[0]){
   state.wall=true;burst(d.wall[0],d.wall[1]-55,'#efc17b',32);chirp(101,.32);return;
 }
 if(!d.launch||fly)return;
 if(carry){
   const [lo,hi,x,y]=d.launch;
   if(b.x<lo||b.x>hi||!b.on){say('Carry Toto to the gold throw marker first.');return}
   fly={at:clock,x:b.x,y:b.y-b.h+10,endX:x,endY:y};carry=false;idx=0;state.throwAt=clock;b.face=1;chirp(682,.22);return;
 }
 if(a.on&&b.on&&Math.abs(a.y-b.y)<4&&Math.abs(a.x-b.x)<94){carry=true;idx=1;chirp(326,.19)}
}
function moveBox(h,x,i){
 if(!box||!box.held||Math.abs(h.y-box.y)>4)return x;
 if(h.x<box.x&&x>box.x-40-h.r){
  if(i===1&&h.on&&(!d.wall||state.wall)){
   if(x>h.x+.1){box.x+=2.75;if(box.x>=d.cube[2]){box.held=false;chirp(118,.15)}return box.x-40-h.r}
  }
  return Math.min(x,box.x-40-h.r);
 }
 if(h.x>box.x&&x<box.x+40+h.r)return Math.max(x,box.x+40+h.r);
 return x;
}
function retry(h){
 const start=level===3?[398,340]:level===4?(state.wall?[717,720]:[184,143]):[240,198];
 const yy=level===6&&!state.plate?536:760;
 Object.assign(h,makeHero(start[p.indexOf(h)]||200,yy,p.indexOf(h)));
 state.recovery=clock;carry=false;fly=null;say('Back on dry ground. Your puzzle progress is kept.');chirp(120,.2);
}
function tick(){
 if(mode!=='play')return;clock++;
 fx=fx.filter(f=>{f.x+=f.vx;f.y+=f.vy;f.vy+=.26;return --f.time>0});
 if(state.win>=0){const e=clock-state.win;if(e===23){burst(d.chest[0],d.chest[1]-65,'#ffd26f',36);[523,659,783,1047].forEach((x,i)=>chirp(x,.35,.085*i))}if(e>105)finish();return}
 const acts=duo?[!!key.KeyS,!!key.ArrowDown]:[idx===0&&!!(key.ArrowDown||key.KeyS||key.KeyE),idx===1&&!!(key.ArrowDown||key.KeyS||key.KeyE)];
 if(acts[0]&&!edge[0])doSmall();if(acts[1]&&!edge[1])doBig();edge=acts;
 shots=shots.filter(s=>{const u=clamp((clock-s.at)/33);s.x=s.x0+(s.endX-s.x0)*u;s.y=s.y0+(s.endY-s.y0)*u-160*u*(1-u);if(u<1)return true;state.targets[s.i]=clock;burst(s.endX,s.endY,'#bbff8b',22);chirp(580);chirp(885,.24,.09);return false});
 if(box&&!box.held&&!box.fixed){
   box.vel+=.73;box.y+=box.vel;box.x+=(d.cube[3]-box.x)*.106;
   if(box.y>=BOTTOM){box.x=d.cube[3];box.y=BOTTOM;box.fixed=true;if(level===6)state.plate=true;burst(box.x,BOTTOM-47,'#85d5ba',25);chirp(110,.33);if(level===6)chirp(635,.23,.16)}
 }
 const old=p.map(q=>({...q}));
 for(let i=0;i<2;i++){
   const h=p[i],o=old[i^1];h.land=Math.max(0,h.land-1);
   if(!i&&carry)continue;
   if(!i&&fly){
    const u=clamp((clock-fly.at)/61);h.x=fly.x+(fly.endX-fly.x)*u;h.y=fly.y+(fly.endY-fly.y)*u-910*u*(1-u);h.face=1;h.on=false;
    collectGems(h);
    if(u===1){h.on=true;h.land=7;h.v=0;fly=null;burst(h.x,h.y,'#f1e5ba',7)}
    continue;
   }
   const wasd=duo&&!i,live=duo||idx===i;
   const dx=live?(Number(!!key[wasd?'KeyD':'ArrowRight'])-Number(!!key[wasd?'KeyA':'ArrowLeft'])||(!duo?Number(!!key.KeyD)-Number(!!key.KeyA):0)):0;
   const up=live&&(!!key[wasd?'KeyW':'ArrowUp']||!duo&&!!key.KeyW);
   const down=live&&!!key[wasd?'KeyS':'ArrowDown'];
   if(dx)h.face=dx;
   let rope=d.rope&&state.rope&&Math.abs(h.x-d.rope[0])<43&&h.y>=d.rope[1]-3;
   if(rope&&(up||h.climb&&!dx||down&&h.climb)){
     h.climb=true;h.x=d.rope[0];h.y=clamp(h.y+(up?-5:down?4:0),d.rope[1],BOTTOM);h.v=0;h.on=h.y===d.rope[1]||h.y===BOTTOM;h.held=up;
     if(h.y===d.rope[1]&&dx){h.climb=false;h.x+=dx*7}
     continue;
   }
   h.climb=false;
   if(up&&!h.held&&h.on&&!carry){
      if(!dx&&Math.abs(h.x-o.x)<64&&h.y===o.y)h.x=o.x;
      h.on=false;h.v=i?-15.55:-16.6;h.head=false;chirp(i?300:439,.11);
   }
   h.held=up;
   let x=clamp(h.x+dx*(i?4.5:5.35),h.r,1600-h.r);
   if(d.wall&&!state.wall)x=solid(h,x,d.wall[0],d.wall[1]-148,d.wall[1],30);
   if(d.gate&&!solved())x=solid(h,x,...d.gate,15);
   if(level===5)for(let k=0;k<2;k++){
     const g=d.gates[k];if(!targetOpen(k)&&Math.abs(h.x-g[0])>h.r+13)x=solid(h,x,...g,15);
     if(i&&h.y>=g[2]-22&&h.x<g[0]&&x>=g[0]&&targetOpen(k)){state.passed[k]=true;chirp(530,.14)}
   }
   x=moveBox(h,x,i);
   h.moving=x!==h.x;h.x=x;if(h.moving&&h.on)h.walk+=i?.19:.23;
   const py=h.y;h.v+=.75;h.y+=h.v;h.on=false;h.head=false;
   const bank=d.gap?[[0,BOTTOM,d.gap[0]],[d.gap[1],BOTTOM,1600-d.gap[1]]]:[[0,BOTTOM,1600]];
   const surfaces=[...bank,...d.ledges.map(([x,y,w])=>[x,y,w])];
   if(box?.fixed&&level===4)surfaces.push([box.x-44,box.y-83,88]);
   if(o.on&&!o.head&&!carry&&!fly&&o.y<BOTTOM+1)surfaces.push([o.x-20,o.y-o.h,40,1]);
   let at=null;
   for(const v of surfaces){if(x<v[0]-6||x>v[0]+v[2]+6||py>v[1]||h.y<v[1]||h.v<0)continue;if(!at||v[1]<at[1])at=v}
   if(at){if(h.v>8){h.land=6;burst(x,at[1],'#e4ca91',5)}h.y=at[1];h.on=true;h.v=0;h.head=at[3]===1}
   if(level===5&&!i&&h.y>610&&h.x<1370){Object.assign(h,makeHero(h.x<705?555:750,476,0));say('Toto is back on the upper walkway.');chirp(388,.15);continue}
   if(d.gap&&h.y>BOTTOM+77){retry(h);continue}
   if(hazardsOn()&&x>d.spikes[0]+5&&x<d.spikes[1]-5&&h.y>BOTTOM-18){retry(h);continue}
   collectGems(h);
 }
 if(carry)Object.assign(p[0],{x:p[1].x+3,y:p[1].y-p[1].h+17,v:0,on:false,face:p[1].face});
 if(level===3&&state.rope&&!state.plate&&Math.abs(p[1].x-d.pad[0])<43&&p[1].on&&p[1].y===BOTTOM){state.plate=true;burst(...d.pad,'#aaffab',23);chirp(586);chirp(815,.24,.12)}
 if(solved()&&p.every(h=>Math.abs(h.x-d.chest[0])<67&&h.y===d.chest[1]&&h.on)){state.win=clock;chirp(400)}
 hud();
}
function image(id,x,y,w,h,flip=1,rect){
 const im=a[id];if(!im?.naturalWidth)return;
 const b=rect||[0,0,im.naturalWidth,im.naturalHeight],s=Math.min(w/b[2],h/b[3]);
 c.save();c.translate(x,y);c.scale(flip,1);c.drawImage(im,...b,-b[2]*s/2,-b[3]*s,b[2]*s,b[3]*s);c.restore();
}
function lay(id,x,y,w,h){const im=a[id];if(im?.naturalWidth)c.drawImage(im,x,y,w,h);else{c.fillStyle='#696044';c.fillRect(x,y,w,h)}}
function glow(x,y,r,col){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)}
function stroke(x,y,X,Y,color,w){c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function label(s,x,y,px=20,color='#fff1be'){c.font='900 '+px+'px system-ui';c.textAlign='center';c.strokeStyle='#252116';c.lineWidth=5;c.lineJoin='round';c.strokeText(s,x,y);c.fillStyle=color;c.fillText(s,x,y)}
function platform([x,y,w,h]){
 if(w<330){lay('ledge',x,y-3,w,h);return}
 const f=a.stone;if(!f.naturalWidth){lay('ledge',x,y-3,w,h);return}
 for(let j=0;j<Math.ceil(w/610);j++){let sx=j*610,ww=Math.min(610,w-sx);c.drawImage(f,0,0,f.naturalWidth*(ww/610),87,x+sx,y-3,ww,h)}
}
function gate([x,y,bot],open,timed){
 const length=bot-y;
 c.save();c.beginPath();c.rect(x-47,y-10,94,length+12);c.clip();
 let top=y-(open?length+16:0);
 for(let n=-2;n<=2;n++){let l=x+n*10;const grad=c.createLinearGradient(l-4,0,l+4,0);grad.addColorStop(0,'#292f2c');grad.addColorStop(.55,'#bdaf91');grad.addColorStop(1,'#64543b');c.fillStyle=grad;c.fillRect(l-4,top,8,length)}
 c.fillStyle='#4b4233';c.fillRect(x-27,top+length-13,54,10);c.restore();
 lay('pit',x-44,y-22,88,22);glow(x,y-9,26,open?'#b3ff8b93':'#ffaf5090');c.fillStyle=open?'#b0f397':'#e3a760';c.fillRect(x-4,y-14,8,8);
 if(timed&&open){c.fillStyle='#b5e57a';c.fillRect(x-25,y+7,50*timed,4)}
}
function coco(x,y,r){c.beginPath();c.ellipse(x,y,r,r*.82,0,0,7);c.fillStyle='#ab702e';c.fill();c.strokeStyle='#442b18';c.lineWidth=2;c.stroke();c.fillStyle='#50351e';c.fillRect(x+r*.33,y-2,3,3)}
function paint(){
 c.clearRect(0,0,1600,900);
 const t=clock/60,shade=c.createLinearGradient(0,0,0,900);shade.addColorStop(0,'#1a3c3205');shade.addColorStop(1,'#09292492');c.fillStyle=shade;c.fillRect(0,0,1600,900);
 if(d.gap){
  const [l,r]=d.gap;
  lay('stone',0,757,l,176);lay('stone',r,757,1600-r,176);
  c.fillStyle='#170f12';c.fillRect(l,758,r-l,137);
  for(let i=0;i<4;i++)lay('spike',l+i*(r-l)/4,851,(r-l)/4,43);
  if(box.fixed){lay('pit',box.x-40,758,80,142);routeEdge(c,box.x-42,box.y-85,84,'#fce092')}
  routeEdge(c,l-34,756,34,'#ffd479');routeEdge(c,r,756,34,'#ffd479');
 }else{lay('stone',0,757,809,176);lay('stone',791,757,809,176)}
 d.ledges.forEach(platform);
 if(level===3){
   routeLine(c,[[d.pad[0],750],[d.pad[0],690],[d.rope[0],690],[d.rope[0],524],[d.gate[0],524],[d.gate[0],481]],'#b6df8b',state.plate);
   if(!state.rope)routeSign(c,'DROP LADDER',d.job[0],437,'#f1d398',true);
   else if(!state.plate)routeSign(c,'FLOOR SWITCH',d.pad[0],710,'#b6df8b',true);
 }
 if(level===5){
   routeEdge(c,580,472,45);routeEdge(c,704,472,45);
   d.gates.forEach(([x,y,bot],i)=>{
     const tx=d.targets[i][0],color=i?'#86dfed':'#ffc974';
     routeLine(c,[[tx,d.targets[i][1]+30],[tx,529],[x,529],[x,y-26]],color,targetOpen(i));
     routeSign(c,targetOpen(i)?'GATE '+(i+1)+'  '+Math.ceil((510-clock+state.targets[i])/60)+'s':'GATE '+(i+1),x,y-35,color,true);
   });
 }else if(level===6&&!state.plate){
   routeSign(c,'CUBE SOCKET',d.pad[0],706,'#c9ef8a',true);
   routeLine(c,[[d.pad[0]+42,748],[d.spikes[0]+35,748]],'#aada79',false);
 }
 if(d.spikes){
   const [l,r]=d.spikes;
   if(hazardsOn()){const n=Math.ceil((r-l)/67);for(let j=0;j<n;j++)lay('spike',l+j*(r-l)/n,BOTTOM-34,(r-l)/n,35)}
   else {lay('pit',l,BOTTOM-7,r-l,9);stroke(l,BOTTOM-3,r,BOTTOM-3,'#aeb184',2)}
 }
 if(d.rope){
  const [x,y]=d.rope;
  if(state.rope){const len=BOTTOM-y;for(let s=0;s<len;s+=99)lay('rope',x-23,y+s,46,Math.min(101,len-s))}
  else {lay('rope',x-22,y-32,44,36);glow(x,y-21,31,'#ffd47178');label(touch?'✦':duo?'S':'↓',x,y-54,20)}
 }
 if(d.pad){let [x,y]=d.pad;glow(x,y-16,48,state.plate?'#a4ff9f8a':'#cde69665');lay(state.plate?'pad1':'pad0',x-49,y-18,98,22)}
 if(d.wall&&!state.wall){const [x,y]=d.wall;image('wall',x,y+2,91,93,1,[61,111,608,615]);image('wall',x,y-82,91,93,1,[61,111,608,615]);if(p[1].x>x-125)label(cue(1),x,y-179)}
 if(box)image('cube',box.x,box.y+1,84,84);
 if(d.launch){
  const [l,r]=d.launch;const y=760-3;
  glow(Math.floor((r+l)/2),y-13,46,'#ffd34c47');stroke(l,y,r,y,'#e7bd60c7',4);
  if(carry){routeSign(c,'THROW MARKER',(l+r)/2,718,'#ffda73',true);if(p[1].x>=l&&p[1].x<=r)label(cue(1),p[1].x,p[1].y-166,20)}
 }
 if(d.gate)gate(d.gate,solved(),0);
 if(d.gates)d.gates.forEach((g,i)=>gate(g,targetOpen(i),clamp(1-(clock-state.targets[i])/510)));
 if(d.targets)d.targets.forEach(([x,y,l,r],i)=>{
   const on=targetOpen(i);stroke(x,y-105,x,y-16,'#684b2e',5);glow(x,y,43,on?'#a4ff8c92':'#ffd16b75');image(on?'on':'off',x,y+23,67,57);
   const mark=(l+r)/2,ground=level===5?476:483;if(level===5)label(String(i+1),mark,ground-53,20);
   for(let j=-1;j<2;j++)coco(mark+j*14,ground-8,8);
   if(!on&&p[0].x>=l&&p[0].x<=r&&Math.abs(p[0].y-ground)<8)label(cue(0),mark,ground-32,21);
 });
 for(const s of shots){glow(s.x,s.y,22,'#ffd16c62');coco(s.x,s.y,11)}
 const [cx,cy]=d.chest;if(solved())glow(cx,cy-63,state.win>=0?151:98,'#ffc74a90');image(state.win>=0&&clock-state.win>22?'open':'shut',cx,cy+2,151,124);
 for(const g of gems)if(!g.on){const y=g.y+4*Math.sin(t*4+g.x);glow(g.x,y,37,['#ff807b90','#76cfff90','#ff96d390'][g.i]);c.save();c.filter=['hue-rotate(317deg)','hue-rotate(155deg)','hue-rotate(285deg)'][g.i];image('gem',g.x,y+20,39,40);c.restore()}
 for(let i=1;i>=0;i--){
   const h=p[i],base=i*12;let f=base,tall=h.h,dy=0;
   if(state.win>=0){f+=clock-state.win>22?10:6;dy=-Math.max(0,Math.sin((clock-state.win-i*7)*.19))*14}
   else if(carry)f=i?23:11;else if(i&&clock-state.throwAt<15)f=21;else if(h.climb)f+=Math.floor(h.y/12)%6;
   else if(!h.on)f+=h.v<0?7:8;else if(h.land)f+=6;else if(h.moving)f+=Math.floor(h.walk)%6;else tall+=Math.sin(t*3.1+i)*1.2;
   c.save();
   const fr=frames[f];image('actor',h.x,h.y+dy+1,tall*fr[2]/fr[3],tall,h.face,fr);c.restore();
   if(!carry&&state.win<0&&(duo||idx===i))label(duo?'P'+(i+1):'▼',h.x,h.y-tall-12,19,i?'#fff176':'#caff9a');
 }
 for(const g of fx){c.globalAlpha=clamp(g.time/24);c.fillStyle=g.col;c.fillRect(g.x,g.y,4,4)}c.globalAlpha=1;
 if(!touch)label(duo?'Toto A D W S   •   Milo ← → ↑ ↓':'← → Move    ↑ Jump    ↓ Act    Space Swap',252,854,16);
}
reset();let last=0,acc=0;
function frame(a){if(!last)last=a;acc+=Math.min(85,a-last);last=a;while(acc>=1000/60){tick();acc-=1000/60}paint();requestAnimationFrame(frame)}
requestAnimationFrame(frame);
})();
