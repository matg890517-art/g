const $=s=>document.querySelector(s),ctx=$('canvas').getContext('2d'),modal=$('aside'),bar=$('section'),touch=navigator.maxTouchPoints>0,assets={}
const PUMP=1100, WALL=1261, CHEST=1435, BRIDGE=36
for(const id of 'pit actors r0 r1 r2 r3 r4 r5 r6 r7 torch'.split(' ')){
 let im=assets[id]=new Image; im.src=id==='torch'?'sprites/torch.webp':id+'.webp'
}
{let im=assets['courtyard-caps']=new Image;im.src='courtyard-caps.webp'}
for(const id of ['lever-off','lever-on','pit-wall','spikes']){let im=assets[id]=new Image;im.src='emerald/'+id+'.webp'}
for(let i=0;i<4;i++){let im=assets['emerald'+i]=new Image;im.src='emerald/terrain-'+i+'.webp'}
$('footer').hidden=!touch
// Scale the entire simulation around the middle of the ground plane.
const zoom=.85, offsetX=800*(1-zoom), offsetY=805*(1-zoom), margin=offsetX/zoom

const terrain=[[-margin,705,600+margin,230],[-margin,490,146+margin,65],[344,490,256,65],[1000,490,600+margin,440]]
let carry,readyAt,wallAt,notice,until,lastActs,thrown
function paired(){return treasures.every(k=>k[2])}
function floors(){return [...terrain,...(paired()?[[166,594,150,54]]:[]),...(lever&&clock-thrownAt>=BRIDGE?[[600,490,400,46]]:[])]}
function inform(msg){notice=msg;until=clock+80}
function hint(){
 let [small,big]=heroes,p=heroes[active],other=heroes[1-active]
 const act=touch?'✦':'↓',totoAct=duo?'S':act
 if(celebrate)return 'The courtyard treasure is yours!'
 if(clock<until)return notice
 if(!paired()){
  if(!duo&&treasures[active][2])return 'Return to the clearing. Switch heroes to reach the other key.'
  if(p.onHead)return active?'Jump left from Toto’s head to Milo’s key.':'Jump right from Milo’s head to Toto’s key.'
  if(p.y===490)return active?'Milo: take the amber key on the left.':'Toto: take the emerald key on the right.'
  return 'Jump onto your partner. Milo takes the left ledge; Toto takes the right.'
 }
 if(!lever){
  if(small.flight)return 'Toto: land beside the stone lever.'
  if(small.x>=1000)return 'Toto: '+totoAct+' at the stone lever to extend the bridge.'
  if(carry)return big.x<480?'Milo: carry Toto to the gold marker.':act+' to throw Toto across the spikes.'
  if(small.y!==490||big.y!==490||small.x<340||big.x<340)return 'Both heroes: use the raised center step to reach the right ledge.'
  return 'Milo: stand beside Toto and press '+act+' to lift.'
 }
 if(clock-thrownAt<BRIDGE)return 'The stone bridge is extending…'
 if(!power)return 'Milo: cross the bridge and press '+act+' beside the cracked wall.'
 return 'Bring both heroes to the chest.'
}
let heroes,active,duo=false,keys={},clock,power,lever,stars,mode,treasures,particles,muted=false,audio,celebrate=0,best=0
try{best=Number(localStorage.courtyardBest)||0}catch{}
function sound(f,length=.17,delay=0){
 if(muted||!audio)return
 const a=audio.createOscillator(),g=audio.createGain(),s=audio.currentTime+delay
 a.frequency.value=f;a.type='triangle';g.gain.setValueAtTime(.13,s);g.gain.exponentialRampToValueAtTime(.001,s+length);a.connect(g).connect(audio.destination);a.start(s);a.stop(s+length)
}
function enable(){if(window.AudioContext){audio??=new AudioContext();audio.resume()}}
addEventListener('pointerdown',enable,{once:true});addEventListener('keydown',enable,{once:true})
let switched,thrownAt

