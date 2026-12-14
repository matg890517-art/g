'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const canvas = $('canvas'), c = canvas.getContext('2d'), modal = $('aside'), hint = $('section');
  const W = 1600, H = 900, floor = 760, balcony = 520, lip = 778, tunnel = [365, 614, 674];
  const gong = {x: 920, y: 635}, pad = {x: 816, y: floor}, chest = {x: 1471, y: floor};
  const cage = {x: 392, top: 357, bottom: balcony}, door = {x: 1239, top: 563, bottom: floor};
  const touch = navigator.maxTouchPoints > 0, assets = {};
  const files = {actors:'actors.webp', wall:'emerald/terrain-0.webp', terrace:'emerald/terrain-1.webp',
    base:'emerald/pit-wall.webp', cube:'r3.webp', target:'r4.webp', lit:'r5.webp', star:'r2.webp',
    shut:'r0.webp', open:'r1.webp', toto:'sprites/monkey.webp', milo:'sprites/gorilla.webp',
    plateUp:'emerald/plate-up.webp', plateDown:'emerald/plate-down.webp'};
  for (const [id,url] of Object.entries(files)) { assets[id] = new Image(); assets[id].src = url; }
  $('footer').hidden = !touch;
  let P, box, gems, selected, duo = false, play = 'room', ticks, keys, actions, shot, effects, soundOn = true, audio;
  let gongAt, plateAt, completeAt, rumbleAt, puffAt, note, until;
  const get = (n) => {try{return localStorage.getItem(n)}catch{return null}};
  const put = (n,v) => {try{localStorage.setItem(n,v)}catch{}};
  const art = (id,x,y,w,h,flip=1,frame) => {
    const im=assets[id]; if (!im?.naturalWidth) return;
    const src=frame||[0,0,im.naturalWidth,im.naturalHeight], z=Math.min(w/src[2],h/src[3]);
    c.save();c.translate(x,y);c.scale(flip,1);
    c.drawImage(im,...src,-src[2]*z/2,-src[3]*z,src[2]*z,src[3]*z);c.restore();
  };
  const stamp = (id,x,y,w,h) => {
    const im=assets[id];
    if(im?.naturalWidth)c.drawImage(im,x,y,w,h);
    else{c.fillStyle='#635d46';c.fillRect(x,y,w,h)}
  };
  const clamp=(n,l=0,h=1)=>Math.max(l,Math.min(n,h)), eased=n=>{let t=clamp(n);return t*t*(3-2*t)};
  function sfx(freq,seconds=.17,delay=0) {
    if(!audio||!soundOn)return;
    const osc=audio.createOscillator(), gain=audio.createGain(), t=audio.currentTime+delay;
    osc.type='triangle';osc.frequency.value=freq;gain.gain.setValueAtTime(.075,t);gain.gain.exponentialRampToValueAtTime(.001,t+seconds);
    osc.connect(gain).connect(audio.destination);osc.start(t);osc.stop(t+seconds);
  }
  function wake(){if(window.AudioContext){audio??=new AudioContext();audio.resume()}}
  addEventListener('pointerdown',wake,{once:true});addEventListener('keydown',wake,{once:true});
  function announce(s){note=s;until=ticks+100}
  function activeAction(i){return touch&&!duo?'✦':duo&&!i?'S':'↓'}
  const person=(x,y,h,r)=>({x,y,h,r,v:0,on:true,face:1,gait:0,held:false,move:false,land:0,low:false,onHead:false});
  function reset(){
    P=[person(185,floor,74,22),person(166,balcony,103,31)];box={x:500,y:balcony,v:0,stacked:true,locked:false};
    gems=[{x:535,y:728,color:'#ff7775',filter:'hue-rotate(317deg)'},{x:716,y:470,color:'#78dcff',filter:'hue-rotate(155deg)'},{x:1396,y:624,color:'#ff99d9',filter:'hue-rotate(285deg)'}];
    selected=0;ticks=0;gongAt=plateAt=completeAt=rumbleAt=puffAt=-1000;shot=null;effects=[];until=0;
    resume();hud();
  }
  function resume(){play='room';keys={};actions=[false,false];modal.hidden=true;canvas.focus({preventScroll:true})}
  function modalView(mode,html){play=mode;keys={};actions=[false,false];modal.innerHTML=html;modal.hidden=false}
  function hud(){
    $('article').querySelectorAll('img').forEach((el,i)=>el.classList.toggle('on',!!gems[i].got));
    $('#signals').querySelectorAll('span').forEach((el,i)=>el.classList.toggle('lit',i===0?gongAt>=0:plateAt>=0));
    if($('#swap').dataset.hero!==String(duo?2:selected)){
      $('#swap').dataset.hero=String(duo?2:selected);
      $('#swap').innerHTML=duo?'P1 + P2':'<img alt="" src="'+files[selected?'milo':'toto']+'">'+(selected?'Milo':'Toto')+' ⇄';
    }
    let msg;
    if(completeAt>=0) msg='The Sunlit Ruins treasure is yours!';
    else if(ticks<until) msg=note;
    else if(gongAt<0) {
      if(shot)msg='Watch the hanging target.';
      else if(duo||!selected)msg=P[0].x<638?'Toto: follow the low tunnel to the coconut basket.':'Toto: face the hanging target and press '+activeAction(0)+' to throw.';
      else msg='Milo: the upper gate is linked to Toto’s hanging target.';
    }else if(plateAt<0) msg=box.stacked?'Milo: walk into the stone cube to push it over the balcony edge.':'The stone cube is dropping onto the floor plate.';
    else msg='Both heroes: meet at the treasure chest.';
    if(hint.textContent!==msg)hint.textContent=msg;
  }
  function pause(){
    if(play==='win')return;
    if(play!=='room'){resume();return}
    modalView('pause','<h1>Sunlit Ruins</h1><button class="green" data-cmd="resume">Resume</button><div><button data-cmd="duo">'+(duo?'Switch to solo':'Two players · Keyboard')+'</button><button data-cmd="sound">Sound '+(soundOn?'on':'off')+'</button><button data-cmd="help">Controls</button></div><a href="index.html">Level 1 · Jungle Courtyard</a>');
  }
  function help(){
    modalView('help','<h1>Sunlit Ruins</h1><b>Toto fits through the low tunnel. Throw a coconut at the hanging target.<br>Milo pushes the stone cube onto the floor plate. Meet at the chest.</b><span>Solo: ← → move · ↑ jump · ↓ action · Space swap<br>Two players: Toto A D W S · Milo ← → ↑ ↓ · R restart</span><button class="green" data-cmd="resume">Play</button>');
  }
  function win(){
    const n=gems.filter(g=>g.got).length;
    put('miloSunlitBest',Math.max(n,Number(get('miloSunlitBest'))||0));
    modalView('win','<h1>Sunlit treasure found!</h1><h1>'+'★'.repeat(n)+'☆'.repeat(3-n)+'</h1><span>'+(n===3?'All three gems found!':'Find the three hidden gems for a perfect run.')+'</span><div><button class="green" data-cmd="reset">Play again</button><a class="green" href="chapter-room.html?room=3">Level 3 · Sunken Terrace</a></div>');
  }
  function swap(){if(duo){pause();return}if(play==='room'&&completeAt<0){selected=1-selected;hud();sfx(540)}}
  function command(name){
    if(name==='resume')resume();else if(name==='restart'||name==='reset')reset();else if(name==='help')help();
    else if(name==='pause')pause();else if(name==='swap')swap();else if(name==='duo'){duo=!duo;resume();hud()}
    else if(name==='sound'){soundOn=!soundOn;resume();pause()}
    if(play==='room')canvas.focus({preventScroll:true});
  }
  document.querySelector('main').addEventListener('click',e=>{const b=e.target.closest('[data-cmd]');if(b)command(b.dataset.cmd)});
  const controls=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','Space','KeyE']);
  addEventListener('keydown',e=>{
    if(e.code==='Escape'){if(!e.repeat)pause();return}if(e.code==='KeyR'){if(!e.repeat)reset();return}
    if(play!=='room'||e.target?.closest?.('button,a'))return;
    if(controls.has(e.code))e.preventDefault();if(e.repeat)return;
    if(e.code==='Space'){swap();return}keys[e.code]=true;
  });
  addEventListener('keyup',e=>{keys[e.code]=false});
  addEventListener('blur',()=>{keys={};actions=[false,false]});
  for(const b of document.querySelectorAll('[data-key]')){
    const off=()=>{keys[b.dataset.key]=false;b.classList.remove('held')};
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('held');keys[b.dataset.key]=true};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=off;
  }
  function burst(x,y,color,n=16){for(let j=0;j<n;j++)effects.push({x,y,color,vx:(Math.random()-.5)*7,vy:-2-Math.random()*6,life:25+Math.random()*15})}
  function wallX(p,x,wall){
    if(p.y<=wall.top||p.y-p.h>=wall.bottom)return x;
    if(p.x<wall.x&&x>wall.x-15-p.r)return wall.x-15-p.r;
    if(p.x>wall.x&&x<wall.x+15+p.r)return wall.x+15+p.r;
    return x;
  }
  function tryThrow(){
    const p=P[0];if(shot||gongAt>=0)return;
    if(p.x<648||p.x>835||p.y<floor-20){announce('Find the coconut basket at the tunnel exit.');return}
    if(p.face<0){announce('Face the hanging target, then throw.');return}
    const x=p.x+26,y=p.y-47;
    shot={x,y,x0:x,y0:y,t:0,span:33};puffAt=ticks;sfx(380,.12);
  }
  function step(){
    if(play!=='room')return;ticks++;
    effects=effects.filter(f=>{f.x+=f.vx;f.y+=f.vy;f.vy+=.28;return --f.life>0});
    if(completeAt>=0){
      if(ticks-completeAt===25){burst(chest.x,chest.y-75,'#ffd965',43);[523,659,784,1047].forEach((f,i)=>sfx(f,.37,.09*i))}
      if(ticks-completeAt>114)win();return;
    }
    const down=duo?[!!keys.KeyS,!!keys.ArrowDown]:[selected===0&&!!(keys.ArrowDown||keys.KeyS||keys.KeyE),selected===1&&!!(keys.ArrowDown||keys.KeyS||keys.KeyE)];
    if(down[0]&&!actions[0])tryThrow();
    actions=down;
    if(shot){
      const t=++shot.t/shot.span;
      shot.x=shot.x0+(gong.x-shot.x0)*t;shot.y=shot.y0+(gong.y-shot.y0)*t-52*4*t*(1-t);
      if(t>=1){gongAt=ticks;shot=null;burst(gong.x,gong.y,'#a9ffc3',29);sfx(590);sfx(890,.31,.09)}
    }
    if(!box.stacked&&!box.locked){
      box.v+=.82;box.y+=box.v;box.x+=(pad.x-box.x)*.13;
      if(box.y>=floor){box.x=pad.x;box.y=floor;box.v=0;box.locked=true;plateAt=ticks;rumbleAt=ticks;burst(box.x,floor,'#ffc981',26);sfx(96,.37);sfx(540,.21,.13)}
    }
    const old=P.map(p=>({...p}));
    for(let i=0;i<2;i++){
      const p=P[i], other=old[1-i], live=duo||selected===i, wasd=duo&&i===0;
      const dir=live?(Number(!!keys[wasd?'KeyD':'ArrowRight'])-Number(!!keys[wasd?'KeyA':'ArrowLeft'])||(!duo?Number(!!keys.KeyD)-Number(!!keys.KeyA):0)):0;
      const up=live&&(keys[wasd?'KeyW':'ArrowUp']||(!duo&&keys.KeyW));
      const low=i===0&&p.y>floor-26&&p.x>tunnel[0]-25&&p.x<tunnel[1]+25;
      if(dir)p.face=dir;
      if(up&&!p.held&&p.on&&!low){p.v=i?-15.4:-16.5;p.on=false;p.onHead=false;sfx(i?301:428,.11)}
      p.held=!!up;p.low=low;p.land=Math.max(0,p.land-1);
      let x=clamp(p.x+dir*(low?3.65:i?4.4:5.3),p.r,W-p.r);
      // Milo is physically too tall under the stone lintel, Toto can run through.
      if(i===1&&p.y>balcony+75){
        if(p.x>=tunnel[1]&&x<tunnel[1]+p.r)x=tunnel[1]+p.r;
        if(p.x<=tunnel[0]&&x>tunnel[0]-p.r)x=tunnel[0]-p.r;
      }
      if(ticks-gongAt<31||gongAt<0)x=wallX(p,x,cage);
      if(ticks-plateAt<30||plateAt<0)x=wallX(p,x,door);
      const cubeSide=p.y>box.y-80&&p.y-p.h<box.y&&Math.abs(p.x-box.x)>28;
      if(cubeSide&&x>p.x&&p.x<box.x&&x>box.x-40-p.r){
        if(i===1&&gongAt>=0&&ticks-gongAt>=31&&p.on&&p.y===balcony&&box.stacked){
          box.x+=2.8;x=box.x-40-p.r;
          if(box.x>=lip){box.stacked=false;box.v=0;rumbleAt=ticks;sfx(150,.23)}
          else if(ticks%16===0){burst(box.x-30,balcony,'#cab17d',3);sfx(115,.09)}
        }else x=Math.min(x,box.x-40-p.r);
      }else if(cubeSide&&x<p.x&&p.x>box.x&&x<box.x+40+p.r)x=Math.max(x,box.x+40+p.r);
      p.move=Math.abs(x-p.x)>.02;p.x=x;
      if(p.move&&p.on)p.gait+=low?.16:i?.18:.23;
      const py=p.y;p.v+=.76;p.y+=p.v;p.on=false;p.onHead=false;
      let tops=[[0,W,floor],[0,lip,balcony]];
      if(box.stacked||box.locked)tops.push([box.x-35,box.x+35,box.y-79]);
      if(other.on&&!other.onHead&&!low)tops.push([other.x-18,other.x+18,other.y-(other.low?46:other.h),1]);
      let hit=null;
      for(const t of tops){
        if(p.x<t[0]||p.x>t[1]||py>t[2]||p.y<t[2]||p.v<0)continue;
        if(!hit||t[2]<hit[2])hit=t;
      }
      if(hit){if(p.v>6){p.land=6;burst(p.x,hit[2],'#f9d99a',4)}p.y=hit[2];p.v=0;p.on=true;p.onHead=!!hit[3]}
      for(const g of gems){
        if(!g.got&&Math.abs(p.x-g.x)<p.r+20&&g.y>p.y-(p.low?46:p.h)-12&&g.y<p.y+15){
          g.got=true;burst(g.x,g.y,g.color,19);sfx(880,.20);sfx(1210,.19,.08);
        }
      }
    }
    if(plateAt>=0&&P.every(p=>p.y===floor&&Math.abs(p.x-chest.x)<73)){completeAt=ticks;sfx(410)}
    hud();
  }
  function glow(x,y,r,col){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}
  function text(s,x,y,px=23,col='#fff0bd'){
    c.font='900 '+px+'px system-ui';c.textAlign='center';c.strokeStyle='#26190e';c.lineWidth=5;c.lineJoin='round';c.strokeText(s,x,y);c.fillStyle=col;c.fillText(s,x,y);
  }
  function pathLine(x,y,X,Y,color,w){c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
  function drawGate(g,when){
    const lift=when<0?0:eased((ticks-when)/31)*(g.bottom-g.top+21), width=48;
    c.save();c.beginPath();c.rect(g.x-45,g.top-16,90,g.bottom-g.top+17);c.clip();
    for(let j=-2;j<=2;j++){
      const x=g.x+j*9;
      const metal=c.createLinearGradient(x-4,0,x+4,0);metal.addColorStop(0,'#252a29');metal.addColorStop(.53,'#b7a584');metal.addColorStop(1,'#514931');
      c.fillStyle=metal;c.fillRect(x-4,g.top-lift,7,g.bottom-g.top);
    }
    c.fillStyle='#322d23';c.fillRect(g.x-width/2,g.top+9-lift,width,10);c.fillRect(g.x-width/2,g.bottom-13-lift,width,9);
    c.restore();c.fillStyle='#57503d';c.fillRect(g.x-32,g.top-18,64,14);
    glow(g.x,g.top-11,24,when<0?'#e1a14c82':'#85ff9d82');c.fillStyle=when<0?'#f0b865':'#9de9a7';c.fillRect(g.x-4,g.top-15,8,8);
  }
  function coconut(d,x,y,r){
    const brown=c.createRadialGradient(x-r*.25,y-r*.28,1,x,y,r);brown.addColorStop(0,'#e4a15b');brown.addColorStop(.8,'#945423');brown.addColorStop(1,'#482a1b');
    c.save();c.translate(x,y);c.rotate(d);c.translate(-x,-y);c.beginPath();c.ellipse(x,y,r,r*.83,0,0,Math.PI*2);c.fillStyle=brown;c.fill();c.strokeStyle='#3b2716';c.lineWidth=2;c.stroke();
    c.fillStyle='#3b2317';for(let i=0;i<3;i++){c.beginPath();c.arc(x+r*.42+(i===1?2:0),y+(i-1)*r*.31,1.75,0,7);c.fill()}c.restore();
  }
  function paint(){
    c.clearRect(0,0,W,H);const t=ticks/60;
    const tint=c.createLinearGradient(0,0,0,H);tint.addColorStop(0,'#20341604');tint.addColorStop(.48,'#11332d12');tint.addColorStop(1,'#071d1cc7');c.fillStyle=tint;c.fillRect(0,0,W,H);
    // Four separate foreground elements: ground, balcony, lintel and the dark tunnel recess.
    c.fillStyle='#071c1b8e';c.fillRect(tunnel[0]-4,tunnel[2]-6,tunnel[1]-tunnel[0]+8,floor-tunnel[2]+7);
    stamp('wall',0,floor-3,806,172);stamp('wall',794,floor-3,806,172);
    const wall=assets.wall;
    if(wall.naturalWidth)c.drawImage(wall,0,0,wall.naturalWidth,82,0,balcony-3,lip,83);
    else stamp('terrace',0,balcony-3,lip,83);
    stamp('base',tunnel[0],595,tunnel[1]-tunnel[0],tunnel[2]-595);
    c.fillStyle='#091b188c';c.fillRect(tunnel[0],tunnel[2]-8,tunnel[1]-tunnel[0],8);
    pathLine(tunnel[0]+8,floor-7,tunnel[1]-8,floor-7,'#f6d58e5f',3);
    routeSign(c,'TOTO ONLY',tunnel[0]+93,floor-59,'#b7efad',true);
    routeEdge(c,tunnel[0]+9,floor-4,tunnel[1]-tunnel[0]-18,'#b7efad');
    for(const x of [tunnel[0],tunnel[1]])pathLine(x,tunnel[2],x,floor-4,'#a8cb9083',3);
    routeLine(c,[[cage.x,balcony-4],[cage.x,balcony+4],[gong.x+2,balcony+4],[gong.x+2,gong.y-37]],'#ffc46d',gongAt>=0);
    routeLine(c,[[pad.x+56,floor-11],[door.x,floor-11],[door.x,door.bottom-18]],'#b5ed94',plateAt>=0);
    drawGate(cage,gongAt);drawGate(door,plateAt);
    if(gongAt<0)routeSign(c,'1 · HANGING TARGET',gong.x,gong.y-54,'#ffc46d',true);
    if(gongAt>=0&&plateAt<0)routeSign(c,'2 · CUBE PLATE',pad.x,pad.y-49,'#b5ed94',true);
    // Shared colors reinforce the target → gate and plate → chest links.
    pathLine(gong.x,364,gong.x,gong.y-20,'#75553d',5);
    glow(gong.x,gong.y,49,gongAt<0?'#ffc25d93':'#a1ffb078');art(gongAt<0?'target':'lit',gong.x,gong.y+26,73,63);
    const lit=plateAt>=0;glow(pad.x,pad.y-5,57,lit?'#adff9c85':'#fbd5836a');
    if(!assets[lit?'plateDown':'plateUp'].naturalWidth){c.fillStyle=lit?'#8cd34f':'#c7a165';c.fillRect(pad.x-50,pad.y-8,100,8)}
    else stamp(lit?'plateDown':'plateUp',pad.x-53,pad.y-18,106,21);
    if(gongAt<0){
      for(let j=0;j<3;j++)coconut(-.22+j*.38,681+j*18,747-(j===1?8:0),10);
      pathLine(656,755,731,755,'#db9c53',6);pathLine(671,756,672,745,'#db9c53',4);pathLine(714,756,714,744,'#db9c53',4);
      if(P[0].x>=638&&P[0].x<=835&&!shot)text(activeAction(0),704,712,23,'#fff0a6');
    }
    if(shot){glow(shot.x,shot.y,21,'#e4a56770');coconut(shot.t*.3,shot.x,shot.y,11)}
    if(!box.stacked&&!box.locked)glow(box.x,box.y-19,46,'#dbab5466');
    art('cube',box.x,box.y+1,83,83);
    if(plateAt>=0)glow(chest.x,chest.y-61,completeAt>=0?151:99,'#ffbb4588');
    art(completeAt>=0&&ticks-completeAt>=25?'open':'shut',chest.x,chest.y+1,156,128);
    for(const g of gems)if(!g.got){
      const y=g.y+4*Math.sin(t*4+g.x);glow(g.x,y,37,g.color+'90');
      c.save();c.filter=g.filter;art('star',g.x,y+19,37,38);c.restore();
    }
    for(let i=1;i>=0;i--){
      const p=P[i],f=i*12;
      let frame=f, tall=p.h, dx=0,dy=0;
      if(completeAt>=0){frame=f+(ticks-completeAt>25?10:6);dy=-Math.max(0,Math.sin((ticks-completeAt-i*7)*.19))*12}
      else if(!i&&ticks-puffAt<17)frame=9;
      else if(p.low){frame=f+(p.move?Math.floor(p.gait)%6:6);tall=48}
      else if(!p.on)frame=f+(p.v<0?7:8);
      else if(i&&box.stacked&&Math.abs(box.x-p.x-71)<4&&p.move){frame=21+Math.floor(p.gait)%2;tall*=.95;dx=8}
      else if(p.land)frame=f+6;
      else if(p.move)frame=f+Math.floor(p.gait)%6;
      else tall+=Math.sin(t*3.4+i)*1.1;
      c.fillStyle='#1b201875';c.beginPath();c.ellipse(p.x,p.y,26,4,0,0,7);if(p.on)c.fill();
      const crop=frames[frame];
      art('actors',p.x+dx,p.y+1+dy,tall*crop[2]/crop[3],tall,p.face,crop);
      if(completeAt<0&&!p.low&&(duo||i===selected))text(duo?'P'+(i+1):'▼',p.x,p.y-tall-12,20,i?'#ffe060':'#b8ff87');
    }
    for(const f of effects){c.fillStyle=f.color;c.globalAlpha=clamp(f.life/23);c.fillRect(f.x,f.y,4,4)}c.globalAlpha=1;
    if(!touch)text(duo?'Toto  A D W S     •     Milo  ← → ↑ ↓':'← → Move     ↑ Jump     ↓ Act     Space Swap',240,848,17);
  }
  reset();let previous=0, lag=0;
  function frame(time){if(!previous)previous=time;lag+=Math.min(90,time-previous);previous=time;while(lag>1000/60){step();lag-=1000/60}paint();requestAnimationFrame(frame)}
  requestAnimationFrame(frame);
})();
