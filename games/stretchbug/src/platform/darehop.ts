/// <reference path="./darehop-sdk.d.ts" />
import type { DareHopAdStatus } from './darehop-sdk';
import { LocalBackend, SdkBackend, Store } from './store';

type SDK = Window['DareHop'];

/** How an ad request ended. `shown`: an ad covered the game. */
export interface AdResult { shown: boolean; status: DareHopAdStatus }
/** `rewarded` only when the player watched the ad to the end. */
export interface RewardedResult extends AdResult { rewarded: boolean }

/** How DareHop's login window ended. "done": DareHop starts the game again, signed in. */
export type LoginResult = 'done' | 'cancelled' | 'not_saved' | 'error';

export interface PlatformHooks {
  mute(muted: boolean): void;
  pause(): void;
  resume(): void;
}

function sdk(): SDK | null {
  const d = (window as unknown as { DareHop?: SDK }).DareHop;
  return d && d.mode && d.mode !== 'none' ? d : null;
}

let ready = false;
let caps = new Set<string>();
let sessionId: string | null = null;
let round: Promise<unknown> = Promise.resolve();
let playing = false;
/** DareHop has paused the game (hidden tab, a dialog or an ad). */
let paused = false;
/** Play went on while DareHop still paused the game: gameplayStart is sent when it resumes. */
let startOnResume = false;
/** DareHop's login window is open, or the player logged in and DareHop is about to start the game again. */
let loggingIn = false;

const localKV = (() => {
  try { const k = window.localStorage; k.getItem('x'); return k; } catch { return null; }
})();

export const platform = {
  mode: 'local' as 'sdk' | 'local',
  environment: null as string | null,
  /** "signed_in" or "guest" (null outside DareHop), and where saves go for this launch. */
  player: null as { status: string; storage: string } | null,
  /** The SDK once init succeeded (for Coins), else null. */
  get sdk(): SDK | null { return ready ? sdk() : null; },
  can(cap: string) { return ready && caps.has(cap); },
  store: new Store(new LocalBackend(localKV)),
  note: null as string | null,

  loading(p: number) {
    try { (window as unknown as { DareHop?: SDK }).DareHop?.game.loading(p); } catch { /* */ }
  },

  async init(hooks: PlatformHooks): Promise<void> {
    const d = sdk();
    if (!d) return;
    // Before init(), so an event that comes while the game still starts is not missed.
    let muteSeen = false;
    d.on('settings', (s) => { muteSeen = true; hooks.mute(!!s.muted); });
    d.on('pause', () => { if (!paused) { paused = true; hooks.pause(); } });
    d.on('resume', () => {
      if (!paused) return;
      paused = false;
      hooks.resume();
      if (startOnResume) platform.gameplay(true);
    });
    try {
      const info = await d.init();
      ready = true;
      platform.mode = 'sdk';
      platform.environment = info.environment;
      caps = new Set(info.capabilities || []);
      platform.player = info.player ? { status: info.player.status, storage: info.player.storage } : null;
      if (caps.has('storage.read') && caps.has('storage.write')) platform.store = new Store(new SdkBackend(d));
      if (!muteSeen) hooks.mute(!!info.settings?.muted);
    } catch (e) {
      console.warn('[stretchbug] DareHop init failed, using browser storage:', (e as { code?: string })?.code);
    }
  },

  /** True for a guest on a DareHop that can log players in from the game (SDK 1.3). */
  get canLogin(): boolean {
    return platform.player?.status === 'guest' && typeof platform.sdk?.player?.login === 'function';
  },
  /** True while DareHop's login window is open, and after a login until DareHop starts the game again. */
  get loginOpen(): boolean { return loggingIn; },

  /**
   * Waits for `save` (3 s at most), then opens DareHop's login window. From then on nothing is written: after a login
   * DareHop moves the guest save to the account (when it has none) and starts the game again, and this page must not
   * write the guest save once more. When the window is closed or fails, waiting saves go out. Never throws.
   */
  async login(save: () => Promise<boolean>): Promise<LoginResult> {
    if (!platform.canLogin || loggingIn) return 'cancelled';
    loggingIn = true;
    const saved = await Promise.race([save().catch(() => false), new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]);
    if (!saved) { loggingIn = false; return 'not_saved'; }
    platform.store.hold(true);
    try {
      await platform.sdk!.player.login();
      return 'done';
    } catch (e) {
      loggingIn = false;
      platform.store.hold(false);
      return (e as { code?: string })?.code === 'cancelled' ? 'cancelled' : 'error';
    }
  },

  roundStart() {
    const d = sdk();
    if (!ready || !d || !caps.has('game.session')) return;
    round = round.then(async () => {
      if (sessionId) await endRound(d, null);
      try { sessionId = (await d.game.start()).sessionId; } catch (e) {
        const err = e as { code?: string; details?: { sessionId?: string } };
        if (err.code === 'session_already_open' && err.details?.sessionId) sessionId = err.details.sessionId;
        else console.warn('[stretchbug] round start failed', err.code);
      }
    });
  },

  roundEnd(score: number | null) {
    const d = sdk();
    if (!ready || !d) return;
    round = round.then(() => endRound(d, score));
  },

  gameplay(on: boolean) {
    const d = sdk();
    startOnResume = on && paused;
    if (!ready || !d || on === playing || startOnResume) return;
    playing = on;
    try { if (on) d.game.gameplayStart(); else d.game.gameplayStop(); } catch { /* */ }
  },

  /** DareHop shows ads here: offer "Watch ad" only then. False on older hosts and without the SDK. */
  get adsEnabled(): boolean {
    const a = platform.sdk?.ads;
    return !!a && typeof a.rewarded === 'function' && a.enabled === true;
  },

  /** A break ad at a natural pause. DareHop decides whether one plays and pauses the game meanwhile. Never throws. */
  async adBreak(placement: string): Promise<AdResult> {
    if (!platform.adsEnabled) return { shown: false, status: 'disabled' };
    try {
      const r = await platform.sdk!.ads!.break(placement);
      return { shown: r?.shown === true, status: r?.status ?? 'error' };
    } catch { return { shown: false, status: 'error' }; }
  },

  /** An ad the player chose to watch. Give the reward only when `rewarded` is true. Never throws. */
  async adRewarded(placement: string): Promise<RewardedResult> {
    if (!platform.adsEnabled) return { rewarded: false, shown: false, status: 'disabled' };
    try {
      const r = await platform.sdk!.ads!.rewarded(placement);
      return { rewarded: r?.rewarded === true, shown: r?.shown === true, status: r?.status ?? 'error' };
    } catch { return { rewarded: false, shown: false, status: 'error' }; }
  },

  event(name: string, data?: Record<string, unknown>) {
    const d = sdk();
    if (!ready || !d || !caps.has('analytics.event')) {
      if (import.meta.env.DEV) console.info('[stretchbug] analytics', name, data);
      return;
    }
    d.analytics.event(name, data).catch(() => {});
  },
};

async function endRound(d: SDK, score: number | null) {
  if (!sessionId) return;
  const id = sessionId;
  sessionId = null;
  try {
    const r = await d.game.end(id, score === null ? {} : { score });
    if (r.note) platform.note = r.note;
  } catch (e) {
    console.warn('[stretchbug] round end failed', (e as { code?: string })?.code);
  }
}
