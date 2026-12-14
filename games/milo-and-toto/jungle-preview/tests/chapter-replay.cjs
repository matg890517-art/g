const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const noop=()=>{}, nodes=new Map(), ctx=new Proxy({}, {get:(_,x)=>x==='measureText'?()=>({width:110}):/Gradient$/.test(x)?()=>({addColorStop:noop}):noop});
const lists={},one=key=>{if(!nodes.has(key))nodes.set(key,{dataset:{},hidden:false,classList:{toggle:noop},focus:noop,addEventListener:noop,getContext:()=>ctx,querySelectorAll:s=>list(key+s)});return nodes.get(key)};
const list=s=>lists[s]??=Array.from({length:s.includes('article')?3:2},(_,i)=>one(s+i));
function game(room){
 const listen={},b={URLSearchParams,location:{search:'?room='+room},navigator:{maxTouchPoints:0},Image:class{naturalWidth=128;naturalHeight=128},window:{},document:{querySelector:one,querySelectorAll:()=>[]},addEventListener:(k,v)=>{(listen[k]??=[]).push(v)},requestAnimationFrame:noop,localStorage:{}};
 vm.createContext(b);vm.runInContext(fs.readFileSync('./readability.js','utf8'),b);vm.runInContext(fs.readFileSync('./frames.js','utf8'),b);
 const code=fs.readFileSync('./jungle-chapter.js','utf8').replace('requestAnimationFrame(frame);\n})();','globalThis.a={tick,paint,command,state:()=>({p,idx,duo,clock,state,box,carry,fly,shots,gems,mode})};\n})();');
 vm.runInContext(code,b);const a=b.a,s=()=>JSON.parse(JSON.stringify(a.state()));
 function run(str='',n=1){
  a.tick();const k=str.split(' ').filter(Boolean).map(x=>({R:'ArrowRight',L:'ArrowLeft',U:'ArrowUp',D:'ArrowDown',S:'Space',A:'KeyA',W:'KeyW',E:'KeyD',F:'KeyS'})[x]||x);
  const e=code=>({code,target:{},preventDefault:noop});for(const c of k)listen.keydown.forEach(f=>f(e(c)));
  for(let i=0;i<n;i++)a.tick();
  for(const c of k)listen.keyup.forEach(f=>f(e(c)));a.paint();
 }
 function go(i,x,max=330){let k=0;while(Math.abs(s().p[i].x-x)>5.2&&k++<max&&s().state.win<0){const q=s();assert.ok(q.duo||q.idx===i);run(q.p[i].x<x?q.duo&&!i?'E':'R':q.duo&&!i?'A':'L')}}
 const log=x=>{if(process.env.TRACE)console.log(room,x,s().p.map(h=>[Math.round(h.x),Math.round(h.y)]),s().state,s().box)};
 function ready(msg){log(msg);assert.equal(s().mode,'win',msg);a.command('restart');assert.equal(s().mode,'play');assert.equal(s().state.win,-1)}
 return {s,run,go,log,ready,command:a.command}
}
function room3(duo){
 const {s,run,go,log,ready,command}=game(3);if(duo)command('duo');else run('S');
 run('D');assert.ok(s().carry);go(1,765);run('D');assert.ok(s().fly);run('',66);log('throw');
 go(0,1125);run(duo?'F':'D');assert.ok(s().state.rope);
 if(!duo)run('S');go(1,875);assert.ok(s().state.plate);
 go(1,1034);run('U',64);go(1,1480);if(!duo)run('S');go(0,1450);run('',120);ready('terrace clear');
}
function room4(duo){
 const {s,run,go,log,ready,command}=game(4);if(duo)command('duo');
 const UP=duo?'W':'U',RR=duo?'E':'R',small=duo?'F':'D';
 run(UP,39);assert.ok(s().p[0].head);run(UP+' '+RR,43);assert.equal(s().p[0].y,560);go(0,418);run(small);assert.ok(s().state.rope);
 go(0,482);if(!duo)run('S');go(1,415);run('U',48);go(1,478);run('',18);log('before Milo jump');run('U',39);log('Milo stacked');assert.ok(s().p[1].head);run('U R',43);log('upper path');assert.equal(s().p[1].y,379);
 go(1,624);run('D');assert.ok(s().state.wall);run('R',94);run('',44);assert.ok(s().box.fixed);
 go(1,843);run('U R',37);run('',14);log('Milo on stepping stone');assert.equal(s().p[1].y,677);run('U R',44);run('',22);go(1,1470);if(!duo)run('S');
 // Drop from the lower shelf onto the deactivated spike walkway.
 run(RR,66);run('',32);log('dry gap approach');
 go(0,812);if(s().p[0].y<760)run('',45);
 run(UP+' '+RR,36);run('',21);log('on stepping stone');
 assert.ok(Math.abs(s().p[0].x-1008)<52&&s().p[0].y<760);
 run(UP+' '+RR,43);run('',31);go(0,1450);run('',122);ready('spike clear');
}
function room5(duo){
 const {s,run,go,log,ready,command}=game(5);if(duo)command('duo');go(0,345);run(duo?'F':'D');run('',36);assert.ok(s().state.targets[0]>0);
 if(!duo)run('S');go(1,756);assert.ok(s().state.passed[0]);if(!duo)run('S');go(0,595);run(duo?'W E':'U R',34);run('',12);assert.equal(s().p[0].y,476);go(0,858);run(duo?'F':'D');run('',36);assert.ok(s().state.targets[1]>0);
 if(!duo)run('S');go(1,1466);assert.ok(s().state.passed[1]);if(!duo)run('S');go(0,1526);run('',161);ready('timed gates clear');
}
function room6(duo){
 const {s,run,go,log,ready,command}=game(6);if(duo)command('duo');else run('S');
 run('R',83);run('',39);log('cube in dry socket');assert.ok(s().state.plate);
 go(1,497);if(!duo)run('S');go(0,474);run('',52);go(0,447);run('',32);if(!duo)run('S');run('D');log('carrying');assert.ok(s().carry);
 go(1,1105);run('D');assert.ok(s().fly);run('',68);log('final throw');go(0,1308);run(duo?'F':'D');run('',38);assert.ok(s().state.targets[0]>0);
 if(!duo)run('S');go(1,1475);if(!duo)run('S');go(0,1543);run('',150);ready('milestone clear');
}
for(const d of [false,true]){room3(d);room4(d);room5(d);room6(d)}
const rescue=game(5);rescue.go(0,671);rescue.run('',50);assert.equal(rescue.s().p[0].y,476);assert.ok(rescue.s().p[0].x<625);
console.log('Chapter One levels 3–6 passed complete solo and two-player replays.');
