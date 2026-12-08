/** Design sizes (doc: Design sizes). Landscape 1920x1080, portrait 1080x1920, scaled to fit. */
export const LANDSCAPE = { w: 1920, h: 1080 };
export const PORTRAIT = { w: 1080, h: 1920 };

export const isPortraitWindow = () => window.innerHeight > window.innerWidth;
export const sizeFor = (portrait: boolean) => (portrait ? PORTRAIT : LANDSCAPE);
