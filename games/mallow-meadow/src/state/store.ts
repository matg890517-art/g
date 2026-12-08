/** App-wide state: the loaded progress, plus helpers that save after every change. */
import { sound } from "../audio/sound";
import { platform } from "../platform/darehop";
import { newProgress, type Progress } from "./progress";

export const store = {
  p: newProgress() as Progress,
  /** Called by scenes that show the coin balance. */
  coinListeners: new Set<() => void>(),

  set(p: Progress) { this.p = p; this.applyAudio(); },

  /** Saves the progress (coalesced) and refreshes coin counters. */
  commit() {
    platform.save(this.p);
    for (const f of this.coinListeners) f();
  },

  applyAudio() {
    sound.soundOn = this.p.sound;
    sound.musicOn = this.p.music;
    sound.portalMuted = platform.portalMuted;
    sound.apply();
  },
};

// DareHop answered a save with its Coin balance: refresh every coin counter.
platform.on("coins", () => { for (const f of store.coinListeners) f(); });

export const fmt = (n: number) => n.toLocaleString("en-US");
