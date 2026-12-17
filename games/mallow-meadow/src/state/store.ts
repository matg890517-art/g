/** App-wide state: the loaded progress, plus helpers that save after every change. */
import { sound } from "../audio/sound";
import { platform } from "../platform/darehop";
import { grantStarterBoosters, newProgress, type Progress } from "./progress";
import { wallet } from "./wallet";

export const store = {
  p: newProgress() as Progress,
  /** Called by scenes that show the coin balance. */
  coinListeners: new Set<() => void>(),

  set(p: Progress) { this.p = p; this.applyAudio(); },

  /**
   * Loads the save and decides where coins live: DareHop Coins for a signed-in player when the game has the grant, else
   * the save. Coins already in the save are then moved into DareHop once.
   * A new player has no save yet, and opening the game must not make one: an empty save in an account would keep guest
   * progress from moving there. Their starting coins and boosters go with the first real save.
   */
  async open() {
    this.set(await platform.load());
    await wallet.init(platform.sdk, platform.info, this.p);
    const gift = grantStarterBoosters(this.p);
    if (platform.hadSave && (gift || wallet.deltaFor(this.p.coins) !== 0)) this.commit();
  },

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

/** DareHop's pause stops everything: the sound, and the whole game loop (timers, animations, drawing). Its mute wins over the switches. */
export function followHost(game: { pause(): void; resume(): void }) {
  const hold = () => { sound.setPlatformPaused(platform.paused); if (platform.paused) game.pause(); else game.resume(); };
  platform.on("pause", hold);
  platform.on("resume", hold);
  platform.on("mute", () => store.applyAudio());
  store.applyAudio();
  if (platform.paused) hold(); // it came while the game was still starting
}

// DareHop answered a save with its Coin balance: refresh every coin counter.
platform.on("coins", () => { for (const f of store.coinListeners) f(); });

export const fmt = (n: number) => n.toLocaleString("en-US");