let flights=[]
const clamp01=x=>Math.min(1,Math.max(0,x))
function ease(x){x=clamp01(x);return x*x*(3-2*x)}
function collect(item,i,key){
 item[2]=true
 const target=document.querySelectorAll(key?'.keypair img':'article img')[i]
 if(!target)return
 const b=$('canvas').getBoundingClientRect(),r=target.getBoundingClientRect()
 flights.push({item,x:item[0]*zoom+offsetX,y:item[1]*zoom+offsetY,
 endX:(r.left+r.width/2-b.left)*1600/b.width,endY:(r.top+r.height/2-b.top)*900/b.height,
 id:key?'r'+(6+i):'r2',color:key?(i?'#ffb648':'#77ffbb'):'#ffe458',time:clock,key})
}
function sparkle(x,y,r,color){
 ctx.save();ctx.translate(x,y);ctx.fillStyle=color;ctx.beginPath()
 for(let n=0;n<8;n++){let l=n%2?r*.27:r;ctx.lineTo(Math.cos(n*Math.PI/4)*l,Math.sin(n*Math.PI/4)*l)}
 ctx.closePath();ctx.fill();ctx.restore()
}
function pickups(){
 for(let f of flights){
 const q=(clock-f.time)/38
 for(let j=5;j>=0;j--){
 let t=clamp01(q-j*.033),a=ease(t),arc=Math.sin(t*Math.PI)
 let x=f.x+(f.endX-f.x)*a+arc*65,y=f.y+(f.endY-f.y)*a-arc*Math.min(160,f.y*.42)
 if(j){sparkle(x,y,(7-j)*arc,f.color);continue}
 let w=(f.key?58:42)*(1+.26*arc-.3*a)
 halo(x,y,42,f.color+'99');ctx.save();ctx.translate(x,y);ctx.rotate(f.key?-.4*arc:t*2*Math.PI)
 pic(f.id,0,w*(f.key?.3:.467),w,w);ctx.restore()
 }}
}
function resetRoom(){
 flights=[]
 switched=thrownAt=-100
 active=0;clock=0;carry=thrown=false;lastActs=[false,false];readyAt=wallAt=-100;until=0;power=lever=false;celebrate=0;treasures=[[468,438,false],[-30,428,false]];particles=[]

 stars=[[211,536],[800,218],[1305,357]]
 heroes=[{x:242,y:705,h:84,r:23},{x:191,y:705,h:112,r:32}].map(p=>({...p,face:1,v:0,ground:true,walk:0,land:0,coyote:5,held:false,turn:0}))
 resume();hud()
}
function hud(){
 if($('#swap').dataset?.hero!==String(duo?2:active)){if($('#swap').dataset)$('#swap').dataset.hero=String(duo?2:active);$('#swap').innerHTML=duo?'P1 + P2':'<img src="sprites/'+(active?'gorilla':'monkey')+'.webp">'+(active?'Milo':'Toto')+' ⇄'}
 document.querySelectorAll('article img').forEach((a,i)=>a.className=stars[i][2]&&!flights.some(f=>f.item===stars[i])?'on':'')
 document.querySelectorAll('.keypair img').forEach((a,i)=>a.className=treasures[i][2]&&!flights.some(f=>f.item===treasures[i])?'on':'')

 bar.textContent=hint()
}
function change(){if(mode==='play'&&!duo&&!carry&&!celebrate){active=1-active;switched=clock;hud();sound(525)}else if(duo)pauseGame()}
function show(type,html){mode=type;keys={};modal.innerHTML=html;modal.hidden=false}
function resume(){mode='play';keys={};lastActs=[false,false];modal.hidden=true; $('canvas').focus({preventScroll:true})}

