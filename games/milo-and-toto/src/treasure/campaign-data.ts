import type { LevelDef, Who } from "../sim/types";
export type Site=readonly [column:number,row:number];
export type Node={
  id:string;label:string;kind:"lever"|"hold"|"stone"|"shot"|"head"|"throw"|"vine"|"zip"|"mounted"|"cross"|"gems"|"fall";
  at:Site;who:Who;target?:Site;needs?:string[];ticks?:number;box?:number;
};
type Shelf=readonly [from:number,to:number,row:number,mark?:string];
type Ladder=readonly [x:number,lo:number,hi:number,needs?:string[],who?:Who];
type Span=readonly [from:number,to:number,row:number,needs:string[],fragile?:boolean];
export type Dart={from:number;to:number;row:number;phase:number;needs?:string[];off?:string};
export type Snake={from:number;to:number;row:number;plate?:Site;node?:string;lethal?:boolean;needs?:string[]};
export type Roller={from:number;to:number;row:number;trip:Site;node:string;reverse?:boolean};
export type Log=readonly [from:number,to:number,row:number];
export type Campaign={
 lv:LevelDef; nodes:Node[]; ladders:Ladder[]; spans:Span[]; gates:Record<string,string[]>;
 goal:string[]; darts:Dart[]; snakes:Snake[]; rollers:Roller[]; logs:Log[];
 pool?:readonly [from:number,to:number,row:number]; shield?:boolean;
};
type Draft={
 id:number;name:string;hint:string;spawn:readonly [Site,Site];end:Site; shelves:Shelf[];
 nodes:Node[]; ladders?:Ladder[]; spans?:Span[]; doors?:Array<readonly [id:string,x:number,y:number,h:number,needs:string[]]>;
 boxes?:LevelDef["boxes"]; breaks?:LevelDef["breaks"]; lifts?:LevelDef["lifts"]; liftKeys?:Record<string,string[]>;
 gems:Site[]; goal:string[]; darts?:Dart[]; snakes?:Snake[]; rollers?:Roller[]; logs?:Log[]; pool?:Campaign["pool"];shield?:boolean;
};
const l=(id:string,label:string,who:Who,at:Site,needs:string[]=[],ticks?:number):Node=>({id,label,who,at,kind:"lever",needs,ticks});
const h=(id:string,label:string,who:Who,at:Site,needs:string[]=[]):Node=>({id,label,who,at,kind:"hold",needs});
const s=(id:string,label:string,at:Site,target:Site,needs:string[]=[],ticks?:number):Node=>({id,label,who:0,at,target,kind:"shot",needs,ticks});
const b=(id:string,label:string,at:Site,needs:string[]=[],box=0):Node=>({id,label,who:1,at,kind:"stone",needs,box});
const k=(kind:Node["kind"],id:string,label:string,who:Who,at:Site,target?:Site,needs:string[]=[]):Node=>({id,label,kind,who,at,target,needs});
function build(d:Draft):Campaign{
 const tiles=Array.from({length:10},()=>Array<string>(21).fill("."));
 for(const [lo,hi,y,t="#"] of d.shelves)for(let x=lo;x<=hi;x++)tiles[y][x]=t;
 for(const [x,,hi] of d.ladders??[])for(let i=x-1;i<=x+1;i++)if(i>=0&&i<21)tiles[hi][i]="=";
 const doors=d.doors??[], spawn=([x,y]:Site):[number,number]=>[x,y-1];
 return {lv:{id:"JT"+d.id,name:d.name,hint:d.hint,tiles:tiles.map(r=>r.join("")),spawns:{small:spawn(d.spawn[0]),big:spawn(d.spawn[1])},
  exit:{x:d.end[0],y:d.end[1]-3,w:d.end[0]===17?4:3,h:3},
  boxes:d.boxes,breaks:d.breaks,lifts:d.lifts,doors:doors.map(([id,x,y,h])=>({id,x,y,h})),stars:d.gems.map(([x,y])=>({x,y:y-1})),solve:[]},
  nodes:d.nodes,ladders:d.ladders??[],spans:d.spans??[],gates:{...Object.fromEntries(doors.map(([id,,,,needs])=>[id,needs])),...d.liftKeys},
  goal:d.goal,darts:d.darts??[],snakes:d.snakes??[],rollers:d.rollers??[],logs:d.logs??[],pool:d.pool,shield:d.shield};
}
const drafts:Draft[]=[
 // Original puzzles. Coordinates and gate logic are authored together, not copied from the references.
 {id:7,name:"Canopy Walkway",hint:"Break the lower barricade to reach the launch. Throw Toto to the vine, then ride the next hanging vine before lowering the ladder for Milo. Both take the canopy back to the chest.",
 spawn:[[2,9],[1,9]],end:[17,3],shelves:[[0,20,9],[7,10,6,"="],[12,20,6,"="],[14,20,3,"="],[0,1,2],[0,5,6,"="]],
 nodes:[k("vine","vine","VINE",0,[6,9],[9,6]),k("zip","crosslink","NEXT VINE",0,[9,6],[13,6],["vine"]),l("ladder","LADDER",0,[14,6],["crosslink"])],
 ladders:[[4,9,6,[],0],[15,9,6,["ladder"],1],[18,6,3,["ladder"]]],
 breaks:[{x:5,y:7,h:2}],gems:[[2,7],[9,6],[16,6]],goal:["vine","ladder"]},
 {id:8,name:"Viper Hollow",hint:"Toto distracts both snakes from the high banks. Meet on the east bank. Milo uses Toto’s head to reach the lookout and releases the return crossing.",
 spawn:[[3,6],[2,9]],end:[16,3],shelves:[[0,20,9],[0,20,6],[14,17,5,"="],[13,17,4,"="],[15,20,3,"="],[0,2,1]],
 nodes:[s("west","WEST VIPER",[5,6],[8,6]),s("east","EAST VIPER",[11,6],[15,5],["west"]),
 k("head","head","HEAD-STEP",1,[15,6],[15,4],["east"]),l("return","RETURN",1,[18,3],["head"])],
 ladders:[[16,9,6,["east"],1],[19,6,3,["return"],0]],snakes:[{from:7,to:10,row:6,node:"west",lethal:true},{from:14,to:17,row:5,node:"east",lethal:true}],
 doors:[["east-shutter",12,7,2,["east"]]],gems:[[3,9],[12,6],[19,3]],goal:["return"]},
 {id:9,name:"Swinging Logs",hint:"Milo rolls the stone onto the lower plate. Toto uses the swinging logs to reach the other plate. Both plates together release the high ladder.",
 spawn:[[2,6],[2,9]],end:[17,3],shelves:[[0,20,9],[0,6,6],[11,20,6],[13,20,3],[0,2,4]],
 nodes:[b("stone","STONE",[14,9]),h("hold","HOLD",0,[16,6]),l("latch","OPEN",1,[18,9],["stone","hold"])],
 ladders:[[18,9,6,["latch"]],[17,6,3,["latch"]]],logs:[[7,8,6],[9,10,6]],boxes:[{x:7,y:7,big:true}],gems:[[5,9],[9,6],[19,3]],goal:["latch"]},
 {id:10,name:"Twin Totem Path",hint:"Milo uses S at the shield marker, then walks beside Toto across the wooden bridge. Toto disables the emitters on the far bank and drops Milo’s stair.",
 spawn:[[3,6],[2,6]],end:[16,3],shelves:[[0,20,9],[0,20,6,"="],[14,20,3],[0,2,2]],
 nodes:[l("quiet","DISARM",0,[17,6],["protected"]),l("exit","STAIR",1,[15,6],["quiet"])],
 ladders:[[18,6,3,["exit"]]],darts:[{from:0,to:20,row:6,phase:24,off:"quiet"},{from:20,to:0,row:6,phase:112,off:"quiet"}],
 shield:true,gems:[[4,6],[13,6],[19,3]],goal:["exit"]},
 {id:11,name:"Vine Ziplines",hint:"Toto rides the vine to the far balcony and cuts the rope. The stone drops to open Milo’s ladder. Milo reaches the winch and lets Toto return by the low path.",
 spawn:[[2,3],[2,9]],end:[16,6],shelves:[[0,20,9],[0,5,3,"="],[14,15,6,"="],[18,20,6,"="],[0,5,6],[8,12,6]],
 nodes:[k("zip","ride","ZIPLINE",0,[4,3],[15,6]),l("cut","CUT ROPE",0,[15,6],["ride"]),k("fall","dropped","COUNTERWEIGHT",1,[17,9],undefined,["cut"]),l("winch","WINCH",1,[13,9],["dropped"])],
 ladders:[[14,9,6,["winch"]]],spans:[[16,17,6,["!cut"]],[16,17,6,["winch"]]],doors:[["counter",10,7,2,["dropped"]]],boxes:[{x:16,y:4,big:true}],gems:[[3,3],[12,5],[19,6]],goal:["ride","cut","winch"]},
 {id:12,name:"Canopy Watchtower",hint:"Toto climbs the east lookout and opens the first lift. Milo rides to the gallery and presses the second control. Toto clears the upper shutter so both reach the chest.",
 spawn:[[2,6],[2,9]],end:[1,3],shelves:[[0,20,9],[0,6,6],[9,20,6,"="],[0,7,3,"="],[11,20,3,"="]],
 nodes:[l("first","LIFT 1",0,[14,3]),l("second","LIFT 2",1,[11,6],["first"]),l("roof","UPPER GATE",0,[17,3],["second"])],
 ladders:[[18,6,3,[],0]],spans:[[7,8,6,["first"]],[8,10,3,["roof"]]],
 lifts:[{id:"lift-a",x:8,y:9,w:3,y2:6},{id:"lift-b",x:11,y:6,w:3,y2:3}],
 liftKeys:{"lift-a":["first"],"lift-b":["second"]},gems:[[4,9],[11,6],[16,3]],goal:["roof"]},
 {id:13,name:"Cracked Stairway",hint:"Toto takes the low stone crawlspace to unlatch the crate corridor. Milo clears the barrier and sends the boulder down the stair. Toto opens the opposite return gate after the stone lands.",
 spawn:[[10,6],[2,9]],end:[16,3],shelves:[[0,20,9],[0,11,6,"="],[16,20,6,"="],[12,20,3,"="],[2,3,4]],
 nodes:[l("crawl","CRAWL LATCH",0,[10,6]),b("drop","STONE SOCKET",[15,9],["crawl"]),l("return","RETURN",0,[18,6],["drop"])],
 doors:[["stone-way",10,7,2,["crawl"]]],spans:[[12,15,6,["drop"]]],ladders:[[6,9,6,["crawl"],1],[17,9,6,["drop"]],[18,6,3,["return"]]],
 boxes:[{x:8,y:4,big:true}],breaks:[{x:5,y:7,h:2}],gems:[[5,6],[11,9],[16,3]],goal:["return"]},
 {id:14,name:"Mossy Pool",hint:"Milo picks up Toto and wades through the shallow pool. Set Toto down on the far bank after touching the carry marker. Toto climbs to lower the return stair.",
 spawn:[[2,9],[1,9]],end:[16,6],shelves:[[0,20,9],[13,20,6,"="],[0,1,4]],
 nodes:[k("mounted","carried","DRY LANDING",1,[14,9]),l("stair","LOWER STAIR",0,[16,6],["carried"])],
 pool:[7,12,9],ladders:[[15,9,6,["carried"],0],[17,9,6,["stair"],1]],gems:[[4,9],[11,8],[19,6]],goal:["stair"]},
 {id:15,name:"Rolling Stone Alley",hint:"Toto takes the low vent to trip the roller. Milo stands between the rolling boulder and the far passage to turn it back. Toto can then drop through and lift Milo’s gate.",
 spawn:[[2,6],[2,9]],end:[16,6],shelves:[[0,20,9],[0,12,6],[15,20,6],[4,7,4]],
 nodes:[l("return","UNBAR",0,[17,6],["roller"])],
 rollers:[{from:6,to:17,row:9,trip:[9,6],node:"roller"}],
 ladders:[[18,9,6,["return"],1]],spans:[[13,14,6,["roller"]]],doors:[["return-gate",13,7,2,["return"]]],gems:[[5,9],[8,6],[19,6]],goal:["return"]},
 {id:16,name:"Double Lever Terrace",hint:"Toto works two timed levers on the upper terrace while Milo escorts the same boulder through the lower gates. Once the boulder reaches its socket both climb back to the chest.",
 spawn:[[2,6],[2,8]],end:[16,3],shelves:[[0,20,9],[0,14,8,"="],[0,20,6,"="],[12,20,3,"="],[0,1,2]],
 nodes:[l("west","WEST · TIMER",0,[6,6],[],325),l("east","EAST · TIMER",0,[13,6],[],325),b("settled","CATCH STONE",[17,9])],
 doors:[["west",8,6,2,["west"]],["east",14,6,2,["east"]]],ladders:[[18,9,6,["settled"],1],[17,6,3,["settled"]]],
 boxes:[{x:4,y:6,big:true}],gems:[[5,6],[11,9],[19,3]],goal:["settled"]},
 {id:17,name:"Serpent Courtyard",hint:"From the stone overlook, Toto lands a coconut at the distant plate. The snake follows it and disables the lower totem. Milo crosses the corridor and opens Toto’s return bridge.",
 spawn:[[2,6],[2,9]],end:[16,3],shelves:[[0,20,9],[0,11,6],[15,20,6],[12,20,3,"="],[0,2,4]],
 nodes:[s("snake","SNAKE PLATE",[11,6],[14,9]),l("bridge","RETURN",1,[17,9],["snake"])],
 snakes:[{from:13,to:17,row:9,plate:[14,9],node:"snake"}],darts:[{from:11,to:1,row:9,phase:32,off:"snake"}],
 doors:[["dart-gate",11,7,2,["snake"]]],spans:[[12,14,6,["bridge"]]],ladders:[[18,9,6,["bridge"],1],[18,6,3,["bridge"]]],
 gems:[[4,6],[13,9],[18,3]],goal:["bridge"]},
 {id:18,name:"Temple Courtyard Gate",hint:"Carry Toto through the pool first. Then Milo drops the stone from the wet ledge onto its socket, both reach the pillar and he throws Toto to the gatehouse. Toto lowers the last bridge.",
 spawn:[[2,9],[1,9]],end:[17,6],shelves:[[0,20,9],[9,12,6,"="],[16,20,6,"="],[10,12,8,"="],[0,1,5]],
 pool:[4,7,9],
 nodes:[k("mounted","crossed","FAR BANK",1,[9,9]),b("stone","COUNTERWEIGHT",[15,9],["crossed"]),k("vine","flight","GATEHOUSE VINE",0,[11,6],[16,6],["stone"]),l("gate","OPEN GATE",0,[17,6],["flight"])],
 boxes:[{x:11,y:6,big:true}],ladders:[[9,9,6,["crossed"],0],[10,9,6,["stone"],1],[18,9,6,["gate"],1]],gems:[[3,8],[13,9],[16,5]],goal:["gate"]},
 {id:19,name:"Mirroring Ruins",hint:"Toto opens Milo’s western shutter. Milo returns the favor from below. Mirror the two eastern switches and reunite across the upper bridge.",
 spawn:[[2,6],[2,9]],end:[16,3],shelves:[[0,20,9],[0,20,6],[13,20,3,"="],[0,1,4]],
 nodes:[l("a","UPPER A",0,[5,6]),l("a2","LOWER A",1,[8,9],["a"]),l("b","UPPER B",0,[14,6],["a2"]),l("b2","LOWER B",1,[17,9],["b"])],
 doors:[["m-west",6,7,2,["a"]],["t-mid",10,4,2,["a2"]],["m-east",15,7,2,["b"]]],
 ladders:[[18,9,6,["b2"]],[17,6,3,["b2"]]],gems:[[4,9],[12,6],[19,3]],goal:["b2"]},
 {id:20,name:"Totem Gauntlet",hint:"Milo raises his shield, then carries Toto past the snake and across the dart lane. At the shaft throw Toto into the vine, then reunite on the lookout.",
 spawn:[[3,6],[1,6]],end:[17,3],shelves:[[0,20,9],[0,20,6,"="],[14,20,3,"="],[0,1,1]],
 shield:true,darts:[{from:13,to:1,row:6,phase:60,off:"shaft"}],snakes:[{from:6,to:9,row:6,lethal:true}],
 nodes:[k("mounted","carry","CARRY BAY",1,[12,6]),k("vine","shaft","SHAFT VINE",0,[12,6],[16,3],["carry"]),l("ladder","DROP LADDER",0,[18,3],["shaft"])],
 ladders:[[18,6,3,["ladder"],1]],gems:[[3,6],[12,6],[18,3]],goal:["ladder"]},
 {id:21,name:"Crumbling Stone Bridge",hint:"Toto crosses the fragile upper stones; Milo takes the lower gallery. Each releases the partner’s far stair. If stones fall, the lower recovery ladder leads to the landing.",
 spawn:[[2,3],[2,9]],end:[16,6],shelves:[[0,20,9],[0,8,3],[13,19,3,"="],[0,5,6],[13,20,6]],
 nodes:[l("a","LOWER RELEASE",1,[10,9]),l("b","UPPER RELEASE",0,[17,3],["a"])],
 spans:[[9,12,3,["a"],true]],ladders:[[17,9,6,["b"],1],[17,6,3,["a"],0]],
 gems:[[5,9],[10,3],[18,6]],goal:["b"]},
 {id:22,name:"Three-Gem Vault",hint:"Toto releases the vault lift. Milo smashes the crate for Red, the lift reaches Blue, and Toto’s coconut opens the Pink hideout. All three gems unlock the chest.",
 spawn:[[2,6],[2,9]],end:[17,3],shelves:[[0,20,9],[0,20,6,"="],[12,20,3,"="],[0,2,4]],
 nodes:[l("lift","LIFT",0,[5,6]),s("pink","PINK GATE",[10,6],[13,6],["lift"]),k("gems","all","THREE GEMS",0,[18,3])],
 doors:[["pink",15,4,2,["pink"]],["chest",17,0,3,["all"]]],ladders:[[17,9,6,["all"],1],[16,6,3,["all"]]],
 lifts:[{id:"blue",x:9,y:9,w:2,y2:4}],liftKeys:{blue:["lift"]},breaks:[{x:6,y:7,h:2}],
 gems:[[8,9],[10,4],[17,6]],goal:["all"]},
 {id:23,name:"Jungle Pillar Ascent",hint:"Toto starts the timed shutter. Milo advances under shield and throws Toto to the high vine. Toto opens Milo’s way up; use the second throw to reach the lookout.",
 spawn:[[3,6],[1,6]],end:[17,3],shelves:[[0,20,9],[0,20,6,"="],[12,20,3,"="],[0,2,1]],
 shield:true,darts:[{from:11,to:1,row:6,phase:100,off:"first"}],
 nodes:[l("timer","SHUTTER · TIMER",0,[5,6],[],360),k("vine","first","FIRST VINE",0,[9,6],[13,3],["timer"]),
 l("ladder","MILO’S CLIMB",0,[14,3],["first"]),k("throw","second","SECOND THROW",0,[14,3],[18,3],["ladder"])],
 doors:[["timed",8,4,2,["timer"]]],ladders:[[13,6,3,["ladder"],1]],gems:[[6,6],[12,3],[19,3]],goal:["second"]},
 {id:24,name:"The Lost Treasure",hint:"Toto’s coconut opens the weight passage; Milo moves the boulder into its socket. Both climb to the final pillar. Milo throws Toto to the last vine, and Toto lowers the bridge to the Golden Treasure.",
 spawn:[[2,6],[2,9]],end:[17,3],shelves:[[0,20,9],[0,20,6],[2,10,3,"="],[14,20,3,"="],[0,1,4]],
 nodes:[s("weight","WEIGHT GATE",[6,6],[10,6]),b("stone","STONE SOCKET",[16,9],["weight"]),
 k("vine","finish","FINAL VINE",0,[9,3],[14,3],["stone"]),l("gold","GOLDEN BRIDGE",0,[17,3],["finish"])],
 doors:[["weight",11,7,2,["weight"]]],boxes:[{x:6,y:7,big:true}],
 ladders:[[3,9,6,["stone"]],[5,6,3,["stone"]]],spans:[[11,13,3,["gold"]]],gems:[[7,9],[10,6],[15,3]],goal:["gold"]},
];
export const campaignRooms=drafts.map(build);
