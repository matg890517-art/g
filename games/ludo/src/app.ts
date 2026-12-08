// What the game keeps between screens and between visits (requirements doc: "Settings, saving and
// DareHop"): Sound/Music, How to Play seen, the last setup, and the match in progress.

import { audio } from './audio';
import { platform } from './platform/darehop';
import type { MatchState, Mode, PlayerCount, SeatKind } from './rules/engine';
import { restoreMatch } from './rules/save';

export interface Settings { sound: boolean; music: boolean; howToSeen: boolean; autoplay: boolean }

export interface SetupPrefs {
  playerCount: PlayerCount;
  names: string[];
  kinds: SeatKind[];
}

export interface SetupMemory {
  last: Mode;
  vs: SetupPrefs;
  local: SetupPrefs;
}

const K = { settings: 'ludo:settings', setup: 'ludo:setup', match: 'ludo:match' } as const;

export const app = {
  settings: { sound: true, music: true, howToSeen: false, autoplay: false } as Settings,
  setup: {
    last: 'vs',
    vs: { playerCount: 4, names: ['You', 'Green', 'Yellow', 'Blue'], kinds: ['human', 'computer', 'computer', 'computer'] },
    local: { playerCount: 4, names: ['Player 1', 'Player 2', 'Player 3', 'Player 4'], kinds: ['human', 'human', 'human', 'human'] },
  } as SetupMemory,
  /** The unfinished match that Home -> Continue resumes. */
  saved: null as MatchState | null,
  /** DareHop's pause is on (tab hidden or a DareHop dialog). Nothing plays and gameplayStart waits. */
  platformPaused: false,
  /** Called with the new value whenever Autoplay is switched (Settings or the Auto pill). */
  autoplayListeners: new Set<(on: boolean) => void>(),

  setAutoplay(on: boolean) {
    if (app.settings.autoplay === on) return;
    app.settings.autoplay = on;
    app.saveSettings();
    for (const fn of [...app.autoplayListeners]) fn(on);
  },

  /** DareHop gameplayStart/Stop; gameplay never starts while DareHop has the game paused. */
  gameplay(on: boolean) {
    if (on && app.platformPaused) return;
    platform.gameplay(on);
  },

  async load() {
    const st = platform.store;
    const [s, setup, match] = await Promise.all([st.load<Partial<Settings>>(K.settings), st.load<Partial<SetupMemory>>(K.setup), st.load(K.match)]);
    if (s && typeof s === 'object') {
      app.settings.sound = s.sound !== false;
      app.settings.music = s.music !== false;
      app.settings.howToSeen = !!s.howToSeen;
      app.settings.autoplay = s.autoplay === true;
    }
    if (setup && typeof setup === 'object') {
      if (setup.last === 'vs' || setup.last === 'local') app.setup.last = setup.last;
      for (const m of ['vs', 'local'] as const) {
        const p = setup[m];
        if (p && [2, 3, 4].includes(p.playerCount) && Array.isArray(p.names) && Array.isArray(p.kinds)) {
          app.setup[m] = {
            playerCount: p.playerCount,
            names: [0, 1, 2, 3].map((i) => String(p.names[i] ?? app.setup[m].names[i]).slice(0, 12)),
            kinds: [0, 1, 2, 3].map((i) => (p.kinds[i] === 'computer' ? 'computer' : 'human')),
          };
        }
      }
    }
    app.saved = restoreMatch(match);
    audio.setSound(app.settings.sound);
    audio.setMusic(app.settings.music);
  },

  saveSettings() {
    audio.setSound(app.settings.sound);
    audio.setMusic(app.settings.music);
    void platform.store.save(K.settings, { ...app.settings });
  },

  saveSetup() {
    void platform.store.save(K.setup, JSON.parse(JSON.stringify(app.setup)));
  },

  /** Saved after every move. */
  saveMatch(s: MatchState) {
    app.saved = JSON.parse(JSON.stringify(s));
    void platform.store.save(K.match, app.saved);
  },

  clearMatch() {
    app.saved = null;
    void platform.store.save(K.match, null);
  },
};
