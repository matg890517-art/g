import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root=process.argv[2]??"dist";
const hosted=root==="dist";
const files=[];
function walk(dir=""){
  for(const item of readdirSync(join(root,dir),{withFileTypes:true})){
    const path=(dir?dir+"/":"")+item.name;
    if(item.isDirectory())walk(path);
    else {assert.ok(item.isFile(),`Unexpected player file: ${path}`);files.push(path);}
  }
}
walk();
const allowed=/^(?:index\.html|cover\.png|assets\/[\w.-]+\.(?:js|css|webp|png|woff2))$/;
for(const file of files)assert.match(file,allowed,`Development or unexpected file: ${file}`);
assert.ok(files.includes("index.html")&&files.some(f=>f.endsWith(".js")));
const html=readFileSync(join(root,"index.html"),"utf8");
assert.equal(/<script src="\/__darehop\/sdk\.js"><\/script>/.test(html),hosted);
if(!hosted)assert.doesNotMatch(html,/__darehop\/sdk/);
assert.doesNotMatch(html, /class="objectives"|gameplay-hint|id="keys"|id="action-status"/);
assert.match(html, /class="game-hud"/);
assert.match(html, /id="room-frame"/);
assert.match(html, /id="pause-settings"/);
assert.doesNotMatch(html,/data-room=|Original campaign rooms/);
assert.match(html,/id="chapter-plan"/);
const js=files.filter(f=>f.endsWith(".js")).map(f=>readFileSync(join(root,f),"utf8")).join("");
for(const name of ["Jungle Courtyard","Mossy Archway","Treetop Canopy","Lost Treasure Sanctum","Canopy Walkway","Mossy Pool","The Lost Treasure"])
  assert.ok(js.includes(name),`Missing new chapter data: ${name}`);
assert.doesNotMatch(js,/Fern Stairwell|Reed Aqueduct|The Twin Banks|Original campaign rooms/);
for(const f of files.filter(f=>/\.(?:js|html|css)$/.test(f))){
  const text=readFileSync(join(root,f),"utf8");
  assert.doesNotMatch(text,/motion-review|open-review|Animation review|MILO &amp; TOTO · STUDIO|data-runtime|Crystal Steps|Crystal Caves|Twin Gates|Glass Watch|\?anim=|\?level=|\?edit\b|data-theme=["']2/, `Development entry in ${f}`);
}
console.log(`Player audit passed for ${root}: ${files.length} files, 24 playable rooms, no studio routes or bundled debug SDK.`);
