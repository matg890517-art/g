import { CanvasTexture, MathUtils, type Texture } from 'three';
import type { Model } from './traffic.ts';

// Kenney's car atlas uses one shaded swatch per paint color. The other
// swatches supply glass, lights, tires, and trim.
const bodySwatches: Record<Model, readonly number[]> = {
  sedan: [6, 1], 'sedan-sports': [6, 1], suv: [3, 1], 'suv-luxury': [4, 1],
  taxi: [4, 1], police: [6, 2], ambulance: [6, 2],
  firetruck: [6, 1], delivery: [6, 2], 'delivery-flat': [6, 1],
  'garbage-truck': [3, 1], truck: [3, 1], 'truck-flat': [6, 2],
  'hatchback-sports': [3, 1], race: [6, 1], 'race-future': [7, 1],
  'kart-oobi': [5, 3], 'kart-oopi': [4, 3], 'kart-oodi': [7, 3],
  'kart-ooli': [6, 3], 'kart-oozi': [0, 2],
};

export function paintTexture(source: Texture, model: Model, color: number) {
  const [column, row] = bodySwatches[model];
  const atlas = source.image as HTMLImageElement | ImageBitmap;
  const canvas = document.createElement('canvas');
  canvas.width = atlas.width;
  canvas.height = atlas.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(atlas, 0, 0);
  const width = canvas.width / 8;
  const height = canvas.height / 4;
  const x = column * width;
  const y = row * height;
  const image = context.getImageData(x, y, width, height);
  const red = color >> 16 & 255;
  const green = color >> 8 & 255;
  const blue = color & 255;
  for (let i = 0; i < image.data.length; i += 4) {
    const value = Math.max(image.data[i], image.data[i + 1], image.data[i + 2]);
    const shade = MathUtils.lerp(.79, 1.08, value / 255);
    image.data[i] = red * shade;
    image.data[i + 1] = green * shade;
    image.data[i + 2] = blue * shade;
  }
  context.putImageData(image, x, y);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = source.colorSpace;
  texture.flipY = source.flipY;
  texture.magFilter = source.magFilter;
  texture.minFilter = source.minFilter;
  return texture;
}
