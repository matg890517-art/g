import type { LevelDef, Who } from "../sim/types";

export type Site = readonly [column:number, floor:number];
export type Station = {
  id:string; title:string; at:Site; who:Who; needs?:string[];
  kind:"seal"|"shot"|"plate"|"stone"|"hold"|"ride"; target?:Site; lift?:string;
};
export type Rung = { at:number; from:number; to:number; needs:string[]; who?:Who };
export type Crossing = { from:number; to:number; row:number; needs:string[] };
export type Route = {
  level:LevelDef; stations:Station[]; ladders:Rung[]; spans:Crossing[]; links:Record<string,string[]>; finish:string[];
};
type Run = readonly [start:number,end:number,row:number,kind?:string];
type Shutter = readonly [x:number,y:number,height:number,flag:string,backup?:string];
type Draft = {
  name:string; hint:string; spawn:readonly [Site,Site]; chest:Site; floors:Run[];
  stations:Station[]; ladders:Rung[]; spans?:Crossing[]; shutters?:Shutter[];
  breaks?:LevelDef["breaks"]; boxes?:LevelDef["boxes"]; lifts?:LevelDef["lifts"]; gems:Site[];
  finish?:string[];
};
const seal=(id:string,title:string,who:Who,at:Site,...needs:string[]):Station=>({id,title,who,at,needs,kind:"seal"});
const shot=(id:string,title:string,at:Site,target:Site,...needs:string[]):Station=>({id,title,who:0,at,target,needs,kind:"shot"});
const plate=(id:string,title:string,at:Site,...needs:string[]):Station=>({id,title,who:1,at,needs,kind:"plate"});
const hold=(id:string,title:string,who:Who,at:Site,...needs:string[]):Station=>({id,title,who,at,needs,kind:"hold"});
const stone=(id:string,title:string,at:Site,...needs:string[]):Station=>({id,title,who:1,at,needs,kind:"stone"});
const up=(at:number,from:number,to:number,needs:string[],who?:Who):Rung=>({at,from,to,needs,who});
const bridge=(from:number,to:number,row:number,...needs:string[]):Crossing=>({from,to,row,needs});

