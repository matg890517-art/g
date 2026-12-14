const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const noop=()=>{}, nodes=new Map(), ctx=new Proxy({}, {get:(_,x)=>x==='measureText'?()=>({width:110}):/Gradient$/.test(x)?()=>({addColorStop:noop}):noop});
const lists={},one=key=>{if(!nodes.has(key))nodes.set(key,{dataset:{},hidden:false,classList:{toggle:noop},focus:noop,addEventListener:noop,getContext:()=>ctx,querySelectorAll:s=>list(key+s)});return nodes.get(key)};
const list=s=>lists[s]??=Array.from({length:s.includes('article')?3:2},(_,i)=>one(s+i));
function init(){
  const listens={},b={navigator:{maxTouchPoints:0},Image:class{naturalWidth=128;naturalHeight=128},window:{},document:{querySelector:one,querySelectorAll:()=>[]},addEventListener:(k,v)=>{(listens[k]??=[]).push(v)},requestAnimationFrame:noop,localStorage:{}};
  vm.createContext(b);vm.runInContext(fs.readFileSync('./readability.js','utf8'),b);vm.runInContext(fs.readFileSync('./frames.js','utf8'),b);
  const source=fs.readFileSync('./sunlit.js','utf8').replace('  requestAnimationFrame(frame);\n})();','  globalThis.checkSun={step,paint,command,state:()=>({P,box,gems,selected,duo,play,ticks,gongAt,plateAt,completeAt,shot,note})};\n})();');
  vm.runInContext(source,b);
  const api=b.checkSun;
  let state=()=>JSON.parse(JSON.stringify(api.state()));
  function run(codes=[],n=1){
    api.step();
    const e=code=>({code,target:{},preventDefault:noop});
    codes.forEach(code=>listens.keydown.forEach(f=>f(e(code))));
    for(let i=0;i<n;i++)api.step();
    codes.forEach(code=>listens.keyup.forEach(f=>f(e(code))));
    api.paint();
  }
  return {state,run,command:api.command};
}
function solve(duo){
 const {state:s,run,command}=init();
 if(duo)command('duo');
 const R='ArrowRight',L='ArrowLeft',J='ArrowUp',S='Space',tr=duo?'KeyD':R,ta=duo?'KeyS':'ArrowDown',tj=duo?'KeyW':J;
 const log=label=>{if(process.env.TRACE)console.log(label,s().P.map(a=>[Math.round(a.x),Math.round(a.y)]),s().box)}
 if(!duo)run([S]);
 run([R],75);assert.ok(s().P[1].x<380,'upper gate blocks Milo');log('gate closed');
 if(!duo)run([S]);
 run([ta],3);assert.equal(s().shot,null,'basket must be reached');
 run([tr],123);assert.ok(s().P[0].x>650&&s().P[0].x<835);assert.equal(s().P[0].y,760);assert.ok(s().gems[0].got,'crawl gem');log('through low tunnel');
 run([ta],1);assert.ok(s().shot);run([],65);assert.ok(s().gongAt>0);log('coconut hits target');
 if(!duo)run([S]);
 run([R],129);run([],38);assert.ok(!s().box.stacked);assert.ok(s().plateAt>0&&s().box.locked);assert.ok(s().gems[1].got);log('cube seated');
 run([R],160);log('Milo at chest');
 if(!duo)run([S]);
 run([tr,tj],41);log('across cube');
 run([tr],73);log('right walkway');
 run([tr],13);run([tj],46);log('pink gem');
 run([tr],25);run([],135);log('treasure');
 assert.equal(s().play,'win');assert.ok(s().gems.every(g=>g.got));
 command('restart');assert.ok(s().gongAt<0&&s().plateAt<0&&s().box.stacked&&!s().gems.some(g=>g.got));
}
solve(false);solve(true);console.log('Passed complete Sunlit Ruins solo and two-player replays: tunnel, coconut target, cube drop, pressure plate, three gems, chest, and restart.');
