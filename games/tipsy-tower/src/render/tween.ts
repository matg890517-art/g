/*
 * tween.ts — tiny tween runner driven by the game's frame loop (so pause and ?speed apply).
 */
export type Ease = (t: number) => number;
export const ease = {
  linear: (t: number) => t,
  inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t * t * t,
  back: (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  bounce: (t: number) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};

interface Tw { delay: number; dur: number; t: number; fn: (k: number) => void; ease: Ease; done?: () => void }

export class Tweens {
  private list: Tw[] = [];
  add(dur: number, fn: (k: number) => void, o: { delay?: number; ease?: Ease; done?: () => void } = {}) {
    const tw: Tw = { delay: o.delay ?? 0, dur: Math.max(0.0001, dur), t: 0, fn, ease: o.ease ?? ease.inOut, done: o.done };
    this.list.push(tw);
    return tw;
  }
  /** Calls done after `sec` seconds of game time. */
  wait(sec: number, done: () => void) { return this.add(sec, () => {}, { done, ease: ease.linear }); }
  update(dt: number) {
    const finished: Tw[] = [];
    for (const tw of [...this.list]) {
      let d = dt;
      if (tw.delay > 0) { tw.delay -= d; if (tw.delay > 0) continue; d = -tw.delay; tw.delay = 0; }
      tw.t = Math.min(1, tw.t + d / tw.dur);
      tw.fn(tw.ease(tw.t));
      if (tw.t >= 1) finished.push(tw);
    }
    if (finished.length) {
      this.list = this.list.filter((t) => !finished.includes(t));
      for (const f of finished) f.done?.();
    }
  }
  clear() { this.list = []; }
  get busy() { return this.list.length > 0; }
}