// Intervals include both end columns. The handoffs and the physical paths are
// authored together; the only geometry added by the compiler is a ladder dock.
const drafts:Draft[]=[
  {name:"Fern Stairwell",hint:"Toto can crawl past the roots to the coconut mark. Hit the root catch. Milo slides the stone into its socket and climbs the west steps to break the cracked slab. Cross the middle span after Toto opens it from the high east terrace.",
    spawn:[[5,9],[1,9]],chest:[17,4],
    floors:[[0,20,9],[6,9,7],[0,3,0],[0,2,1],[0,6,6],[7,8,6],[13,20,4],[20,20,5],[19,20,6],[20,20,7]],
    stations:[shot("root","ROOT",[16,9],[13,9]),stone("fern","FERN",[5,9],"root"),seal("span","SPAN",0,[14,4],"fern")],
    ladders:[up(2,9,6,["fern"]),up(18,9,4,["fern"],0),up(12,6,4,["span"])],
    spans:[bridge(9,13,6,"span")],breaks:[{x:7,y:4,h:2}],boxes:[{x:3,y:7,big:true}],
    gems:[[3,9],[7,5],[17,8]]},
  {name:"Reed Aqueduct",hint:"Milo breaks into the west pump room and holds REED. Toto throws from the west aqueduct, then returns east and calls the lift while Milo stays on the plate. The ride releases Milo’s climb. Cross the high aqueduct and meet on the west bank.",
    spawn:[[16,6],[17,9]],chest:[1,3],
    floors:[[1,19,6],[0,7,3],[13,16,3],[0,20,9],[0,1,4,"%"],[20,20,1],[20,20,2]],
    stations:[hold("reed","REED",1,[5,9]),shot("water","WATER",[4,6],[8,6],"reed"),
      {id:"car",kind:"ride",title:"LIFT",who:0,at:[18,6],needs:["water","reed"],lift:"east-car"}],
    ladders:[up(3,9,6,["car"]),up(5,6,3,["car"])],spans:[bridge(8,12,3,"car")],
    lifts:[{id:"east-car",x:17,y:6,w:3,y2:3,guardedShaft:true}],
    breaks:[{x:9,y:7,h:2}],gems:[[6,9],[12,6],[15,3]]},
  {name:"Roots Above Stone",hint:"Toto goes under the roots and opens the rock lane. Milo pushes the stone into its socket. Take the left ladder and cross the high roots.",
    spawn:[[2,6],[2,9]],chest:[17,3],floors:[[0,14,6],[17,20,6],[1,20,3],[0,20,9],[5,8,4]],
    stations:[seal("root","ROOT",0,[13,6]),stone("stone","STONE",[15,9],"root")],
    ladders:[up(12,9,6,["stone"]),up(2,6,3,["stone"],0),up(11,6,3,["stone"])],shutters:[[10,7,2,"root"]],
    boxes:[{x:7,y:7,big:true}],gems:[[4,9],[10,6],[16,3]]},
  {name:"The Canopy Detour",hint:"Toto crosses the high canopy to drop the left ladder. Milo crosses the service deck and powers a return bridge from the middle landing.",
    spawn:[[2,3],[18,9]],chest:[16,6],floors:[[0,17,3],[0,8,6],[13,20,6],[0,20,9]],
    stations:[seal("leaf","LEAF",0,[17,3]),plate("deck","DECK",[6,6],"leaf")],
    ladders:[up(2,9,6,["leaf"]),up(3,6,3,["deck"])],spans:[bridge(9,12,6,"deck")],
    gems:[[8,9],[7,3],[14,6]]},
  {name:"Lantern Collector",hint:"Toto opens the right shaft, then crosses the roof. Milo hits the moon plate below to open the roof shutter. Meet on the far roof after lighting its lantern.",
    spawn:[[2,6],[2,9]],chest:[1,3],floors:[[0,7,6],[10,20,6],[0,20,3],[0,20,9]],
    stations:[seal("shaft","SHAFT",0,[5,6]),plate("moon","MOON",[16,9],"shaft"),seal("lamp","LAMP",0,[5,3],"moon")],
    ladders:[up(19,9,6,["shaft"]),up(18,6,3,["shaft"])],spans:[bridge(8,9,6,"shaft")],
    shutters:[[10,0,3,"moon"]],gems:[[8,9],[14,6],[13,3]]},
  {name:"The Twin Banks",hint:"Milo pushes the counterweight west into its cradle. Return to the middle and give Toto a head-step onto the high ledge. Toto throws across to the east catch, then visits the far terrace to open Milo’s climb and the return bridge. Meet at the chest back on the west bank.",
    spawn:[[7,9],[6,9]],chest:[1,3],
    floors:[[0,20,9],[11,14,5],[16,20,6],[0,7,3],[12,20,3],[0,2,4],[0,1,5],[20,20,7]],
    stations:[stone("bank","BANK",[1,9]),shot("moor","MOOR",[13,5],[17,6],"bank"),seal("return","RETURN",0,[17,6],"moor")],
    ladders:[up(19,9,6,["return"]),up(18,6,3,["return"])],spans:[bridge(8,11,3,"return")],
    boxes:[{x:3,y:7,big:true}],gems:[[3,9],[14,5],[10,3]]},
  {name:"Copper Sluice",hint:"Toto passes under the stained arch and shoots the sluice switch. Milo operates the outlet below. The deck rises on the east; claim the chest on the west.",
    spawn:[[18,6],[2,9]],chest:[1,3],floors:[[0,20,6],[0,9,3],[14,20,3],[0,20,9],[12,15,4,"%"]],
    stations:[shot("sluice","SLUICE",[10,6],[6,6]),plate("outlet","OUTLET",[16,9],"sluice")],
    ladders:[up(18,9,6,["outlet"]),up(18,6,3,["outlet"])],spans:[bridge(10,13,3,"outlet")],
    shutters:[[9,7,2,"sluice"]],gems:[[6,9],[11,6],[16,3]]},
  {name:"Kite Ledger",hint:"Milo breaks the lower block and raises Toto’s ladder. Toto walks the middle tier west, climbs back up, and releases Milo’s roof ladder from across the room.",
    spawn:[[18,6],[18,9]],chest:[17,3],floors:[[0,19,6],[0,20,3],[0,20,9]],
    stations:[plate("kite","KITE",[5,9]),seal("tail","TAIL",0,[4,6],"kite"),seal("return","RETURN",0,[15,3],"tail")],
    ladders:[up(2,6,3,["tail"],0),up(6,9,6,["return"]),up(3,6,3,["return"])],
    breaks:[{x:11,y:7,h:2}],gems:[[8,9],[10,6],[8,3]]},
  {name:"The Empty Cage",hint:"Toto shoots the cage catch from above. Milo sends the weight through the lower corridor, then follows the ladder up. Return left across the roof.",
    spawn:[[3,6],[3,9]],chest:[1,3],floors:[[0,19,6],[0,20,3],[0,20,9]],
    stations:[shot("cage","CAGE",[15,6],[18,6]),stone("weight","WEIGHT",[16,9],"cage"),seal("roof","ROOF",0,[6,6],"weight")],
    ladders:[up(13,9,6,["weight"]),up(17,6,3,["roof"])],shutters:[[12,7,2,"cage"]],
    boxes:[{x:8,y:7,big:true}],gems:[[5,9],[10,6],[12,3]]},
  {name:"Ivory Backtrack",hint:"Toto starts high and must drop to the lower east balcony after lighting the ridge. Milo uses the newly powered ladder on the east, crosses the balcony, and releases the return bridge.",
    spawn:[[3,3],[18,9]],chest:[1,6],floors:[[0,17,3],[0,6,6],[11,20,6],[0,20,9]],
    stations:[seal("ridge","RIDGE",0,[15,3]),plate("return","RETURN",[13,6],"ridge"),seal("ivory","IVORY",0,[18,6],"return")],
    ladders:[up(16,9,6,["ridge"])],spans:[bridge(7,10,6,"ivory")],
    breaks:[{x:15,y:7,h:2}],gems:[[18,9],[8,3],[12,6]]},
  {name:"Two Suns Below",hint:"Toto stays on SUN while Milo pushes the stone west into its socket. Once the stone holds the shutter open, return to the east ladder and cross the roof.",
    spawn:[[5,6],[18,9]],chest:[1,3],floors:[[0,8,6],[11,20,6],[0,20,3],[0,20,9]],
    stations:[hold("sun","SUN",0,[2,6]),stone("weight","WEIGHT",[5,9],"sun"),seal("beam","BEAM",0,[14,6],"weight")],
    ladders:[up(19,9,6,["weight"]),up(18,6,3,["beam"])],spans:[bridge(9,10,6,"weight")],
    boxes:[{x:11,y:7,big:true}],shutters:[[8,7,2,"sun","weight"]],gems:[[15,9],[6,6],[11,3]]},
  {name:"Rain on Glass",hint:"Milo opens the stair from below. Toto crosses the rain gallery, circles back for the western target, and splits the glass shutter to let both reach the upper path.",
    spawn:[[16,6],[4,9]],chest:[17,3],floors:[[0,19,6],[0,6,3],[11,20,3],[0,20,9],[4,6,4,"%"]],
    stations:[plate("rain","RAIN",[16,9]),seal("glass","GLASS",0,[13,6],"rain"),shot("spill","SPILL",[8,6],[11,6],"glass")],
    ladders:[up(18,9,6,["rain"]),up(2,6,3,["spill"],0),up(8,6,3,["spill"])],spans:[bridge(7,10,3,"spill")],
    shutters:[[10,4,2,"rain"]],gems:[[7,9],[14,6],[14,3]]},
  {name:"The Hanging Garden",hint:"Toto lights the upper bloom. Milo crosses underneath to open the return climb. Toto comes down to the seed seal, then both take the middle crossing home.",
    spawn:[[2,3],[2,9]],chest:[1,6],floors:[[0,17,3],[0,6,6],[12,20,6],[0,20,9]],
    stations:[seal("bloom","BLOOM",0,[15,3]),plate("seed","SEED",[17,9],"bloom"),seal("garden","GARDEN",0,[15,6],"seed")],
    ladders:[up(17,9,6,["seed"]),up(16,6,3,["seed"])],spans:[bridge(7,11,6,"garden")],
    shutters:[[12,7,2,"bloom"]],gems:[[9,9],[9,3],[16,6]]},
  {name:"The Bent Stair",hint:"Toto’s shot opens the stone bay. Milo slides its block out of the way, then crosses back west to the stair. Toto takes the upper climb first and opens the last shutter.",
    spawn:[[17,6],[2,9]],chest:[17,3],floors:[[0,20,6],[0,20,3],[0,20,9]],
    stations:[shot("bay","BAY",[14,6],[10,6]),stone("bend","BEND",[17,9],"bay"),seal("star","STAR",0,[4,3],"bend")],
    ladders:[up(2,9,6,["bend"]),up(3,6,3,["bend"])],shutters:[[11,7,2,"bay"],[11,0,3,"star"]],
    boxes:[{x:6,y:7,big:true}],gems:[[8,9],[9,6],[13,3]]},
  {name:"The Moon Relay",hint:"Toto’s first target opens Milo’s path. Milo powers the moon ladder. Toto climbs to hit the roof target, then both cross the extendable roof and return to the chest.",
    spawn:[[2,6],[2,9]],chest:[17,3],floors:[[0,20,6],[0,8,3],[14,20,3],[0,20,9]],
    stations:[shot("one","SUN",[10,6],[14,6]),plate("moon","MOON",[17,9],"one"),shot("two","STAR",[6,3],[8,3],"moon")],
    ladders:[up(19,9,6,["moon"]),up(2,6,3,["moon"])],spans:[bridge(9,13,3,"two")],
    shutters:[[10,7,2,"one"]],gems:[[6,9],[15,6],[15,3]]},
  {name:"Sunken Assembly",hint:"Milo removes the first obstruction. Toto opens the stone lane from across the gallery. The stone powers the ladder, and Toto’s upper seal reconnects the two banks.",
    spawn:[[18,6],[18,9]],chest:[17,3],floors:[[0,20,6],[0,6,3],[12,20,3],[0,20,9]],
    stations:[seal("drain","DRAIN",0,[5,6]),stone("stone","STONE",[3,9],"drain"),seal("join","JOIN",0,[4,3],"stone")],
    ladders:[up(6,9,6,["stone"]),up(3,6,3,["stone"])],spans:[bridge(7,11,3,"join")],
    breaks:[{x:14,y:7,h:2}],boxes:[{x:9,y:7,big:true}],shutters:[[6,7,2,"drain"]],
    gems:[[16,9],[11,6],[14,3]]},
  {name:"The Opposite Bank",hint:"Toto drops from the roof and holds the BANK plate. Milo crosses below, powers the eastern stair, and lights JOIN. Toto can then leave the plate.",
    spawn:[[17,3],[2,9]],chest:[1,6],floors:[[4,20,3],[0,7,6],[12,20,6],[0,20,9]],
    stations:[hold("bank","BANK",0,[2,6]),plate("east","EAST",[17,9],"bank"),seal("join","JOIN",1,[14,6],"east")],
    ladders:[up(19,9,6,["east"])],spans:[bridge(8,11,6,"join")],
    shutters:[[11,7,2,"bank","east"]],gems:[[7,9],[10,3],[15,6]]},
  {name:"The Sunstone Vault",hint:"Toto opens the weight lane and Milo sets the stone. Return west and climb to the roof. Milo holds the SUN plate while Toto throws at the vault target; cross together when the bridge locks.",
    spawn:[[2,6],[2,9]],chest:[17,3],floors:[[0,20,6],[0,8,3],[14,20,3],[0,20,9],[9,12,4,"%"]],
    stations:[seal("lane","LANE",0,[16,6]),stone("weight","WEIGHT",[17,9],"lane"),hold("sun","SUN",1,[3,3],"weight"),shot("vault","VAULT",[6,3],[8,3],"sun")],
    ladders:[up(3,9,6,["weight"]),up(2,6,3,["weight"])],spans:[bridge(9,13,3,"vault")],
    shutters:[[13,7,2,"lane"]],breaks:[{x:6,y:7,h:2}],boxes:[{x:9,y:7,big:true}],gems:[[8,9],[13,6],[15,3]]},
];

