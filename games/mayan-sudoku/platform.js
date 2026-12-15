const mayanPlatform = (() => {
  const sdk = window.DareHop;
  const saveKey = 'mayan-sudoku-v1';
  let connected = false;
  let playerId;
  let revision = null;
  let pending;
  let writing = false;
  let saveTimer;
  let session;
  let roundQueue = Promise.resolve();
  let playing = false;
  let onError = () => {};

  const report = error => onError(error?.code === 'save_conflict'
    ? 'A newer cloud save exists. Reload to sync.'
    : 'Cloud save unavailable. Your progress is saved in this browser.');

  const quiet = action => Promise.resolve().then(action).catch(() => {});
  async function init(handlers) {
    onError = handlers.saveError;
    if (!sdk || sdk.mode === 'none') return null;
    try {
      await quiet(() => sdk.game.loading(0.2));
      const info = await sdk.init();
      connected = true;
      sdk.on('pause', handlers.pause);
      sdk.on('resume', handlers.resume);
      sdk.on('player', handlers.player);
      if (info?.player?.status !== 'signed_in') return null;
      playerId = info.player.id;
      const result = await sdk.storage.get(saveKey);
      revision = result.revision ?? 0;
      return result.value && typeof result.value === 'object' ? result.value : null;
    } catch (error) {
      if (connected) report(error);
      return null;
    } finally {
      if (connected) quiet(() => sdk.game.loading(1));
    }
  }

  async function flush() {
    if (writing || revision === null || !pending) return;
    writing = true;
    try {
      while (pending) {
        const snapshot = pending;
        pending = null;
        const result = await sdk.storage.set(saveKey, snapshot, {expectedRevision: revision});
        revision = result.revision;
      }
    } catch (error) {
      if (error?.code === 'save_conflict') revision = null;
      report(error);
    } finally {
      writing = false;
    }
  }

  function save(value) {
    if (revision === null) return;
    pending = value;
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void flush();
    }, 1000);
  }

  function gameplay(active) {
    if (!connected || active === playing) return;
    playing = active;
    quiet(() => active ? sdk.game.gameplayStart() : sdk.game.gameplayStop());
  }

  function roundStart() {
    if (!connected) return;
    roundQueue = roundQueue.then(async () => {
      try {
        session = (await sdk.game.start()).sessionId;
      } catch (error) {
        if (error?.code !== 'session_already_open' || !error.details?.sessionId) throw error;
        await sdk.game.end(error.details.sessionId);
        session = (await sdk.game.start()).sessionId;
      }
    }).catch(console.warn);
  }

  function roundEnd(score = 0) {
    if (!connected) return;
    roundQueue = roundQueue.then(async () => {
      if (!session) return;
      const id = session;
      session = null;
      await sdk.game.end(id, {score});
    }).catch(console.warn);
    gameplay(false);
  }

  // Ads (SDK 1.2). DareHop plays, paces, pauses and mutes; older hosts and no SDK read as disabled.
  const adsEnabled = () => connected && sdk.ads?.enabled === true && typeof sdk.ads.rewarded === 'function';
  async function askAd(kind, placement) {
    if (!adsEnabled()) return {rewarded: false, shown: false, status: 'disabled'};
    try {
      const result = await sdk.ads[kind](placement);
      return {rewarded: result?.rewarded === true, shown: result?.shown === true, status: result?.status ?? 'error'};
    } catch {
      return {rewarded: false, shown: false, status: 'error'};
    }
  }

  return {
    init, save, gameplay, roundStart, roundEnd,
    adBreak: placement => askAd('break', placement),
    adRewarded: placement => askAd('rewarded', placement),
    get adsEnabled() { return adsEnabled(); },
    get playerId() { return playerId; }
  };
})();