function help(){show('help','<h1>Jungle Courtyard</h1><b>Jump onto your partner, then jump again toward your key.<br>Use the middle step to meet on the right ledge.</b><span>Milo lifts and throws Toto. Toto pulls the lever. Milo breaks the wall.<br>Solo · Arrows move and jump · ↓ Action · Space Switch<br>Two players · Toto A D W S · Milo ← → ↑ ↓</span><small>Terrain and lever: Emerald Ruins by dotplays, adapted for Jungle Courtyard.</small><button class=green onclick="resume()">Play</button>')}
function pauseGame(){
 if(mode==='win')return
 if(mode!=='play'){resume();return}
 show('pause','<h1>Milo & Toto</h1><span>Jungle Courtyard　·　Best '+best+' / 3 ★</span><button class=green onclick="resume()">Resume</button><div><button onclick="duo=!duo;hud();resume()">'+(duo?'Switch to solo':'Two players · Keyboard')+'</button><button onclick="muted=!muted;this.textContent=muted?\'Sound off\':\'Sound on\'">'+(muted?'Sound off':'Sound on')+'</button><button onclick="document.documentElement.requestFullscreen?.()">Full screen</button></div><div><button onclick="help()">Controls</button><a href="sunlit.html">Level 2 · Sunlit Ruins</a></div>')
}
function finish(){
 const n=stars.filter(s=>s[2]).length;best=Math.max(n,best);try{localStorage.courtyardBest=best}catch{}
 show('win','<h1>Treasure found!</h1><h1>'+'★'.repeat(n)+'☆'.repeat(3-n)+'</h1><span>'+(n===3?'All three sun stars found!':'Find all three sun stars for a perfect run.')+'</span><div><button onclick="resetRoom()">Play again</button><a class="green" href="sunlit.html">Level 2 · Sunlit Ruins</a></div>')
}
const playKeys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','KeyE','Space'])
onkeydown=e=>{
 const button=e.target?.closest?.('button,a')
 if(mode==='play'&&!button&&playKeys.has(e.code))e.preventDefault()
 if(e.repeat)return
 if(e.code==='Escape'){pauseGame();return}
 if(e.code==='KeyR'){resetRoom();return}
 if(mode!=='play'||button)return
 if(e.code==='Space'){change();return}
 keys[e.code]=true
}
onkeyup=e=>keys[e.code]=false
onblur=()=>{keys={};lastActs=[false,false]}
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys={};lastActs=[false,false]}})
for(const b of document.querySelectorAll('[data-key]')){
 const release=()=>{b.classList.remove('held');keys[b.dataset.key]=false}
 b.onpointerdown=e=>{e.preventDefault();b.classList.add('held');b.setPointerCapture(e.pointerId);keys[b.dataset.key]=true}
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=release
}
for(const b of document.querySelectorAll('header button,nav button')){
 b.addEventListener('click',()=>{if(mode==='play')$('canvas').focus({preventScroll:true})})
}
$('canvas').onpointerdown=e=>{if(duo||carry)return;let b=e.target.getBoundingClientRect();let p=heroes[1-active];if(Math.abs(((e.clientX-b.x)*1600/b.width-offsetX)/zoom-p.x)<68&&Math.abs(((e.clientY-b.y)*900/b.height-offsetY)/zoom-p.y+p.h/2)<75)change()}
function sparks(x,y,color='#ffdf64',count=15){
 for(let i=0;i<count;i++)particles.push({x,y,color,vx:Math.random()*7-3.5,vy:-Math.random()*6,life:30})
}
function tick(){
 if(mode!=='play')return
 clock++
 if(flights.some(f=>clock-f.time>=38)){flights=flights.filter(f=>clock-f.time<38);hud();sound(1175,.13)}
 particles=particles.filter(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=.23;return --p.life>0})
 if(celebrate){
 celebrate++
 if(celebrate===33||celebrate===43)sound(celebrate===33?660:880,.18)
 if(celebrate===52){sparks(1435,373,'#fff48a',55);[523,659,784,1047].forEach((f,i)=>sound(f,.5,i*.12))}
 if(celebrate>156)finish();return
 }

 const [small,big]=heroes
 const action=!!(keys.ArrowDown||keys.KeyE||keys.KeyS)
 const held=duo?[!!keys.KeyS,!!keys.ArrowDown]:[active===0&&action,active===1&&action]
 const fired=held.map((btn,i)=>btn&&!lastActs[i]&&(!lastActs.some(Boolean)||duo))
 lastActs=held
 if(fired[0]&&!lever&&thrown&&small.ground&&small.y===490&&Math.abs(small.x-PUMP)<84){
  lever=true;thrownAt=clock;small.pull=20;small.face=small.x<PUMP?1:-1;sound(492);sound(740,.3,.15);sparks(PUMP,433)
 }
 if(fired[1]){
  if(lever&&clock-thrownAt>=BRIDGE&&!power&&big.y===490&&big.ground&&WALL-big.x<119){
   power=true;wallAt=clock;big.face=1;sparks(WALL,380,'#ffd38a',45);sound(105,.35);sound(75,.3,.12)
  }else if(carry){
   if(big.x<480){inform('Move right to the gold throw marker.')}
   else {carry=false;thrown=true;small.flight={x:big.x,start:clock};big.release=16;active=0;big.face=1;switched=clock;hud();sound(690)}
  }else if(paired()&&!lever&&!small.flight&&small.x>=345&&small.x<600&&big.y===490&&small.y===490&&big.ground&&small.ground&&Math.abs(big.x-small.x)<100){
   carry=true;active=1;big.onHead=small.onHead=false;big.face=1;switched=clock;hud();sound(340)
  }
 }
 const before=heroes.map(p=>({...p}))
 heroes.forEach((p,i)=>{
 let other=before[1-i]
 if(p.pull)p.pull--
 if(p.release)p.release--
 if(!i&&carry)return
 if(p.flight){
 let u=clamp01((clock-p.flight.start)/54)
 p.x=p.flight.x+(1050-p.flight.x)*u;p.y=378+112*u-212*4*u*(1-u);p.face=1;p.ground=false;p.v=112-848*(1-2*u)
 if(!stars[1][2]&&Math.abs(p.x-800)<38){collect(stars[1],1,false);sparks(800,218);hud();sound(880)}
 if(u<1)return
 p.flight=null;p.v=0;p.land=6;p.impact=1;p.ground=true;sparks(p.x,490)
 }
 let controlled=duo||active===i,wasd=duo&&!i
 let d=controlled?Number(!!keys[wasd?'KeyD':'ArrowRight'])-Number(!!keys[wasd?'KeyA':'ArrowLeft']):0
 let up=controlled&&keys[wasd?'KeyW':'ArrowUp']
 if(!duo&&controlled){d=d||Number(!!keys.KeyD)-Number(!!keys.KeyA);up=up||keys.KeyW}
 let jump=up&&!p.held;p.held=!!up;p.land=Math.max(0,p.land-1)
 if(p.ground)p.coyote=5;else p.coyote--
 if(jump&&p.coyote>0&&!carry){
 if(!d&&p.y===other.y&&Math.abs(p.x-other.x)<62)p.x=other.x
 p.v=i?-15.5:-16.8;p.ground=false;p.coyote=0;p.onHead=false;sound(i?320:510);sparks(p.x,p.y,'#ffdf95',4)
 }
 if(d)p.face=d
 let x=Math.max(-margin+p.r,Math.min(1600+margin-p.r,p.x+d*(i?4.55:5.35)))
 if(carry)x=Math.max(393,Math.min(569,x))
 if(!power)x=Math.min(x,WALL-52-p.r)
 if(!lever&&i&&p.x<600&&p.y<=510&&x>579)x=579
 p.move=x!==p.x;p.x=x
 if(p.move&&p.ground){let prev=Math.floor(p.walk/3);p.walk+=i?.205:.245;if(Math.floor(p.walk/3)!==prev)sparks(x,p.y,'#ffe6a3',3)}
 const old=p.y;p.v+=.75;p.y+=p.v;p.ground=false;p.onHead=false
 let surfaces=floors()
 if(other.ground&&!other.onHead&&!carry&&!other.flight)surfaces.push([other.x-16,other.y-other.h,32,0])
 let top=Infinity
 for(let [l,y,w,h] of surfaces){
 if(x<l-10||x>l+w+10||old>y||p.y<y||p.v<0||y>=top)continue
 top=y;p.onHead=h===0
 }
 if(top<Infinity){
 if(p.v>7){p.land=6;p.impact=Math.min(1,p.v/17);sparks(x,top,'#ffd678',6)}
 p.y=top;p.v=0;p.ground=true
 }
 if(p.y>735){
 sparks(x,735,'#ff7643');sound(114);p.x=paired()?(i?445:505):(i?191:242);p.y=paired()?490:705;p.v=0;p.ground=true;p.onHead=false
 if(!i&&!lever)thrown=false
 inform('Spikes! Try again from the ledge')
 return
 }
 let k=treasures[i]
 if(!k[2]&&Math.abs(x-k[0])<p.r+24&&Math.abs(p.y-p.h/2-k[1])<p.h/2+15){
 collect(k,i,true);if(paired()){readyAt=clock;sparks(238,603);sound(415)}hud();sparks(k[0],k[1],i?'#ffb942':'#67ffb6',24);sound(740);sound(988,.3,.12)
 }
 for(let a of stars)if((a!==stars[0]||paired())&&(a!==stars[2]||power)&&!a[2]&&Math.abs(x-a[0])<p.r+18&&Math.abs(p.y-p.h*.5-a[1])<p.h*.5+13){collect(a,stars.indexOf(a),false);hud();sparks(...a.slice(0,2));sound(880);sound(1320,.21,.09)}
 })

 if(carry)Object.assign(small,{x:big.x,y:big.y-107,v:0,ground:false,face:1})
 let msg=hint();if(bar.textContent!==msg)bar.textContent=msg
 if(lever&&power&&treasures.every(k=>k[2])&&heroes.every(p=>p.ground&&p.y===490&&Math.abs(p.x-CHEST)<83)){celebrate=1;hud();heroes.forEach((p,i)=>{p.from=p.x;p.face=i?-1:1});sound(392)}
}
function pic(id,x,y,w,h,flip=1,rect){
 let im=assets[id];if(!im?.naturalWidth)return
 const src=rect||[0,0,im.naturalWidth,im.naturalHeight]
 const scale=Math.min(w/src[2],h/src[3])
 const width=src[2]*scale,height=src[3]*scale
 ctx.save();ctx.translate(x,y);ctx.scale(flip,1)
 ctx.drawImage(im,...src,-width/2,-height,width,height);ctx.restore()
}
function halo(x,y,r,col){let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)}
function label(s,x,y,size,color='#ffefb9'){ctx.font='900 '+size+'px system-ui';ctx.textAlign='center';ctx.lineJoin='round';ctx.lineWidth=6;ctx.strokeStyle='#321c10';ctx.strokeText(s,x,y);ctx.fillStyle=color;ctx.fillText(s,x,y)}
function line(x,y,X,Y,color,w){ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=w;ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke()}
function ring(x,y,elapsed,radius){
 if(elapsed<0||elapsed>=26)return
 let u=elapsed/26;ctx.save();ctx.globalAlpha=1-u;ctx.strokeStyle='#fff5a0';ctx.lineWidth=4*(1-u);ctx.beginPath();ctx.arc(x,y,10+radius*u,0,7);ctx.stroke();ctx.restore()
}
// The visual stonework is independent of collision surfaces.
const capRows=[[23,73,2125,104],[23,252,2125,105],[23,429,2125,111],[23,624,2125,54]]
function cap(left,top,width,variant,height=49){
 const im=assets['courtyard-caps']
 const [sx,sy,sw,sh]=capRows[variant]
 if(im.naturalWidth){
  const crop=Math.min(sw,Math.round(width*sh/height))
  const off=Math.floor((sw-crop)*(.2+variant*.14))
  ctx.drawImage(im,sx+off,sy,crop,sh,left,top-7,width,height)
 }else{ctx.fillStyle=variant===3?'#a66e31':'#537233';ctx.fillRect(left,top,width,12)}
}
function fixtureLever(t){
 const x=PUMP,y=490
 const hot=!lever&&thrown&&heroes[0].ground&&Math.abs(heroes[0].x-x)<103
 if(hot||lever)halo(x,y-36,hot?54+6*Math.sin(t*6):45,lever?'#ffe18582':'#ffd85778')
 // Both authored states share a bottom-centre anchor. Changing state cannot move the base.
 pic(lever?'lever-on':'lever-off',x,y+1,76,66)
 if(hot)label(touch?'✦':duo?'S':'↓',x,y-77,21,'#fff0a0')
 ring(x,y-22,clock-thrownAt,55)
}
function draw(){
 let t=clock/60,c=ctx;c.clearRect(0,0,1600,900);c.fillStyle='#012c3730';c.fillRect(0,0,1600,900)
 for(let i=0;i<43;i++){let x=(i*137+t*12)%1600,y=100+(i*337)%670+Math.sin(t+i)*16;halo(x,y,6,'#ffed7e9a');c.fillStyle='#fffbb7';c.fillRect(x,y,2,2)}
 c.save();c.setTransform(zoom,0,0,zoom,offsetX,offsetY)
 terrain.forEach(([x,y,w,h],i)=>{
  const wall=assets['emerald'+i]
  if(wall.naturalWidth)c.drawImage(wall,x,y-3,w,h+3)
  else {c.fillStyle='#615b43';c.fillRect(x,y,w,h)}
 })
 for(let x of [1100,1620]){
 halo(x,648,110+6*Math.sin(t*9+x),'#ff9223b2');pic('torch',x,700,40,92)
 }
 if(assets['pit-wall'].naturalWidth)c.drawImage(assets['pit-wall'],600,778,400,212)
 const spikes=assets.spikes
 if(spikes.naturalWidth){
  for(let j=0;j<4;j++)c.drawImage(spikes,600+j*100,730,100,58)
 }else for(let j=0;j<3;j++)pic('pit',667+j*133,786,134,57,1,[804,339,922,377])
 if(paired()){cap(166,594,150,3,28);ring(241,598,clock-readyAt,75)}
 if(lever){
 let q=ease((clock-thrownAt)/36)
 c.save();c.beginPath();c.rect(1000-400*q,482,401*q,48);c.clip()
 cap(600,490,400,3,30);c.restore()
 }
 if(!power){
 for(let j=0;j<2;j++)pic('pit',WALL,492-j*103,108,108,1,[61,111,608,615])
 if(lever&&heroes[1].x>1125)label(touch?'✦':'↓',WALL,261+5*Math.sin(4*t),23,'#ffe760')
 }else{
 let q=(clock-wallAt)/37
 if(q<1)for(let j=0;j<16;j++){c.save();c.globalAlpha=1-q;c.translate(1260+Math.sin(j*22.3)*q*185,320+j%4*40-325*q*(1-q)+165*q*q);c.rotate(q*j);pic('pit',0,0,25,25,1,[90+j%5*90,134+j%4*110,95,95]);c.restore()}
 }
 if(!lever&&paired()&&heroes[0].x<1000){
 routeEdge(c,491,486,83);routeSign(c,carry?'THROW TO TOTO’S LEDGE':'THROW MARKER',532,468,'#ffe27e',true);
 c.save();c.globalAlpha=.85;line(491,488,585,488,'#ffdb54',6);c.restore()
 if(carry){
 for(let j=1;j<22;j++){let q=j/22;halo(heroes[1].x+(1050-heroes[1].x)*q,336+112*q-848*q*(1-q),6,'#fff995');sparkle(heroes[1].x+(1050-heroes[1].x)*q,336+112*q-848*q*(1-q),4,'#ffed9d')}
 }}
 const ready=treasures.every(k=>k[2])&&lever&&power
 treasures.forEach(([x,y,taken],i)=>{
 if(!taken){
 let bob=5*Math.sin(t*3+i)
 halo(x,y,63,i?'#ffa124cc':'#46ff9fcc')
 pic('r'+(6+i),x,y+19+bob,69,41)
 label(i?'Milo':'Toto',x,y-35+bob,18,i?'#ffcc65':'#97ffae')
 }})
 if(ready)halo(1435,414,celebrate?193:125+9*Math.sin(t*4),'#ffb32bbb')
 let opening=ease((celebrate-47)/10)
 if(celebrate>50){
 let radius=174*ease((celebrate-50)/16)
 c.save();c.translate(1435,418);c.rotate(t*.5)
 for(let j=0;j<14;j++){c.rotate(Math.PI/7);c.fillStyle='#ffdf542b';c.beginPath();c.moveTo(0,0);c.lineTo(-14,-radius);c.lineTo(14,-radius);c.fill()}
 c.restore()
 }
 const shake=celebrate>33&&celebrate<52?Math.sin(celebrate*1.8)*3:0
 pic(opening>.45?'r1':'r0',1435+shake,493,158,134+opening*26)
 if(celebrate<51)treasures.forEach((k,i)=>{
 c.save();if(!k[2])c.globalAlpha=.36
 let unlock=ease((celebrate-8-i*10)/25)
 c.translate(1405+60*i,330+117*unlock);c.rotate(unlock*Math.PI/2)
 pic('r'+(6+i),0,14,48,28);c.restore()
 if(celebrate)ring(1405+60*i,447,celebrate-33-i*10,34)
 })
 if(celebrate)for(let j=0;j<22;j++){
 let q=(celebrate-51-j*2)/61
 if(q<0||q>1)continue
 let x=1435+Math.sin(j*51)*155*q,y=395-(590+140*Math.sin(j))*q*(1-q)+q*70
 halo(x,y,16,'#ffd645bd');c.fillStyle='#ffe569';c.beginPath();c.ellipse(x,y,2+5*Math.abs(Math.cos(q*17)),8,0,0,7);c.fill()
 }
 fixtureLever(t)
 if(!lever&&thrown&&heroes[0].x>=1000){routeSign(c,'BRIDGE LEVER',1100,405,'#9aefac',true);routeEdge(c,1047,487,97,'#98efac')}
 if(!paired()){routeEdge(c,-11,487,125,'#ffce75');routeEdge(c,377,487,174,'#aef5a4')}
 if(lever&&!power){routeSign(c,'CRACKED WALL',WALL,257,'#ffd18b',true)}
 stars.forEach(([x,y,taken],i)=>{if((i!==0||paired())&&(i!==2||power)&&!taken){let a=y+6*Math.sin(3*t+x);halo(x,a,54,'#ffd027b0');pic('r2',x,a+23,49,46)}})
 for(let i of [1-active,active]){
 let p=heroes[i],f=i*12,h=p.h,flip=p.face,angle=0,dx=0,dy=0,sheet='actors'
 if(celebrate){
 dx=((i?1563:1312)-p.from)*ease(celebrate/26)+p.from-p.x
 if(celebrate<26){f+=Math.floor(celebrate/4)%6;flip=i?1:-1}
 else if(celebrate>50)f+=i?11:10
 else if(celebrate>41)f+=6
 let hop=celebrate<51?0:Math.max(0,Math.sin((celebrate-51-i*5)*.15))
 dy=-hop*(i?17:27);angle=.055*Math.sin(celebrate*.18)
 }else if(carry){f=i?23:11;dy=2*Math.sin(t*7);flip=1}
 else if(p.release||i&&power&&clock-wallAt<17){f=21;angle=.08}
 else if(!p.ground){
 f+=p.v<0?7:8;angle=flip*Math.max(-.14,Math.min(.14,p.v*.009))
 }else if(p.pull&&!p.move){f=9;flip=p.x>PUMP?-1:1;h*=.93}
 else if(heroes[1-i].onHead){f+=6;h*=.99}
 else if(p.land){
 let squash=Math.sin(Math.PI*(7-p.land)/7)
 f+=6;h*=1-.12*squash*p.impact;angle=flip*.055*squash
 }else if(p.move){
 f+=Math.floor(p.walk)%6;dy=-(i?3:5)*Math.pow(Math.sin(p.walk*Math.PI/3),2)
 angle=flip*(.035+.025*Math.cos(p.walk*Math.PI/3))
 }else if(p.brake){angle=-flip*.09*Math.sin(p.brake*Math.PI/9)}
 else{let breath=Math.sin(t*(i?2.6:3.3)+i);h+=breath*1.8;angle=breath*.012}
 dx+=p.turn||0
 if(!p.ground&&!p.climb){
 const floor=Math.min(...floors().filter(([x,y,w])=>p.x>=x&&p.x<=x+w&&y>=p.y).map(r=>r[1]))
 const opacity=clamp01(1-(floor-p.y)/245)
 if(opacity){c.save();c.globalAlpha=.42*opacity;c.fillStyle='#271b0c';c.beginPath();c.ellipse(p.x,floor,30*opacity+5,4,0,0,7);c.fill();c.restore()}
 }
 if(p.ground&&!p.climb){c.fillStyle='#1f160f70';c.beginPath();c.ellipse(p.x+dx,p.y,35+dy*.4,5,0,0,7);c.fill()}
 if(!paired()&&p.y===705&&Math.abs(heroes[0].x-heroes[1].x)>46&&!p.onHead&&!heroes[1-i].onHead)label(i?'Milo':'Toto',p.x+(i?-13:13),p.y-h-38,17,i?'#ffcb59':'#abff66')
 if(i===active&&!duo)ring(p.x,p.y-h/2,clock-switched,h*.68)
 let rect=frames[f]
 c.save();c.translate(p.x+dx,p.y+2+dy);c.rotate(angle)
 pic(sheet,0,0,h*rect[2]/rect[3],h,flip,rect);c.restore()
 if(!celebrate&&!carry&&(duo||i===active))label(duo?i?'P2':'P1':'▼',p.x,p.y-h-10+Math.sin(t*5)*3,21,i?'#ffe053':'#abff66')
 }
 for(let a of particles){c.globalAlpha=a.life/30;c.fillStyle=a.color;c.fillRect(a.x,a.y,5,5)}c.globalAlpha=1
 c.restore()
 pickups()
 if(!touch)label(duo?'Toto   W A S D       •       Milo   ↑ ← ↓ →':'← →  Move    ↑ Jump    ↓ Act    Space Swap',249,861,16)
}
let prev=0,acc=0
function loop(time){acc+=Math.min(time-prev,85);prev=time;while(acc>=1000/60){tick();acc-=1000/60}draw();requestAnimationFrame(loop)}
resetRoom();requestAnimationFrame(loop)
