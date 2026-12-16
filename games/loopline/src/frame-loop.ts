// The game clock: calls `update` once per screen frame with the milliseconds since the last one.
const FRAME_MS = 1000 / 60;
// A longer gap is a hidden tab or a stall, not play: it counts as one ordinary frame.
const LONGEST_GAP_MS = 200;

export interface FrameSource {
  request(callback: (time: number) => void): number;
  cancel(id: number): void;
}

const screenFrames: FrameSource = {
  request: callback => requestAnimationFrame(callback),
  cancel: id => cancelAnimationFrame(id),
};

/** Starts the clock and returns a function that stops it. */
export function startFrameLoop(update: (delta: number) => void, frames: FrameSource = screenFrames) {
  let last: number | undefined;
  let stopped = false;
  let id = frames.request(function step(time) {
    const gap = last === undefined ? 0 : Math.max(0, time - last);
    last = time;
    update(gap > LONGEST_GAP_MS ? FRAME_MS : gap);
    if (!stopped) id = frames.request(step);
  });
  return () => {
    stopped = true;
    frames.cancel(id);
  };
}
