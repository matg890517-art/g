// Original faceted cavern silhouettes. Background crystals never imply collision.
type XY=[number,number];
const polygon=(g:CanvasRenderingContext2D,points:XY[],color:string|CanvasGradient)=>{
  g.beginPath();for(const [i,[x,y]] of points.entries())i?g.lineTo(x,y):g.moveTo(x,y);
  g.closePath();g.fillStyle=color;g.fill();
};
const rand=(i:number)=>{const s=Math.sin(i*91.31+2.7)*42178.345;return s-Math.floor(s);};

function shard(g:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,a:number,palette:string[],alpha:number){
  g.save();g.globalAlpha=alpha;g.translate(x,y);g.rotate(a);
  const [dark,core,edge,shine]=palette;
  const points:XY[]=[[-.46*w,0],[-.50*w,-h*.64],[-.10*w,-h],[.27*w,-h*.89],[.47*w,-h*.56],[.39*w,0]];
  polygon(g,points,core);
  polygon(g,[points[0],points[1],points[2],[.05*w,-h*.58],[.10*w,0]],dark);
  polygon(g,[points[2],points[3],points[4],[.05*w,-h*.58]],shine);
  polygon(g,[[.05*w,-h*.58],points[4],points[5],[.10*w,0]],edge);
  g.strokeStyle=shine;g.lineWidth=.7;g.beginPath();g.moveTo(-.11*w,-h*.98);g.lineTo(.05*w,-h*.58);g.lineTo(.10*w,-h*.24);g.stroke();
  g.restore();
}

export function paintCrystal(g:CanvasRenderingContext2D,w:number,h:number){
  const scene=g.createLinearGradient(0,0,0,h);
  scene.addColorStop(0,"#101127");scene.addColorStop(.54,"#222d59");scene.addColorStop(1,"#11152e");
  g.fillStyle=scene;g.fillRect(0,0,w,h);
  const hollow=g.createRadialGradient(w*.49,h*.48,6,w*.49,h*.48,w*.53);
  hollow.addColorStop(0,"#478eb49c");hollow.addColorStop(.45,"#3842886e");hollow.addColorStop(1,"#10112400");
  g.fillStyle=hollow;g.fillRect(0,0,w,h);
  const blue=["#193254","#347998","#4594b5","#8eddff"];
  const violet=["#402852","#784a9d","#9b5cab","#f0a5ef"];
  const pale=["#334875","#5d7eae","#758dba","#bdddff"];
  for(let i=0;i<25;i++){
    const x=Math.floor(i*w/24), top=rand(i+20)*65+10, bottom=h-(rand(i+10)*57+12), width=15+rand(i+80)*24;
    polygon(g,[[x-width,0],[x+width*.67,0],[x+width,top],[x+width*.25,top+38],[x-width*.52,top+23]],i%3?"#222a52":"#293459");
    polygon(g,[[x-width,h],[x-width*.78,bottom],[x-width*.12,bottom-17-i%7],[x+width*.39,bottom+8],[x+width,h]],i%2?"#293456":"#202744");
  }
  for(let i=0;i<38;i++){
    const x=rand(i+155)*w,y=h*.55+rand(i+132)*h*.36,height=8+rand(i+105)*47;
    shard(g,x,y,6+rand(i+77)*16,height,(rand(i+48)-.5)*.65,[blue,violet,pale][i%3],.19+rand(i+62)*.17);
  }
  const arch=g.createLinearGradient(0,0,0,h*.65);
  arch.addColorStop(0,"#111127");arch.addColorStop(1,"#2c2a51");
  polygon(g,[[0,0],[w,0],[w,123],[w-37,77],[w-104,43],[w-172,28],[w*.55,36],[w*.40,28],[149,44],[73,65],[20,126],[0,165]],arch);
  polygon(g,[[0,125],[34,63],[79,55],[51,94],[43,143],[0,192]],"#191d3a");
  polygon(g,[[w,104],[w-43,70],[w-73,55],[w-52,103],[w-34,133],[w,173]],"#252549");
  for(let i=0;i<12;i++){
    const left=i<6,j=i%6,x=left?7+j*13:w-12-j*14;
    shard(g,x,h*.88+j%3*8,12+j%3*4,47+rand(i+29)*68,(left?1:-1)*(j-2)*.15,i%3?violet:blue,.75-j*.054);
  }
  for(let i=0;i<8;i++){
    const x=30+i*88+(rand(i)*19);
    shard(g,x,14+rand(i+13)*15,10+rand(i+75)*10,22+rand(i+24)*35,Math.PI+(rand(i+17)-.5)*.29,i%2?blue:violet,.63);
  }
  const shade=g.createLinearGradient(0,h*.60,0,h);shade.addColorStop(0,"#10112900");shade.addColorStop(1,"#101129b0");
  g.fillStyle=shade;g.fillRect(0,h*.60,w,h*.40);
}
