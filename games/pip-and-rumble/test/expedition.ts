import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expeditions } from "../src/treasure/expedition";
import { mergeExpeditionProgress } from "../src/treasure/expedition-progress";

assert.equal(expeditions.length,24);
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
assert.match(html,/\.\/src\/treasure\/main\.ts/);
const menu=[...html.matchAll(/data-room="(\d+)"[^>]*>.*?class="level-name">([^<]+)/g)];
assert.deepEqual(menu.map(m=>[Number(m[1]),m[2]]),expeditions.map((r,i)=>[i+1,r.level.name]));
assert.deepEqual(mergeExpeditionProgress({cleared:[1,2,25],relics:[24,"1"]}),{cleared:[1,2,24],relics:[24]});
for(const [i,r] of expeditions.entries()){
  assert.equal(r.level.id,"JT"+String(i+1).padStart(2,"0"));
  assert.equal(r.opening,i+1);
  assert.equal(Boolean(r.route),i>=6);
  const p=r.route;
  if(!p)continue;
  assert.ok(p.stations.some(s=>s.who===0)&&p.stations.some(s=>s.who===1),r.level.name+" asks both players to act");
  const ids=new Set(p.stations.map(s=>s.id));
  assert.equal(ids.size,p.stations.length);
  for(const dep of [...p.finish,...p.ladders.flatMap(l=>l.needs),...p.spans.flatMap(s=>s.needs),...Object.values(p.links).flat()])assert.ok(ids.has(dep));
  for(const s of p.stations)assert.ok(s.needs?.every(dep=>p.stations.findIndex(t=>t.id===dep)<p.stations.indexOf(s)));
  for(const row of p.level.tiles)assert.equal(row.length,21);
  assert.equal(p.level.tiles.length,10);
}
console.log("24 intact room IDs, room menu, save compatibility, and co-op mechanism links verified.");
