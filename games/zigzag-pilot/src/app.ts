/** Shared app state: the save store, layout size and orientation, and helpers used by scenes. */
import { AdFlow } from './adflow';
import { audio } from './audio';
import { Store } from './engine/store';
import { platform } from './platform';

export const app = {
  /** 1.3: DareHop ads (one request at a time for the whole game). */
  ads: new AdFlow(platform),
  store: null as unknown as Store,
  get save() { return this.store.data; },
  persist() { void this.store.save(); },
  /** 1.2: where coins live right now (shown in the Coins window). */
  get coinsAt(): 'darehop' | 'save' { return this.store.dare ? 'darehop' : 'save'; },
  /** Applies the Sound / Music switches from the save. */
  applyAudio() { audio.sound = this.save.sound; audio.music = this.save.music; audio.portalMuted = platform.muted; audio.apply(); },
};

export type Orient = 'landscape' | 'portrait';
export interface Size { w: number; h: number; o: Orient }

/** Design sizes (doc): landscape 1920×1080, portrait 1080×1920. */
export const BASE = { landscape: { w: 1920, h: 1080 }, portrait: { w: 1080, h: 1920 } };

/**
 * Game size for the window: the design size, extended along one axis to fill the window's shape
 * (within limits), so layouts are never squashed and the playfield fills the screen.
 */
export function sizeFor(winW: number, winH: number): Size {
  const a = winW / Math.max(1, winH);
  if (a >= 1) {
    if (a >= 16 / 9) return { w: Math.round(1080 * Math.min(a, 2.4)), h: 1080, o: 'landscape' };
    return { w: 1920, h: Math.round(Math.min(1920 / a, 1440)), o: 'landscape' };
  }
  if (a <= 9 / 16) return { w: 1080, h: Math.round(Math.min(1080 / a, 2560)), o: 'portrait' };
  return { w: Math.round(Math.min(1920 * a, 1440)), h: 1920, o: 'portrait' };
}
