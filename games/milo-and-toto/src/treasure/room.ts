// A puzzle room: the plain rule simulation (sim/world.ts) plus what the drawing code needs to know
// about it (what Milo is kicking, who stands on a plate, who rides a lift). No room has special code:
// every room is data in src/levels/levels.json.
import { guardRect, rectHit, T, World } from "../sim/world";
import { TILE, type CharInput, type CharState, type LevelDef } from "../sim/types";
import type { MotionContext } from "./choreography";
import { stackPair } from "./stack";

export const inputs=():[CharInput,CharInput]=>[{L:false,R:false,J:false,K:false},{L:false,R:false,J:false,K:false}];

export class Room extends World {
  constructor(level:LevelDef){super(level);}

  /** Toto standing still on a light plate: the actors show him holding it. */
  totoPlate():MotionContext["totoPlate"]{
    const [t,m]=this.s.chars;
    if(!t.grounded)return;
    const index=(this.lv.buttons??[]).findIndex((b,i)=>!b.heavy&&this.s.pressed[i]
      &&t.y+t.h===(b.y+1)*TILE&&t.x+t.w>b.x*TILE+4&&t.x<(b.x+1)*TILE-4);
    if(index<0)return;
    return {index,towardMilo:m.x+m.w/2<t.x+t.w/2?-1:1};
  }

  /** What Milo's kick will meet: drives the kick animation. */
  kickTarget(c:CharState):MotionContext["kick"]{
    const reach=T.kickReach, hx=c.face>0?c.x+c.w:c.x-reach, hy=c.y+14, hh=c.h-14;
    for(const g of this.s.guards){
      const r=guardRect(g);
      if(g.mode!=="ko"&&rectHit(hx,hy,reach,hh,r.x,r.y,r.w,r.h))return "guardian";
    }
    for(const b of this.s.boxes)if(!b.gone&&!b.big&&rectHit(hx,hy,reach,hh,b.x,b.y,b.w,b.h))return "box";
    return "door";
  }

  liftUnder(c:CharState){
    return this.s.lifts.find(l=>c.y+c.h===l.y&&c.x+c.w>l.x&&c.x<l.x+l.w);
  }

  motionContext(c:CharState):MotionContext{
    const pair=stackPair(this.s.chars);
    const feet=c.y+c.h;
    const supported=(x:number)=>this.tileAt(Math.floor(x/TILE),Math.floor(feet/TILE))>0;
    const edge=c.grounded&&feet%TILE===0&&(supported(c.x+2)!==supported(c.x+c.w-3));
    const pushed=c.pushing?this.s.boxes.find(b=>!b.gone&&(c.face===1?c.x+c.w===b.x:c.x===b.x+b.w)
      &&c.y<b.y+b.h&&c.y+c.h>b.y):undefined;
    const plate=(this.lv.buttons??[]).findIndex((b,i)=>this.s.pressed[i]&&c.grounded&&feet===(b.y+1)*TILE
      &&c.x+c.w>b.x*TILE+4&&c.x<(b.x+1)*TILE-4);
    const mate=this.s.chars[c.who===1?0:1];
    const exitWait=c.inExit&&!mate.inExit?(mate.x+mate.w/2<c.x+c.w/2?-1:1) as 1|-1:undefined;
    return {
      edge,exitWait,
      totoPlate:c.who===0?this.totoPlate():undefined,
      caught:this.s.caught?.who===c.who,
      lift:!!this.liftUnder(c),
      kick:c.who===1&&c.kickT?this.kickTarget(c):undefined,
      pushSmall:!!pushed&&!pushed.big,
      plate:plate<0?undefined:this.lv.buttons![plate].heavy?"heavy":"light",
      stack:pair,loaded:pair?.base===c.who,onPartner:pair?.top===c.who,
    };
  }

  /** Toto in a one-tile tunnel: the drawing is clipped to the tunnel. */
  inLowPassage(x:number,y:number,w:number,feet:number){
    const row=Math.round(feet/TILE);
    if(Math.abs(feet-row*TILE)>1||y<(row-1)*TILE)return false;
    const a=Math.floor((x+1)/TILE),b=Math.floor((x+w-1)/TILE);
    return this.tileAt(a,row-2)===1||this.tileAt(b,row-2)===1;
  }
}
