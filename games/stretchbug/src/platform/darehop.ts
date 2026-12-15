/// <reference path="./darehop-sdk.d.ts" />
import type { DareHopAdStatus } from './darehop-sdk';
import { LocalBackend, SdkBackend, Store } from './store';

type SDK = Window['DareHop'];

/** How an ad request ended. `shown`: an ad covered the game. */
export interface AdResult { shown: boolean; status: DareHopAdStatus }
/** `rewarded` only when the player watched the ad to the end. */
export interface RewardedResult extends AdResult { rewarded: boolean }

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
    try {
      const info = await d.init();
      ready = true;
      platform.mode = 'sdk';
      platform.environment = info.environment;
      caps = new Set(info.capabilities || []);
      platform.player = info.player ? { status: info.player.status, storage: info.player.storage } : null;
      if (caps.has('storage.read') && caps.has('storage.write')) platform.store = new Store(new SdkBackend(d));
      hooks.mute(!!info.settings?.muted);
      d.on('settings', (s) => hooks.mute(!!s.muted));
      d.on('pause', () => { paused = true; hooks.pause(); });
      d.on('resume', () => {
        paused = false;
        hooks.resume();
        if (startOnResume) platform.gameplay(true);
      });
    } catch (e) {
      console.warn('[stretchbug] DareHop init failed, using browser storage:', (e as { code?: string })?.code);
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
