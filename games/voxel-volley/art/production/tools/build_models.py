import trimesh as t, numpy as np, math, json
from pathlib import Path
R=Path(__file__).resolve().parents[1];M=R/'models';M.mkdir(exist_ok=True)
# Original simple modular geometry. Y up, +Z front. each part a named node, origin/pivot represented by group.
def rgba(h):return [int(h[i:i+2],16) for i in (1,3,5)]+[255]
def box(scene,name,size,center,color,parent='world',rotation=None):
 m=t.creation.box(extents=size);m.visual.face_colors=rgba(color);T=np.eye(4);T[:3,3]=center
 if rotation is not None:T[:3,:3]=rotation
 scene.add_geometry(m,node_name=name,geom_name=name,parent_node_name=parent,transform=T)
def node(s,n,p,xyz):
 T=np.eye(4);T[:3,3]=xyz;s.graph.update(frame_to=n,frame_from=p,matrix=T)
def export(s,n,desc):
 (M/(n+'.glb')).write_bytes(s.export(file_type='glb')); return dict(path='models/'+n+'.glb',description=desc,nodes=list(s.graph.nodes),units='arbitrary game units',up='+Y',forward='+Z')
meta=[]
for kind,body,light,shade in [('player','#879B19','#B5C837','#59680B'),('enemy','#C82F32','#F55D54','#82242C'),('blue','#6E80B6','#A5B4DD','#425477')]:
 s=t.Scene();node(s,'hull','world',[0,0,0]);node(s,'turret_pivot','hull',[0,1.57,-.12]);node(s,'barrel_pivot','turret_pivot',[0,.38,.54]);
 box(s,'chassis',(2.1,.55,3.25),(0,.93,0),shade,'hull');box(s,'upper_armor',(2.36,.36,3.1),(0,1.38,0),body,'hull');box(s,'front_glacis',(1.9,.24,.62),(0,1.51,1.22),light,'hull');box(s,'rear_deck',(1.8,.18,.52),(0,1.56,-1.18),body,'hull');
 for side in [-1,1]:
  tag='L' if side<0 else 'R';x=side*1.14;node(s,'track_'+tag,'hull',[x,.55,0]);p='track_'+tag
  box(s,'track_core_'+tag,(.49,.78,3.14),(0,0,0),'#2C2639',p)
  for i in range(10):
   z=-1.35+i*.30;box(s,f'tread_top_{tag}_{i}',(.54,.16,.27),(0,.40,z),'#463B50',p);box(s,f'tread_bottom_{tag}_{i}',(.54,.16,.27),(0,-.40,z),'#3D3142',p)
  for z in [-1.55,1.55]:box(s,f'end_{tag}_{z}',(.54,.52,.22),(0,0,z),'#534657',p)
  for i,z in enumerate([-1.02,0,1.02]):
   wn=f'wheel_{tag}_{i}';node(s,wn,p,[side*.26,0,z]);box(s,wn+'_rim',(.14,.60,.70),(0,0,0),'#A29BAE',wn);box(s,wn+'_hub',(.155,.28,.32),(side*.025,0,0),'#5A526A',wn)
  box(s,'fender_'+tag,(.50,.22,2.86),(x,1.36,0),light,'hull');box(s,'lamp_'+tag,(.39,.27,.16),(side*.84,1.37,1.65),'#FFB22B','hull');box(s,'tail_'+tag,(.31,.19,.14),(side*.84,1.35,-1.64),'#FA5037','hull')
 box(s,'turret_ring',(1.30,.17,1.34),(0,.09,0),shade,'turret_pivot');box(s,'turret_armor',(1.47,.62,1.41),(0,.43,0),body,'turret_pivot');box(s,'turret_roof',(1.20,.14,1.20),(0,.80,0),light,'turret_pivot');box(s,'hatch',(.54,.13,.52),(-.23,.92,-.23),body,'turret_pivot');
 # star-shaped emblem on side made with polygon mesh triangulation fan
 for side in [-1,1]:
  verts=[[side*.738,.43,0]]+[[side*.742,.43+(.23 if j%2==0 else .11)*math.cos(j*math.pi/5),(.23 if j%2==0 else .11)*math.sin(j*math.pi/5)] for j in range(10)]
  mesh=t.Trimesh(vertices=verts,faces=[[0,j+1,(j+1)%10+1] for j in range(10)],process=False);mesh.visual.face_colors=rgba('#FFF4DC');s.add_geometry(mesh,node_name='star_'+str(side),geom_name='star_'+str(side),parent_node_name='turret_pivot')
 box(s,'mantlet',(.65,.59,.30),(0,0,.02),shade,'barrel_pivot');box(s,'cannon_shaft',(.31,.31,1.27),(0,0,.76),body,'barrel_pivot');box(s,'cannon_band',(.39,.39,.19),(0,0,1.37),light,'barrel_pivot')
 # hollow square muzzle: four separate solid walls, not a black decal
 for sign in [-1,1]:
  box(s,'muzzle_x_'+str(sign),(.095,.47,.38),(sign*.187,0,1.52),light,'barrel_pivot');box(s,'muzzle_y_'+str(sign),(.28,.095,.38),(0,sign*.187,1.52),light,'barrel_pivot')
 meta.append(export(s,'tank_'+kind,'Modular voxel tank; hull, turret yaw and barrel pitch pivots; separately named wheels and track shoes. Neutral horizontal barrel.'))
