// The one place the game talks to the DareHop SDK 1.0 (docs/sdk.md in the darehop repo):
// loading progress, rounds, gameplay start/stop, revision-checked saves, pause / resume / mute
// events, analytics and the break ad (SDK 1.2). Without the SDK (page opened on its own and not on localhost) every call
// is a no-op and saves fall back to browser storage.

/// <reference path="./darehop-sdk.d.ts" />
import { LocalBackend, SdkBackend, Store } from './store';

type SDK = Window['DareHop'];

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

const localKV = (() => {
  try { const k = window.localStorage; k.getItem('x'); return k; } catch { return null; }
})();

export const platform = {
  /** 'sdk' once DareHop.init() worked; 'local' otherwise. */
  mode: 'local' as 'sdk' | 'local',
  environment: null as string | null,
  store: new Store(new LocalBackend(localKV)),
  /** Set when DareHop returned a note to show the player (e.g. "Preview: nothing is recorded"). */
  note: null as string | null,

  /**
   * Tells DareHop the game is up, for when the game can't run (no WebGL): the SDK handshake, DareHop.init().
   * Calling it again returns the same promise, so it is safe after init() too.
   */
  ready() {
    const d = sdk();
    if (!d) return;
    d.init().catch(() => { /* not in DareHop */ });
  },

  loading(p: number) {
    try { (window as unknown as { DareHop?: SDK }).DareHop?.game.loading(p); } catch { /* not in DareHop */ }
  },

  async init(hooks: PlatformHooks): Promise<void> {
    const d = sdk();
    if (!d) return;
    try {
      // Before init(), so an event that comes while it answers counts.
      d.on('settings', (s) => hooks.mute(!!s.muted));
      d.on('pause', () => hooks.pause());
      d.on('resume', () => hooks.resume());
      const info = await d.init();
      ready = true;
      platform.mode = 'sdk';
      platform.environment = info.environment;
      caps = new Set(info.capabilities || []);
      if (caps.has('storage.read') && caps.has('storage.write')) platform.store = new Store(new SdkBackend(d));
      hooks.mute(!!info.settings?.muted);
    } catch (e) {
      console.warn('[ludo] DareHop init failed, using browser storage:', (e as { code?: string })?.code);
    }
  },

  /** A DareHop round starts with each match (and when an unfinished match is continued). */
  roundStart() {
    const d = sdk();
    if (!ready || !d || !caps.has('game.session')) return;
    round = round.then(async () => {
      if (sessionId) await endRound(d, null);
      try { sessionId = (await d.game.start()).sessionId; } catch (e) {
        const err = e as { code?: string; details?: { sessionId?: string } };
        if (err.code === 'session_already_open' && err.details?.sessionId) sessionId = err.details.sessionId;
        else console.warn('[ludo] round start failed', err.code);
      }
    });
  },

  /**
   * Ends the open round: at the Result screen or when the player leaves. The requirements doc defines no
   * score, so the game sends none (`score` stays null); DareHop records the round without one.
   */
  roundEnd(score: number | null) {
    const d = sdk();
    if (!ready || !d) return;
    round = round.then(() => endRound(d, score));
  },

  gameplay(on: boolean) {
    const d = sdk();
    if (!ready || !d || on === playing) return;
    playing = on;
    try { if (on) d.game.gameplayStart(); else d.game.gameplayStop(); } catch { /* ignore */ }
  },

  /** DareHop shows ads here. False on older hosts and without the SDK. */
  get adsEnabled(): boolean {
    const a = ready ? sdk()?.ads : undefined;
    return !!a && typeof a.break === 'function' && a.enabled === true;
  },

  /**
   * A break ad at a natural pause. DareHop decides whether one plays, and pauses and mutes the game meanwhile.
   * Never throws.
   */
  async adBreak(placement: string): Promise<{ shown: boolean; status: string }> {
    if (!platform.adsEnabled) return { shown: false, status: 'disabled' };
    try {
      const r = await sdk()!.ads!.break(placement);
      return { shown: r?.shown === true, status: r?.status ?? 'error' };
    } catch {
      return { shown: false, status: 'error' };
    }
  },

  event(name: string, data?: Record<string, unknown>) {
    const d = sdk();
    if (!ready || !d || !caps.has('analytics.event')) {
      if (import.meta.env.DEV) console.info('[ludo] analytics', name, data);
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
    console.warn('[ludo] round end failed', (e as { code?: string })?.code);
  }
}
