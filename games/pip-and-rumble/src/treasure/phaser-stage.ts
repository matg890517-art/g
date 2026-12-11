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
export function mountTreasureStage(canvas:HTMLCanvasElement,hooks:TreasureStage):Promise<View>{
  return new Promise((resolve,reject)=>{
    const width=672,height=320;
    const dpi=Math.max(1,Math.min(2,window.devicePixelRatio||1));
    const physicalW=Math.round(width*dpi),physicalH=Math.round(height*dpi);
    class JungleTempleScene extends Phaser.Scene {
      private view?:View;
      constructor(){super("jungle-temple");}
      create(){
        const tex=this.textures.createCanvas("jungle-temple-layer",physicalW,physicalH);
        if(!tex){reject(new Error("Could not start the Jungle Temple texture"));return;}
        const layer=tex.getCanvas();
        this.add.image(0,0,tex.key).setOrigin(0);
        const view=new View(layer,width,height);
        void view.load().then(()=>{
          this.view=view;
          canvas.dataset.runtime="phaser-"+Phaser.VERSION;
          resolve(view);
        },reject);
      }
      update(_time:number,delta:number){
        if(this.view)hooks.frame(Math.min(.10,delta/1000));
      }
    }
    new Phaser.Game({
      type:Phaser.CANVAS,canvas,backgroundColor:"#18382e",
      width:physicalW,height:physicalH,scene:[JungleTempleScene],
      scale:{mode:Phaser.Scale.NONE,width:physicalW,height:physicalH},
      transparent:false,
      banner:false, audio:{noAudio:true}, input:{keyboard:false,mouse:false,touch:false,gamepad:false},
      fps:{smoothStep:false},
    });
    // Phaser owns backing dimensions; CSS handles layout and keeps the DOM HUD
    // aligned. Scene input comes from the existing split-keyboard controller.
    canvas.style.width="100%";
    canvas.style.height="auto";
  });
}