# Independent destructible bricks and prop models
for name,desc,parts in [
 ('sandstone_brick','One independent destructible brick',[((.95,.48,.49),(0,.24,0),'#E9A05B')]),
 ('sandstone_wall','Each brick is separate; staggered joints',[( (.92,.46,.48),(x+(0.24 if y%2 else 0),.23+y*.48,0),['#E9A05B','#F3B16B','#D98A4B'][(x+y)%3]) for y in range(4) for x in range(-2,3)]),
 ('stone_blocks','Three gray cubes',[((.8,.8,.8),(-.42,.4,0),'#9597B8'),((.8,.8,.8),(.42,.4,0),'#858AA8'),((.8,.8,.8),(0,1.2,0),'#AEB1D0')]),
 ('grass_blocks','Stacked green cubes',[((.8,.8,.8),(x,.4+y*.8,z),'#72B927' if (x+y)%2==0 else '#8BCC2B') for x,z,y in [(-.4,0,0),(.4,0,0),(0,.7,0),(0,0,1)]]),
 ('cactus','Voxel cactus with independent arms',[((.48,2,.48),(0,1,0),'#76B92A'),((.43,.92,.43),(-.58,.94,0),'#91CB31'),((.62,.34,.4),(-.35,.64,0),'#76B92A'),((.43,1.18,.43),(.58,1.32,0),'#8AC72B'),((.62,.34,.4),(.35,.90,0),'#76B92A')]),
 ('canyon_pillar','Stepped red sandstone column',[((2.1,1.4,2.1),(0,.7,0),'#C85534'),((1.7,1.5,1.7),(.10,2.15,0),'#DB683B'),((1.2,1.3,1.2),(.17,3.55,0),'#E58143'),((.8,.6,.8),(.2,4.5,0),'#F29A51')]),
 ('road_tile','Four by four orange checkered road slab',[((.98,.30,.98),(x-.0,.15,z), '#F3B04D' if (x+z)%2==0 else '#D67B37') for x in range(-2,2) for z in range(-2,2)]),
 ('grass_island','Floating grass island top and soil blocks',[((.96,.45,.96),(x,.0,z),'#79C42B') for x in range(-2,3) for z in range(-2,3)]+[((.96,.9,.96),(x,-.65,z),'#BD6034') for x in range(-2,3) for z in range(-2,3)]+[((.96,.95,.96),(x,-1.55,z),'#994A32') for x in range(-1,2) for z in range(-1,2)]),
 ('flag','Flag on green base',[((.9,.24,.9),(0,.12,0),'#71B82B'),((.14,2,.14),(0,1.1,0),'#85512F'),((.97,.66,.10),(.49,1.84,0),'#E44937')]),
 ('shell','Simple gold shell, +Z forward',[((.26,.26,.48),(0,0,0),'#816047'),((.24,.24,.20),(0,0,.33),'#FFBC27')]),
 ('debris_cube','Single voxel debris unit',[((.3,.3,.3),(0,.15,0),'#E58A3C')])]:
 s=t.Scene()
 for i,(size,center,color) in enumerate(parts):box(s,f'{name}_{i:02d}',size,center,color)
 meta.append(export(s,name,desc))
(M/'models.json').write_text(json.dumps(meta,indent=2));print('GLBs',len(meta))
for p in M.glob('*.glb'):
 s=t.load(p,force='scene');assert len(s.geometry)>0
