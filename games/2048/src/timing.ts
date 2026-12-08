/* timing.ts: animation times from the requirements doc ("Timings"), in ms. CSS reads the same values. */
export const SLIDE_MS = 100;          // tile slide, ease-in-out
export const APPEAR_DELAY_MS = 100;   // new / merged tiles wait for the slide
export const APPEAR_MS = 200;         // new tile scale 0 → 1; merge pop 0 → 1.2 → 1
export const END_OVERLAY_DELAY_MS = 1200; // win / game over message waits…
export const END_OVERLAY_FADE_MS = 800;   // …then fades in
export const SCORE_POP_MS = 600;      // "+N" floats up 75 px and fades
export const SCORE_POP_RISE_PX = 75;
export const TOAST_MS = 1800;         // milestone and new-best toasts