function build(d:Draft,index:number):Route {
  const tiles=Array.from({length:10},()=>Array<string>(21).fill("."));
  for(const [a,b,y,k="#"] of d.floors)for(let x=a;x<=b;x++)tiles[y][x]=k;
  for(const l of d.ladders){
    for(let x=l.at-1;x<=l.at+1;x++)if(x>=0&&x<21)tiles[l.to][x]="=";
  }
  const shutters=d.shutters??[];
  const spawn=(s:Site):[number,number]=>[s[0],s[1]-1];
  return {
    level:{id:"JT"+(index+7).toString().padStart(2,"0"),name:d.name,hint:d.hint,tiles:tiles.map(r=>r.join("")),
      spawns:{small:spawn(d.spawn[0]),big:spawn(d.spawn[1])},
      exit:{x:d.chest[0],y:d.chest[1]-3,w:4,h:3},stars:d.gems.map(([x,y])=>({x,y:y-1})),
      doors:shutters.map(([x,y,h],i)=>({id:"route-"+i,x,y,h})),boxes:d.boxes,breaks:d.breaks,lifts:d.lifts,solve:[]},
    stations:d.stations,ladders:d.ladders,spans:d.spans??[],
    links:Object.fromEntries([...shutters.map((s,i)=>["route-"+i,s[4]?[s[3],s[4]]:[s[3]]]),
      ...d.stations.filter(p=>p.lift).map(p=>[p.lift!,[p.id]])]),
    finish:d.finish??d.stations.filter(s=>s.kind!=="hold").map(s=>s.id),
  };
}
export const templeRoutes=drafts.map(build);
