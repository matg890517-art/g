/// <reference types="vite/client" />
// Art kept in the source for later chapters but not drawn by any room yet stays out of the build.
const urls=import.meta.glob<string>(["./art/painted-*.webp",
  "!./art/painted-boost.webp", "!./art/painted-coconut.webp", "!./art/painted-courtyard-crate.webp",
  "!./art/painted-guide-headstep.webp", "!./art/painted-guide-throw.webp", "!./art/painted-jungle-snake.webp",
  "!./art/painted-ledge.webp", "!./art/painted-milo-hold-a.webp", "!./art/painted-milo-hold-b.webp",
  "!./art/painted-milo-pickup.webp", "!./art/painted-milo-toss-recover.webp", "!./art/painted-milo-toss-release.webp",
  "!./art/painted-milo-toss-wind.webp", "!./art/painted-relic.webp", "!./art/painted-rope-ladder.webp",
  "!./art/painted-ruins-deck.webp", "!./art/painted-shutter.webp", "!./art/painted-temple-gallery.webp",
  "!./art/painted-temple-interior.webp", "!./art/painted-temple-lower.webp", "!./art/painted-terrain-rootwalk.webp"],
  {eager:true,query:"?url",import:"default"});
const images=new Map<string,HTMLImageElement>();
let ready:Promise<void>|undefined;
export function loadPainted(){
  return ready??=Promise.all(Object.entries(urls).map(async ([name,url])=>{
    const img=new Image();img.src=url;await img.decode();
    images.set(name.split("/").pop()!.slice(8,-5),img);
  })).then(()=>{});
}
export const hasPainted=(key:string)=>images.has(key);
export function painted(g:CanvasRenderingContext2D,key:string,x:number,y:number,w:number,h:number){
  const img=images.get(key);if(img&&w>0&&h>0)g.drawImage(img,x,y,w,h);
}
// Crop a short stone ledge from the atlas instead of squeezing all the
// carving into a narrow strip; collision still defines the destination size.
export function paintedPlatform(g:CanvasRenderingContext2D,key:string,x:number,y:number,w:number,h:number){
  const img=images.get(key);if(!img||w<=0||h<=0)return;
  const crop=Math.min(img.width,img.height*(w/h)*1.18);
  g.drawImage(img,(img.width-crop)/2,0,crop,img.height,x,y,w,h);
}
export function paintedAtHeight(g:CanvasRenderingContext2D,key:string,x:number,floor:number,h:number,align:"left"|"center"|"right"="center"){
  const img=images.get(key);if(!img)return;
  const w=h*img.width/img.height;
  g.drawImage(img,align==="left"?x:align==="right"?x-w:x-w/2,floor-h,w,h);
}
export function paintedCover(g:CanvasRenderingContext2D,key:string,w:number,h:number){
  const img=images.get(key);if(!img)return;
  const scale=Math.max(w/img.width,h/img.height);
  g.drawImage(img,(w-img.width*scale)/2,(h-img.height*scale)/2,img.width*scale,img.height*scale);
}
export const treasureReadyAt=.55;
export function treasureArt(g:CanvasRenderingContext2D,x:number,floor:number,open:boolean,width:number) {
  const w=Math.min(62,width*.74);
  paintedAtHeight(g,open?"chest-open":"chest-closed",x,floor,w*(open?.72:.56));
}
