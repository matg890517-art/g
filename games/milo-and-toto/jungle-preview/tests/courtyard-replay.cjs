const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function game(){
 const noop=()=>{}, nodes=new Map;
 const ctx=new Proxy({}, {get:(_,name)=>name==='measureText'?()=>({width:110}):name==='createRadialGradient'||name==='createLinearGradient'?()=>({addColorStop:noop}):noop});
 const one=key=>{if(!nodes.has(key))nodes.set(key,{dataset:{},focus:noop,addEventListener:noop,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:1600,height:900})});return nodes.get(key)};
 const lists={};
 const b={navigator:{maxTouchPoints:0},Image:class{naturalWidth=1000;naturalHeight=1000},window:{},document:{querySelector:one,querySelectorAll:s=>s==='[data-key]'?[]:lists[s]??=Array.from({length:s.startsWith('article')?3:2},(_,i)=>one(s+i)),addEventListener:noop},addEventListener:noop,requestAnimationFrame:noop,localStorage:{},onkeydown:null,onkeyup:null,onblur:null};
 vm.createContext(b);vm.runInContext(fs.readFileSync('./readability.js','utf8'),b);
 for(let name of ['frames','court'])vm.runInContext(fs.readFileSync('./'+name+'.js','utf8'),b,{filename:name+'.js'});
 let evalGame=t=>vm.runInContext(t,b),state=()=>evalGame('JSON.stringify({heroes,mode,active,lever,power,carry,thrown,clock,stars,treasures,celebrate,notice,hint:hint()})');
 function run(codes=[],n=1) {
  evalGame("tick()");
  const event=code=>({code,target:{},preventDefault:noop});
  codes.forEach(code=>b.onkeydown(event(code)));
  for(let i=0;i<n;i++)evalGame('tick()');
  codes.forEach(code=>b.onkeyup(event(code)));
  evalGame('draw()');
 }
 return {run,s:()=>JSON.parse(state()),evalGame}
}
function solve(duo){
 const {run,s,evalGame}=game();
 if(duo)evalGame('duo=true;hud()');
 const tr=duo?'KeyD':'ArrowRight', tl=duo?'KeyA':'ArrowLeft',tj=duo?'KeyW':'ArrowUp',ta=duo?'KeyS':'ArrowDown';
 const R='ArrowRight',L='ArrowLeft',J='ArrowUp',A='ArrowDown',S='Space';
 function move(i,x){
  let moves=0;
  const [right,left]=i?[R,L]:[tr,tl];
  while(Math.abs(s().heroes[i].x-x)>4.7 && moves++<450)run([s().heroes[i].x<x?right:left],1);
  assert.ok(moves<450,JSON.stringify({i,x,...s()}));
 }
 const use=(...keys)=>{run(keys,1);run([],1)};
 const log=msg=>{if(process.env.TRACE)console.log(duo?'2P':'solo',msg,s().heroes.map(p=>[p.x.toFixed(1),p.y.toFixed(1),p.onHead]))};
 run([tj],44);assert.ok(s().heroes[0].onHead,'Toto on Milo');log('Toto on Milo');
 run([tj,tr],37);assert.equal(s().heroes[0].y,490);move(0,470);assert.ok(s().treasures[0][2]);log('Toto key');
 move(0,211);run([],40);assert.equal(s().heroes[0].y,705);
 if(!duo)use(S);
 run([J],44);assert.ok(s().heroes[1].onHead,'Milo on Toto');log('Milo on Toto');
 run([J,L],34);assert.equal(s().heroes[1].y,490);move(1,-30);assert.ok(s().treasures[1][2]);log('Milo key');
 move(1,235);run([],45);assert.equal(s().heroes[1].y,594);
 if(!duo)use(S);
 run([tj],39);assert.equal(s().heroes[0].y,594);log('central step');
 run([tj,tr],41);assert.equal(s().heroes[0].y,490);
 move(0,516);
 if(!duo)use(S);
 run([J,R],46);assert.equal(s().heroes[1].y,490);move(1,462);
 use(A);assert.equal(s().carry,true);use(A);assert.equal(s().thrown,false,'must get to marker before throw');
 move(1,509);use(A);assert.ok(s().heroes[0].flight);run([],56);
 assert.equal(s().active,0,'Toto active after solo throw');assert.equal(s().heroes[0].y,490);assert.ok(s().stars[1][2]);log('Toto across');
 use(ta);assert.ok(s().lever);assert.equal(s().power,false);run([],37);
 if(!duo)use(S);
 move(1,1176);log('Milo at wall');
 use(A);assert.ok(s().power);move(1,1436);
 if(!duo)use(S);
 move(0,1306);run([tj],43);assert.ok(s().stars[2][2]);run([tr],18);run([],170);assert.equal(s().mode,'win');assert.equal(s().stars.filter(k=>k[2]).length,3);log('Chest clear');
 use('KeyR');assert.equal(s().mode,'play');assert.ok(!s().lever&&!s().power&&!s().carry);assert.equal(s().stars.filter(k=>k[2]).length,0);
}
solve(false);solve(true);console.log('Passed full solo and simultaneous two-player control replays, both stack directions, both keys, carry, throw, lever, wall, three stars, chest and restart.');

const pit=game();pit.run(['ArrowRight'],105);assert.match(pit.s().notice,/Spikes/);assert.equal(pit.s().heroes[0].y,705);assert.equal(pit.s().mode,'play');console.log('Passed spike-pit retry with unchanged collision.');
