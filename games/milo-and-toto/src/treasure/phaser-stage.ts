import Phaser from "phaser";
import { View } from "./view";

export interface TreasureStage {
  frame:(deltaSeconds:number)=>void;
}

/**
 * Phaser owns the live gameplay canvas, scene, display list and frame clock.
 * The deterministic puzzle model remains independent of rendering and input.
 * Compose the painted layers into a CanvasTexture; there is no WebGL upload
 * and no second animation loop. HTML remains responsible for accessible UI.
 */
/** The room is 30 × 17 tiles of 32 px: a 960 × 544 logical stage. */
export const STAGE={width:960,height:544} as const;
export function mountTreasureStage(canvas:HTMLCanvasElement,hooks:TreasureStage):Promise<View>{
  return new Promise((resolve,reject)=>{
    const {width,height}=STAGE;
    // Keep the simulation fixed, but size both render surfaces to the displayed pixels.
    const maxPixels=4_200_000;
    class JungleTempleScene extends Phaser.Scene {
      private view?:View;
      private fit?:()=>void;
      constructor(){super("jungle-temple");}
      create(){
        const tex=this.textures.createCanvas("jungle-temple-layer",width,height);
        if(!tex){reject(new Error("Could not start the Jungle Temple texture"));return;}
        const layer=tex.getCanvas();
        const layerImage=this.add.image(0,0,tex.key).setOrigin(0);
        let dirty=true,lastDpr=0;
        const observer=new ResizeObserver(()=>{dirty=true;});
        observer.observe(canvas);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>observer.disconnect());
        this.fit=()=>{
          const dpr=window.devicePixelRatio||1;
          if(!dirty&&lastDpr===dpr)return;
          lastDpr=dpr;dirty=false;
          const bounds=canvas.getBoundingClientRect();
          if(bounds.width<1||bounds.height<1)return; // Hidden on the title screen.
          const scale=Math.min(dpr,Math.sqrt(maxPixels/(bounds.width*bounds.height)));
          const w=Math.max(1,Math.round(bounds.width*scale));
          const h=Math.max(1,Math.round(bounds.height*scale));
          if(w===tex.width&&h===tex.height)return;
          tex.setSize(w,h);
          layerImage.setSizeToFrame();
          this.scale.resize(w,h);
        };
        const view=new View(layer,width,height);
        void view.load().then(()=>{
          this.view=view;
          resolve(view);
        },reject);
      }
      update(_time:number,delta:number){
        if(this.view){this.fit?.();hooks.frame(Math.min(.10,delta/1000));}
      }
    }
    new Phaser.Game({
      type:Phaser.CANVAS,canvas,backgroundColor:"#18382e",
      width,height,scene:[JungleTempleScene],
      scale:{mode:Phaser.Scale.NONE,width,height},
      transparent:false,
      banner:false, audio:{noAudio:true}, input:{keyboard:false,mouse:false,touch:false,gamepad:false},
      fps:{smoothStep:false},
    });
    // Phaser owns backing dimensions. CSS fits the stage to the available viewport.
  });
}
