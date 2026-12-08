// Every sprite from the asset sheets (already cut into one PNG per element), keyed by file name.

const files = import.meta.glob('./assets/**/*.{png,jpg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const ASSETS: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const key = path.split('/').pop()!.replace(/\.(png|jpg)$/, '');
  ASSETS[key] = url;
}

/** Shown on the Loading screen itself, so they load first. */
export const FIRST = [
  'bg_landscape_1920x1080', 'bg_portrait_1080x1920', 'logo_ludo_crown',
  'token_red', 'token_green', 'token_yellow', 'token_blue', 'dice_3d_rest', 'glow_burst_rays',
];
