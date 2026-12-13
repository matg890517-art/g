import * as T from 'three';
import { ROAD_WIDTH } from './paths.ts';

export interface CityBounds { cx: number; cz: number; width: number; depth: number }
interface Point { x: number; z: number }
interface CityRect { x: number; z: number; w: number; d: number }
export interface CityLot extends CityRect {
  column: number; row: number; style: number; height: number;
  kind: 'block' | 'lane' | 'square';
}

const CELL = 2.13;
export const CITY_ROAD_CLEARANCE = ROAD_WIDTH / 2 + .24;
export function cityClearance(rect: CityRect, point: Point) {
  return Math.hypot(Math.max(0,Math.abs(point.x-rect.x)-rect.w/2),Math.max(0,Math.abs(point.z-rect.z)-rect.d/2));
}

function hash(seed:number,col:number,row:number) {
  let n = (seed * 19349663 ^ col * 73856093 ^ row * 83492791) >>> 0;
  n = Math.imul(n ^ n >>> 16, 0x45d9f3b);
  return (n ^ n >>> 16) >>> 0;
}

export function planUrbanCity(bounds: CityBounds, route: readonly Point[], reserved: readonly CityRect[], seed: number,
  loop: readonly Point[] = []) {
  const {cx,cz,width,depth}=bounds;
  const cols=Math.floor((width-1.9)/CELL),rows=Math.floor((depth-1.9)/CELL);
  const lots: CityLot[]=[];
  const left=cx-(cols-1)*CELL/2,back=cz-(rows-1)*CELL/2;
  function insideLoop(x:number,z:number) {
    let inside=false;
    for(let i=0,j=loop.length-1;i<loop.length;j=i++){
      const a=loop[i],b=loop[j];
      if((a.z>z)!==(b.z>z) && x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside;
    }
    return inside;
  }
  const available=(cell:CityRect)=>route.every(point=>cityClearance(cell,point)>=CITY_ROAD_CLEARANCE)
    && reserved.every(r=>Math.abs(cell.x-r.x)>=(cell.w+r.w)/2+.09||Math.abs(cell.z-r.z)>=(cell.d+r.d)/2+.09);
  for(let row=0;row<rows;row++)for(let column=0;column<cols;column++){
    const x=left+column*CELL,z=back+row*CELL;
    const cell={x,z,w:CELL-.05,d:CELL-.05};
    if(insideLoop(x,z)||!available(cell))continue;
    const key=hash(seed,column,row);
    const avenue=(column+2)%5===0 || (row+1)%5===0;
    const square=((column*3+row*7+seed)%13===0);
    const kind=avenue?'lane':square?'square':'block';
    let height=1.18+(key%5)*.44;
    // Limit façades from the default elevated camera's foreground sightline.
    for(const p of route){
      const depthFromCar=z-p.z;
      if(depthFromCar<=.24 || Math.abs(x-p.x-depthFromCar*.16)>1.35)continue;
      height=Math.min(height,Math.max(.83, .43 + (depthFromCar-.44)*.97));
    }
    if(z>cz+depth*.22)height=Math.min(height,1.78);
    lots.push({...cell,column,row,kind,style:key%12,height});
  }
  // Treat the cut-out islands as smaller urban parcels instead of an empty park.
  if(loop.length){
    const minX=Math.min(...loop.map(p=>p.x)),maxX=Math.max(...loop.map(p=>p.x));
    const minZ=Math.min(...loop.map(p=>p.z)),maxZ=Math.max(...loop.map(p=>p.z));
    const step=1.30,innerCols=Math.floor((maxX-minX)/step),innerRows=Math.floor((maxZ-minZ)/step);
    const x0=(maxX+minX-(innerCols-1)*step)/2,z0=(maxZ+minZ-(innerRows-1)*step)/2;
    for(let row=0;row<innerRows;row++)for(let column=0;column<innerCols;column++){
      const x=x0+column*step,z=z0+row*step,cell={x,z,w:1.23,d:1.23};
      if(!insideLoop(x,z)||!available(cell))continue;
      if(lots.some(other=>Math.abs(other.x-x)<(other.w+cell.w)/2+.03&&Math.abs(other.z-z)<(other.d+cell.d)/2+.03))continue;
      const key=hash(seed+19,column,row);
      lots.push({...cell,column,row,kind:'block',style:key%12,height:.88+(key%3)*.24});
    }
  }
  return lots;
}

interface BoxSpec { x:number; y:number; z:number; w:number; h:number; d:number; c:number }
const colors=[
  [0xebb182,0xb7b4d8,0x85bfbc,0xe2b967,0x83acce,0xce987f],
  [0xa3b2d6,0xc8a0bd,0x75a7ac,0xdbaf82,0xc2b4e2,0x80a9cb],
  [0xb6aead,0xbb9e83,0x8faab3,0xa0bfa8,0xd3ae72,0xb5b4ca],
];

export function renderUrbanCity(lots: readonly CityLot[], district:number) {
  const ground:BoxSpec[]=[],walls:BoxSpec[]=[],details:BoxSpec[]=[];
  const palette=colors[district]??colors[0];
  const box=(to:BoxSpec[],x:number,y:number,z:number,w:number,h:number,d:number,c:number)=>to.push({x,y,z,w,h,d,c});
  for(const lot of lots){
    const {x,z,w,d,style,kind,height}=lot;
    // Contiguous low stone parcels stop at the reserved asphalt ribbon.
    box(ground,x,.117,z,w,.047,d,kind==='lane'?0xc9c4b9:0xdfd4c3);
    if(kind==='lane'){
      // Local streets are quieter and narrower than the active track.
      const across=(lot.row+1)%5===0, down=(lot.column+2)%5===0;
      const minor=0x89969a;
      if(across && down){
        box(ground,x,.145,z,.94,.012,.94,minor);
        for(const side of [-1,1]){
          box(ground,x+side*(w+.94)/4,.145,z,(w-.94)/2,.012,.94,minor);
          box(ground,x,.145,z+side*(d+.94)/4,.94,.012,(d-.94)/2,minor);
        }
      }else{
        box(ground,x,.145,z,across?w:.94,.012,across?.94:d,minor);
        for(const n of [-.49,.49]) box(ground,x+(across?n:0),.154,z+(across?0:n),
          across?.28:.034,.007,across?.034:.28,0xe7ded2);
      }
      continue;
    }
    if(kind==='square'){
      box(ground,x,.158,z,1.82,.035,1.82,0x9dc779);
      box(ground,x,.183,z,1.83,.016,.23,0xe9d9b8);
      box(ground,x,.184,z,.23,.016,1.83,0xe9d9b8);
      for(const [dx,dz] of [[-.53,-.53],[.53,.53]]){
        box(details,x+dx,.23,z+dz,.45,.09,.40,0x6da562);
        box(details,x+dx,.34,z+dz,.29,.18,.31,0x8fbc55);
      }
      continue;
    }
    const bW=style%3===0?1.69:1.47,bD=style%4===0?1.60:1.40;
    const base=.154;
    const scale=Math.min(1,w/2.08,d/2.08);
    const piece=(target:BoxSpec[],px:number,py:number,pz:number,pw:number,ph:number,pd:number,c:number)=>
      box(target,x+(px-x)*scale,py,z+(pz-z)*scale,pw*scale,ph,pd*scale,c);
    const color=palette[style%palette.length];
    const trim=new T.Color(color).lerp(new T.Color(0xece5da),.38).getHex();
    const floor=style%4===1?0x9d7f75:0xac9e97;
    // A continuous sidewalk fronts a shop base; the upper stories step back slightly.
    piece(ground,x,.146,z,bW+.12,.018,bD+.14,0xc6baa9);
    piece(walls,x,base+.19,z,bW,.38,bD,floor);
    const upperH=height-.38;
    piece(walls,x,base+.38+upperH/2,z,bW-.08,upperH,bD-.08,color);
    piece(walls,x,base+height+.052,z,bW+.015,.10,bD+.015,0xe0ded8);
    piece(walls,x+.16,base+height+.16,z-.14,.39,.14,.30,0xaebac0);
    if(style%3===0)piece(walls,x-.31,base+height+.20,z-.21,.21,.24,.27,trim);
    const floors=Math.max(1,Math.min(5,Math.floor(upperH/.35)));
    for(let i=0;i<floors;i++){
      const y=base+.40+(i+.5)*(upperH-.04)/floors;
      const win=style%3===1?0x38586c:0x477782;
      for(const side of [-1,1]){
        for(const n of [-.34,.03,.40]){
          piece(details,x+n,y,z+side*(bD-.067)/2,.22,.19,.023,win);
          piece(details,x+side*(bW-.067)/2,y,z+n*.84,.023,.19,.20,win);
        }
        piece(details,x,y-.119,z+side*(bD-.046)/2,bW-.20,.026,.028,trim);
        piece(details,x+side*(bW-.046)/2,y-.119,z,.028,.026,bD-.20,trim);
      }
    }
    for(const side of [-1,1]) {
      piece(details,x-.28,base+.16,z+side*(bD+.012)/2,.27,.22,.026,0x527987);
      piece(details,x+.22,base+.16,z+side*(bD+.012)/2,.33,.22,.026,0xb7d5ca);
    }
    if(style%2===0){
      for(let stripe=-2;stripe<=2;stripe++)piece(details,x+stripe*.14,base+.31,z+(bD+.14)/2,.136,.055,.23,
        stripe%2===0?color:0xf6e2b1);
    }
    if(style%4!==0){
      const side=style%2===0?-1:1;
      piece(details,x+side*.83,.31,z+.78,.044,.31,.044,0x586371);
      piece(details,x+side*.83,.474,z+.78,.13,.09,.13,0xffe4a0);
    }
  }
  const group=new T.Group();
  group.name='Urban districts';
  const unit=new T.BoxGeometry(1,1,1);
  const material=new T.MeshStandardMaterial({color:0xffffff,roughness:.91});
  for(const [label,specs] of [['sidewalks',ground],['district buildings',walls],['windows and streetscape',details]] as const){
    if(!specs.length)continue;
    const mesh=new T.InstancedMesh(unit,material,specs.length);
    mesh.name=label;
    const helper=new T.Object3D(),paint=new T.Color();
    for(const [i,s] of specs.entries()){
      helper.position.set(s.x,s.y,s.z);
      helper.scale.set(s.w,s.h,s.d);helper.updateMatrix();
      mesh.setMatrixAt(i,helper.matrix);mesh.setColorAt(i,paint.setHex(s.c));
    }
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    mesh.receiveShadow=true;
    // Buildings have color/height separation without dark sun shadows over cars.
    group.add(mesh);
  }
  if(!group.children.length){unit.dispose();material.dispose();}
  return group;
}
