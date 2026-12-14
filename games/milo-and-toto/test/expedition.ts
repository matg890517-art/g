import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expeditions, expeditionIds, expeditionId } from "../src/treasure/expedition";
import { chapterNames, plannedRoomNames, rebuiltRooms } from "../src/treasure/chapter-plan";
import { mergeExpeditionProgress } from "../src/treasure/expedition-progress";
assert.deepEqual(expeditionIds,Array.from({length:24},(_,i)=>i+1));
assert.equal(expeditions.length,rebuiltRooms);
assert.equal(expeditionId("24"),24);
assert.equal(chapterNames.length,4);
assert.equal(plannedRoomNames.length,24);
assert.deepEqual(expeditions.map(r=>r.level.name),[...plannedRoomNames]);
assert.ok(new Set(expeditions.slice(6).map(x=>x.level.tiles.join(""))).size>=15);
for(const r of expeditions.slice(6)){
 const p=r.campaign!;assert.ok(p.nodes.length+p.rollers.length>=2);assert.ok(p.goal.length>0);
 assert.equal(p.lv.stars.length,3);
 for(const row of p.lv.tiles)assert.equal(row.length,21);
}
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
assert.match(html,/id="chapter-plan"/);
assert.doesNotMatch(html,/Original campaign rooms|data-room=/);
const migrated=mergeExpeditionProgress({cleared:[1,2,7,25],relics:[24,"1"]});
assert.deepEqual(migrated,{schema:2,cleared:[1,2],relics:[],retired:{cleared:[7,24],relics:[24]}});
assert.deepEqual(mergeExpeditionProgress(migrated,{schema:2,cleared:[7],relics:[8]}),{schema:2,cleared:[1,2,7,8],relics:[8],retired:{cleared:[7,24],relics:[24]}});
console.log("24 authored rooms, all chapter names, and legacy save migration verified.");
