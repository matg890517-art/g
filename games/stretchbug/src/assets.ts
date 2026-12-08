import Phaser from 'phaser';
const files = import.meta.glob('./assets/**/*.{png,jpg,svg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const ASSETS: Record<string, string> = {};
/** Keys drawn as SVG (tools/make-svg-art.py); they load with load.svg, which rasterises them at their own size. */
export const SVG = new Set<string>();

/** Queues one asset on a loader, as SVG or as an image. */
export function loadAsset(load: Phaser.Loader.LoaderPlugin, key: string) {
  if (SVG.has(key)) load.svg(key, ASSETS[key]); else load.image(key, ASSETS[key]);
}
for (const [path, url] of Object.entries(files)) {
  const key = path.split('/').pop()!.replace(/\.(png|jpg|svg)$/, '');
  ASSETS[key] = url;
  if (path.endsWith('.svg')) SVG.add(key);
}

export const FIRST = [
  'garden_landscape_1920x1080', 'garden_portrait_1080x1920', 'wordmark_stretchbug',
  'loading_track', 'loading_fill',
];
