import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Vector3 } from 'three';
import { levels } from '../src/levels.ts';
import { CITY_ROAD_CLEARANCE, cityClearance, planUrbanCity } from '../src/urban-city.ts';

test('dense city blocks fit every authored route deterministically without occupying the road', () => {
  for (const level of levels) {
    const points: Vector3[] = [];
    const {loop,entry,exit} = level.course;
    for(const route of [loop,entry,...exit?[exit.path]:[]]){
      for(let step=0;step<=120;step++){
        const p=new Vector3();
        route.sample(step/120*route.length,p,new Vector3());
        points.push(p);
      }
    }
    const b=new Box3().setFromPoints(points);
    const {x:cx,z:cz}=b.getCenter(new Vector3());
    const bounds={cx,cz,width:b.max.x-b.min.x+13,depth:b.max.z-b.min.z+9.8};
    const center=new Box3().setFromPoints(points.slice(0,121)).getCenter(new Vector3());
    const gap=[{x:center.x,z:center.z,w:1.95,d:1.72}];
    const lots=planUrbanCity(bounds,points,gap,level.id,points.slice(0,121));
    const buildings=lots.filter(l=>l.kind==='block');
    assert.ok(buildings.length>=18,`Level ${level.id} has ${buildings.length} urban lots`);
    assert.deepEqual(lots,planUrbanCity(bounds,points,gap,level.id,points.slice(0,121)));
    for(const lot of lots) {
      assert.ok(points.every(p=>cityClearance(lot,p)+1e-9>=CITY_ROAD_CLEARANCE),`Level ${level.id} crosses a lane`);
      assert.ok(Math.abs(lot.x-cx)+lot.w/2<bounds.width/2);
      assert.ok(Math.abs(lot.z-cz)+lot.d/2<bounds.depth/2);
    }
    if(level.id===1) {
      const inside=buildings.filter(l=>Math.hypot(l.x-center.x,l.z-center.z)<3.5);
      const outside=buildings.some(l=>Math.hypot(l.x,l.z)>8);
      assert.ok(inside.length>=2&&outside,'Level 1 surrounds the loop and has multiple city blocks inside it');
    }
  }
});
