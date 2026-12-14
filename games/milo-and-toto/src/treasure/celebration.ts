import { clamp, smooth, type Pose } from "./choreography";

export const celebrationSeconds=1.65;

export function celebrationFrame(t:number,reduced=false){
  const wind=t<.22, tap=.57, recover=.90;
  if(reduced)return {reach:0,flash:0,hop:0,gather:1,pose:"cheer" as Pose,beat:"Partners celebrate"};
  return {
    reach:smooth((t-.18)/(tap-.18))*(1-smooth((t-.64)/(recover-.64))),
    flash:t>=tap?1-smooth((t-tap)/.30):0,
    hop:Math.sin(Math.PI*clamp((t-.86)/.51)),
    gather:smooth(t/.32),
    pose:(wind?"land":t<recover?"idle":"cheer") as Pose,
    beat:t<.22?"Ready":t<tap?"Reach":t<.64?"Fists meet":t<recover?"Release":"Celebrate",
  };
}
