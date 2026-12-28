/**
 * Sharp screens: the game is drawn at the screen's real pixels (up to 2 per CSS pixel; more costs speed on phones
 * and can't be seen). The canvas is that many times bigger than the page and shown scaled down (index.html,
 * `--dpr`), so every size the scenes read (scale.width, pointer positions) is in real pixels; `uiScale()` already
 * contains the factor. Code that places page elements (the room code box) divides by `dpr()`.
 */
let ratio = 1;

export function dpr(): number {
  return ratio;
}

/** Call once before the game is made. `flat` (?bg=flat, slow computers) keeps 1. */
export function initDpr(flat: boolean): number {
  ratio = flat ? 1 : Math.max(1, Math.min(2, Math.round((window.devicePixelRatio || 1) * 4) / 4));
  document.documentElement.style.setProperty("--dpr", String(ratio));
  return ratio;
}

/** How finely text is drawn: texts sit in containers scaled up to 1.25 × dpr. */
export function textResolution(): number {
  return Math.min(3, Math.ceil(ratio * 1.25));
}
