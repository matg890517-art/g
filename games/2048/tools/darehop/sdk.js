/*
 * File: packages/game-sdk/public/sdk.js (package @darehop/game-sdk).
 *
 * The DareHop game SDK: the game-side half of the game ↔ portal connection. Plain ES5, no build
 * step. The API's game server serves it on every game origin at /__darehop/sdk.js; a build loads
 *   <script src="/__darehop/sdk.js"></script>
 * The old path /__darehop/sdk-v1.js serves this same file, so builds made before it keep working.
 *
 * Protocol: docs/SDK_Protocol.md. Public API: docs/sdk.md. Types: sdk.d.ts.
 *
 * Every call becomes a request ({ channel, v: 1, kind: "request", id, method, params }) posted
 * to the framing page, which answers with exactly one response. While a request waits for the
 * player (a "progress" message with state "waiting_for_player"), its timeout is stopped.
 *
 * Outside a DareHop frame, the SDK runs in debug mode on localhost / file: pages or with
 * ?darehop_debug=1: it answers every call itself, with the same rules, so games can be built and
 * tested without DareHop. Debug mode never turns on inside a frame.
 *
 * The SDK's earlier calls (sessionStart, sessionEnd, save.get/set, loading, event, ad, spend, and
 * the "mute" event) are still accepted as deprecated shortcuts onto the current API (see the end of
 * this file), so games built against them keep running. `spend` answers not_supported: DareHop
 * Credits can no longer buy game items directly.
 */
/*! DareHop game SDK
 * One script, served at /__darehop/sdk.js. The older path /__darehop/sdk-v1.js is this same file.
 * Store pages declare SDK 1.0. Calls return promises, except loading, gameplay markers, and analytics, which are fire and forget.
 *   DareHop.init() -> { protocol, hostVersion, environment, capabilities, player, settings }  (call once)
 *   DareHop.player.get() -> { id, status, storage }
 *   DareHop.storage.get(key) -> { key, value, revision }
 *   DareHop.storage.set(key, value, opts) -> { key, revision, coins? }  (opts.expectedRevision is optional;
 *     opts.coinsDelta is how the game's Coins changed since its last save: plus for Coins the player earned
 *     in the game, minus for Coins spent on items. DareHop adds it to the Coin balance with the save.)
 *   DareHop.storage.remove(key, opts) -> { key, removed }
 *   DareHop.game.loading(progress) -> (0 to 1; allowed before init)
 *   DareHop.game.gameplayStart() -> (the player is actively playing)
 *   DareHop.game.gameplayStop() -> (a menu, pause, or game over)
 *   DareHop.game.start() -> { sessionId }  (one open round)
 *   DareHop.game.end(sessionId, result) -> { sessionId, status, note, credits }
 *   DareHop.settings.get() -> { muted, language }
 *   DareHop.analytics.event(name, data) -> { accepted, persisted }
 *   DareHop.economy.getCoins() -> { coins }  (this game's Coins; needs the economy.balance.read grant)
 *   DareHop.economy.getPackages() -> { packages }  (Coin packages: fixed Credits for fixed Coins)
 *   DareHop.economy.buyPackage(packageId) -> { purchaseId, packageId, coins, coinsTotal, creditsSpent }  (the player confirms in a DareHop dialog)
 *   DareHop.ads.enabled -> whether this portal shows ads (known after init)
 *   DareHop.ads.break(placement) -> { shown, status }  (between levels; DareHop paces it, pauses and mutes the game; never rejects)
 *   DareHop.ads.rewarded(placement) -> { rewarded, shown, status }  (the player chose to watch; reward only if rewarded; never rejects)
 *   DareHop.on(name, fn) -> (pause, resume, settings, player)
 */
(function () {
  "use strict";

  // ---------- constants and environment ----------

  // Channel tag on every message (must equal SDK_CHANNEL in @darehop/contracts).
  var CHANNEL = "darehop-sdk";
  // Message format number on every message (the `v` field; docs/SDK_Protocol.md §2).
  var PROTOCOL = 1;
  // Internal build number of this script, sent at init so a host can refuse an SDK newer than itself.
  var VERSION = "1.2";
  // Default time a request may take, in ms (protocol §4).
  var TIMEOUT_MS = 30000;
  // Error codes worth retrying after a delay (protocol §9).
  var RETRYABLE = { timeout: 1, rate_limited: 1, network_error: 1, server_error: 1 };
  // Method prefixes whose undefined names are reserved (wallet, economy, rewards, store).
  var RESERVED = ["wallet.", "economy.", "rewards.", "store."];
  // Every method this SDK knows.
  var METHODS = ["core.init", "player.get", "storage.get", "storage.set", "storage.remove", "game.loading",
    "game.gameplayStart", "game.gameplayStop", "game.sessionStart", "game.sessionEnd", "settings.get",
    "analytics.event", "diagnostics.error", "economy.getCoins", "economy.getPackages", "economy.buyPackage",
    "ads.break", "ads.rewarded"];
  // Largest save value, serialized (matches the server).
  var MAX_SAVE = 64 * 1024;
  // An ad placement name: 1 to 32 letters, digits, "_" or "-" (the host checks the same).
  var AD_PLACEMENT = /^[A-Za-z0-9_-]{1,32}$/;

  // The host page's origin, passed by the portal as #host=<origin>; null when opened directly.
  var hostOrigin = new URLSearchParams(location.hash.slice(1)).get("host");
  // The framing window (the game's own window when not framed).
  var parentWin = window.parent;
  // Whether this page runs inside a frame.
  var framed = parentWin !== window;
  // Query parameters (debug switches).
  var query = new URLSearchParams(location.search);
  // Debug mode needs an unframed page on a local address, or an explicit ?darehop_debug=1.
  var localPage = location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  // "host" = talk to the framing page; "debug" = answer locally; "none" = every call fails.
  var mode = framed && hostOrigin ? "host" : !framed && (localPage || query.get("darehop_debug") === "1") ? "debug" : "none";

  // ---------- errors ----------

  /**
   * Error type for every failed SDK call.
   * @param {string} code Protocol error code, e.g. "save_conflict".
   * @param {string} message Developer-facing text.
   * @param {Object} [details] Structured extras, e.g. { currentRevision: 5 }.
   * @constructor
   */
  function DareHopError(code, message, details) {
    this.name = "DareHopError";
    this.code = code;
    this.message = message;
    this.retryable = !!RETRYABLE[code];
    this.details = details || null;
    this.stack = new Error(message).stack;
  }
  DareHopError.prototype = Object.create(Error.prototype);
  DareHopError.prototype.constructor = DareHopError;

  /**
   * A rejected promise carrying a DareHopError.
   * @returns {Promise<never>}
   */
  function fail(code, message, details) { return Promise.reject(new DareHopError(code, message, details)); }

  // ---------- state ----------

  // Request counter, open requests, and event listeners.
  var seq = 0, pending = {}, listeners = { pause: [], resume: [], settings: [], player: [] };
  // The init promise (one per page), its result once it succeeded, and the latest settings/player.
  var initPromise = null, ready = null, settings = null, player = null;

  /**
   * Calls every listener of an event, keeping the local copies of settings and player current.
   * @param {string} name Event name.
   * @param {Object} data Event data.
   */
  function dispatch(name, data) {
    if (name === "settings") settings = data;
    if (name === "player" && player) player = { id: player.id, status: data.status, storage: data.storage };
    (listeners[name] || []).slice().forEach(function (fn) { try { fn(data); } catch (err) { console.error(err); } });
  }

  // ---------- transport to the host ----------

  /**
   * Starts (or restarts) the timeout of an open request.
   * @param {string} id Request id.
   */
  function arm(id) {
    var p = pending[id];
    if (!p) return;
    clearTimeout(p.timer);
    p.timer = setTimeout(function () {
      if (!pending[id]) return;
      delete pending[id];
      p.reject(new DareHopError("timeout", "DareHop SDK: " + p.method + " timed out"));
    }, TIMEOUT_MS);
  }

  /**
   * Sends one request and returns a promise for its result.
   * @param {string} method Protocol method name.
   * @param {Object} params Method params.
   * @returns {Promise<*>}
   */
  function request(method, params) {
    if (mode === "debug") return debugCall(method, params || {});
    if (mode !== "host") return fail("not_in_portal", "DareHop SDK: not running inside DareHop. Open the game on localhost, or add ?darehop_debug=1, to use debug mode.");
    return new Promise(function (resolve, reject) {
      var id = "r" + (++seq);
      pending[id] = { resolve: resolve, reject: reject, method: method, timer: null };
      parentWin.postMessage({ channel: CHANNEL, v: PROTOCOL, kind: "request", id: id, method: method, params: params || {} }, hostOrigin);
      arm(id);
    });
  }

  // Messages from the host: responses, progress and events.
  window.addEventListener("message", function (e) {
    // Only the framing page, from the origin named in the hash, on our channel, in this message format.
    if (mode !== "host" || e.source !== parentWin || e.origin !== hostOrigin) return;
    var d = e.data;
    if (!d || d.channel !== CHANNEL || d.v !== PROTOCOL) return;
    if (d.kind === "response") {
      var p = pending[d.id];
      if (!p) return;
      delete pending[d.id];
      clearTimeout(p.timer);
      if (d.ok) p.resolve(d.result);
      else p.reject(new DareHopError((d.error && d.error.code) || "server_error", (d.error && d.error.message) || "failed", d.error && d.error.details));
    } else if (d.kind === "progress") {
      var q = pending[d.id];
      if (!q) return;
      // Waiting for the player: no timeout. Processing again: normal timeout.
      if (d.state === "waiting_for_player") clearTimeout(q.timer);
      else arm(d.id);
    } else if (d.kind === "event" && typeof d.name === "string") {
      dispatch(d.name, d.data || {});
    }
  });

  // ---------- debug mode (local answers, same rules) ----------

  // Debug player: guest unless ?darehop_player=signed_in.
  var debugSigned = query.get("darehop_player") === "signed_in";
  // Debug session state.
  var debugOpen = null, debugN = 0;
  // localStorage prefixes for debug saves (values and revisions), kept apart from real saves.
  var DV = "dh:debug:v:", DR = "dh:debug:r:";
  // localStorage key of the debug Coin balance.
  var DC = "dh:debug:coins";
  // Demo Coin packages in debug mode. Real packages come from the game's developer settings in DareHop.
  var DEBUG_PACKAGES = [
    { id: "small", title: "Small pack", credits: 10, coins: 1000 },
    { id: "large", title: "Large pack", credits: 50, coins: 6000 },
  ];
  // Debug ads: how a pretend ad ends (?darehop_ads=off | nofill | dismiss; anything else plays it to the end)
  // and how long it covers the game. A debug ad is never paced, so every call plays one.
  var debugAds = query.get("darehop_ads") || "on";
  var DEBUG_AD_MS = 1500;
  // Whether a debug ad is playing (a second request meanwhile answers "busy", as on DareHop).
  var debugAdBusy = false;

  /**
   * Plays a pretend ad in debug mode: the same pause / mute / resume events a real host sends, then the result.
   * @param {string} kind "break" or "rewarded".
   * @param {string} placement The placement name.
   * @returns {Promise<Object>} The method's result.
   */
  function debugAd(kind, placement) {
    var r = function (status, shown) {
      return kind === "break" ? { shown: shown, status: status } : { rewarded: status === "viewed" && shown, shown: shown, status: status };
    };
    if (debugAds === "off") { debugLog("ads." + kind + " " + placement + ": disabled (?darehop_ads=off)"); return Promise.resolve(r("disabled", false)); }
    if (debugAdBusy) return Promise.resolve(r("busy", false));
    if (debugAds === "nofill") { debugLog("ads." + kind + " " + placement + ": no ad (?darehop_ads=nofill)"); return Promise.resolve(r("no_fill", false)); }
    debugAdBusy = true;
    debugLog("ads." + kind + " " + placement + ": pretend ad for " + DEBUG_AD_MS / 1000 + " s (on DareHop, break ads are paced: none in the first minute, then one every 2 minutes at most)");
    // The player's own settings, restored when the ad ends.
    var own = settings || { muted: false, language: "en" };
    dispatch("pause", { reason: "ad" });
    dispatch("settings", { muted: true, language: own.language });
    return new Promise(function (resolve) {
      setTimeout(function () {
        debugAdBusy = false;
        dispatch("settings", own);
        dispatch("resume", {});
        resolve(r(debugAds === "dismiss" ? "dismissed" : "viewed", true));
      }, DEBUG_AD_MS);
    });
  }

  /** @returns {Storage|null} localStorage, or null when blocked. */
  function ls() { try { return window.localStorage; } catch (e) { return null; } }
  /**
   * Revision of a debug save key (0 when absent).
   * @param {string} key Save key.
   * @returns {number}
   */
  function debugRev(key) {
    var s = ls(); if (!s || s.getItem(DV + key) == null) return 0;
    var n = Number(s.getItem(DR + key)); return n > 0 ? n : 1;
  }
  /**
   * Logs one debug line.
   * @param {string} text What happened.
   * @param {*} [data] Extra data.
   */
  function debugLog(text, data) { console.info("[DareHop debug] " + text, data === undefined ? "" : data); }
  /** @returns {boolean} Whether v is a string of 1 to max characters. */
  function str(v, max) { return typeof v === "string" && v.length > 0 && v.length <= max; }
  /** @returns {number} The debug Coin balance. */
  function debugCoins() { var s = ls(), n = s ? Number(s.getItem(DC)) : 0; return n > 0 ? n : 0; }
  /**
   * Adds Coins to the debug balance.
   * @param {number} n Coins to add.
   * @returns {number} The new balance.
   */
  function debugAddCoins(n) { var t = debugCoins() + n, s = ls(); if (s) { try { s.setItem(DC, String(t)); } catch (e) { /* kept in memory only */ } } return t; }

  /**
   * Answers one call locally, following the protocol's rules.
   * @param {string} method Protocol method.
   * @param {Object} p Params.
   * @returns {Promise<*>}
   */
  function debugCall(method, p) {
    var bad = function (m) { return fail("invalid_request", m); };
    if (METHODS.indexOf(method) < 0) {
      for (var i = 0; i < RESERVED.length; i++) if (method.indexOf(RESERVED[i]) === 0) return fail("not_supported", method + " is not available yet");
      return fail("unknown_method", "Unknown method " + method);
    }
    if (method !== "core.init" && method !== "game.loading" && !ready) return fail("not_initialized", "Call DareHop.init() first");
    var s = ls();
    switch (method) {
      case "core.init":
        debugLog("init (debug mode: nothing leaves this page)");
        return Promise.resolve({
          protocol: PROTOCOL, hostVersion: VERSION, environment: "debug",
          capabilities: ["player.read", "storage.read", "storage.write", "game.session", "game.score.submit", "analytics.event",
            "economy.balance.read", "economy.exchange"],
          player: { id: "p_debug", status: debugSigned ? "signed_in" : "guest", storage: debugSigned ? "cloud" : "local" },
          settings: settings || { muted: false, language: "en" },
          ads: { enabled: debugAds !== "off" },
        });
      case "player.get": return Promise.resolve(player);
      case "settings.get": return Promise.resolve(settings);
      case "storage.get": {
        if (!str(p.key, 64)) return bad("key must be 1 to 64 characters");
        var raw = s && s.getItem(DV + p.key);
        if (raw == null) return Promise.resolve({ key: p.key, value: null, revision: 0 });
        var v = null; try { v = JSON.parse(raw); } catch (e) { v = null; }
        return Promise.resolve({ key: p.key, value: v, revision: debugRev(p.key) });
      }
      case "storage.set": {
        if (!str(p.key, 64)) return bad("key must be 1 to 64 characters");
        var json; try { json = JSON.stringify(p.value === undefined ? null : p.value); } catch (e) { return bad("value must be JSON"); }
        if (json.length > MAX_SAVE) return fail("save_too_large", "Saves are limited to 64 KB per key");
        var cur = debugRev(p.key);
        if (p.expectedRevision !== undefined && p.expectedRevision !== cur) return fail("save_conflict", "This save changed since you read it", { currentRevision: cur });
        if (p.coinsDelta !== undefined && !(typeof p.coinsDelta === "number" && Math.floor(p.coinsDelta) === p.coinsDelta && Math.abs(p.coinsDelta) <= 1e12)) return bad("coinsDelta must be a whole number");
        if (!s) return fail("server_error", "Couldn't save on this device");
        try { s.setItem(DV + p.key, json); s.setItem(DR + p.key, String(cur + 1)); } catch (e) { return fail("server_error", "Couldn't save on this device"); }
        debugLog("storage.set " + p.key + " → revision " + (cur + 1));
        var saved = { key: p.key, revision: cur + 1 };
        // The change in the game's Coins, saved with it: plus earned, minus spent, never below 0. Guests have no Coins.
        if (p.coinsDelta !== undefined && debugSigned) {
          saved.coins = Math.max(0, debugCoins() + p.coinsDelta);
          try { s.setItem(DC, String(saved.coins)); } catch (e) { /* kept as it was */ }
          debugLog("storage.set: Coins " + (p.coinsDelta >= 0 ? "+" : "") + p.coinsDelta + " → " + saved.coins);
        }
        return Promise.resolve(saved);
      }
      case "storage.remove": {
        if (!str(p.key, 64)) return bad("key must be 1 to 64 characters");
        var r = debugRev(p.key);
        if (p.expectedRevision !== undefined && p.expectedRevision !== r) return fail("save_conflict", "This save changed since you read it", { currentRevision: r });
        if (s) { s.removeItem(DV + p.key); s.removeItem(DR + p.key); }
        return Promise.resolve({ key: p.key, removed: r > 0 });
      }
      case "game.loading": case "game.gameplayStart": case "game.gameplayStop":
        if (method !== "game.loading" || p.progress >= 1) debugLog(method);
        return Promise.resolve(null);
      case "game.sessionStart":
        if (debugOpen) return fail("session_already_open", "A session is already open. End it before starting another.", { sessionId: debugOpen });
        debugOpen = "debug-" + (++debugN);
        debugLog("session started " + debugOpen);
        return Promise.resolve({ sessionId: debugOpen });
      case "game.sessionEnd":
        if (p.score !== null && !(Math.floor(p.score) === p.score && p.score >= 0 && p.score <= 1e9)) return bad("score must be a whole number from 0 to 1,000,000,000, or null");
        if (!str(p.sessionId, 64) || p.sessionId !== debugOpen) return fail("session_not_found", "No open session with this id");
        debugOpen = null;
        debugLog("session ended " + p.sessionId + ", score " + p.score);
        return Promise.resolve({ sessionId: p.sessionId, status: "debug", note: "Debug mode: nothing is recorded", credits: 0 });
      case "analytics.event":
        if (!str(p.name, 64)) return bad("name must be 1 to 64 characters");
        debugLog("event " + p.name, p.data);
        return Promise.resolve({ accepted: true, persisted: false });
      case "diagnostics.error":
        debugLog("error " + p.message);
        return Promise.resolve({ accepted: true, persisted: false });
      // Economy in debug mode: fake Coins kept in localStorage, so a game can be built against the final shape.
      // Like the real thing, Coins need a signed-in player (?darehop_player=signed_in) and no dialog is shown.
      case "economy.getCoins": case "economy.getPackages": case "economy.buyPackage": {
        if (!debugSigned) return fail("not_signed_in", "Coins need a signed-in player. In debug mode add ?darehop_player=signed_in.");
        if (method === "economy.getCoins") return Promise.resolve({ coins: debugCoins() });
        if (method === "economy.getPackages") return Promise.resolve({ packages: DEBUG_PACKAGES.map(function (k) { return { id: k.id, title: k.title, credits: k.credits, coins: k.coins }; }) });
        if (!str(p.packageId, 64)) return bad("packageId must be 1 to 64 characters");
        var pack = null; for (var j = 0; j < DEBUG_PACKAGES.length; j++) if (DEBUG_PACKAGES[j].id === p.packageId) pack = DEBUG_PACKAGES[j];
        if (!pack) return fail("package_not_found", "No Coin package " + p.packageId);
        var total = debugAddCoins(pack.coins);
        debugLog("buyPackage " + pack.id + ": +" + pack.coins + " Coins (debug mode: no Credits are spent)");
        return Promise.resolve({ purchaseId: "debug_" + Date.now().toString(36), packageId: pack.id, coins: pack.coins, coinsTotal: total, creditsSpent: pack.credits });
      }
      // Ads in debug mode: a pretend ad with the host's events (see debugAd).
      case "ads.break": case "ads.rewarded": {
        var place = p.placement === undefined ? "default" : p.placement;
        if (typeof place !== "string" || !AD_PLACEMENT.test(place)) return bad("placement must be 1 to 32 letters, digits, _ or -");
        return debugAd(method === "ads.break" ? "break" : "rewarded", place);
      }
    }
    return fail("unknown_method", "Unknown method " + method);
  }

  // ---------- public API ----------

  /**
   * Rejects calls made before init succeeded, without a round trip.
   * @param {string} method Protocol method.
   * @param {Object} [params] Params.
   * @returns {Promise<*>}
   */
  function call(method, params) {
    if (!ready) return fail("not_initialized", "Call DareHop.init() first");
    return request(method, params);
  }
  /**
   * Fire-and-forget call: never throws or rejects (for loading, gameplay markers, analytics).
   * @returns {Promise<*>} Resolves with the result, or null on any failure.
   */
  function quiet(method, params) { return call(method, params).catch(function () { return null; }); }

  /**
   * An ad call that never rejects: a failure becomes a result saying no ad played, so a game needs no try/catch
   * around an ad. A host without ads (not_supported) reads as "disabled"; a mistake in the call is also logged.
   * @param {string} method "ads.break" or "ads.rewarded".
   * @param {string} [placement] The placement name.
   * @param {function(string): Object} empty Builds the "no ad" result for a status.
   * @returns {Promise<Object>}
   */
  function adCall(method, placement, empty) {
    var p = {};
    if (placement !== undefined && placement !== null) p.placement = String(placement);
    return call(method, p).then(null, function (err) {
      var code = err && err.code;
      if (code === "invalid_request" || code === "not_initialized") (console.warn || console.error).call(console, "DareHop SDK: " + method + ": " + err.message);
      return empty(code === "not_supported" || code === "unknown_method" ? "disabled" : "error");
    });
  }

  /**
   * Reports uncaught errors and unhandled rejections once the SDK is ready.
   * @param {string} message Error text.
   * @param {string} [stack] Stack trace.
   */
  function report(message, stack) {
    if (!ready) return;
    var p = { message: String(message).slice(0, 500) };
    if (typeof stack === "string") p.stack = stack.slice(0, 2000);
    request("diagnostics.error", p).catch(function () {});
  }
  window.addEventListener("error", function (e) { report(e.message, e.error && e.error.stack); });
  window.addEventListener("unhandledrejection", function (e) {
    var r = e.reason;
    report(r && r.message ? r.message : String(r), r && r.stack);
  });

  var api = {
    /** SDK version of this script. */
    version: VERSION,
    /** @returns {"host"|"debug"|"none"} How this SDK runs on this page. */
    get mode() { return mode; },
    /** Error type of every rejected call. */
    DareHopError: DareHopError,

    /**
     * Handshake. Call once, before anything else; later calls return the same promise.
     * @returns {Promise<Object>} { protocol, hostVersion, environment, capabilities, player, settings }
     */
    init: function () {
      if (initPromise) return initPromise;
      initPromise = request("core.init", { sdkVersion: VERSION }).then(function (r) {
        ready = r; settings = r.settings; player = r.player;
        // Deprecated fields for games written against the earlier init result.
        r.playerId = r.player.id;
        r.signedIn = r.player.status === "signed_in";
        // Deprecated "mute" listeners (registered before init) get the starting mute state.
        if (settings.muted) listeners.settings.slice().forEach(function (l) { if (l.original) { try { l(settings); } catch (e) { console.error(e); } } });
        return r;
      }, function (err) {
        // A failed init may be retried.
        initPromise = null;
        throw err;
      });
      return initPromise;
    },

    player: Object.freeze({
      /** @returns {Promise<{id: string, status: string, storage: string}>} The player as this game sees them. */
      get: function () { return call("player.get"); },
    }),

    storage: Object.freeze({
      /**
       * @param {string} key Save key, 1 to 64 characters.
       * @returns {Promise<{key: string, value: *, revision: number}>}
       */
      get: function (key) { return call("storage.get", { key: String(key) }); },
      /**
       * @param {string} key Save key.
       * @param {*} value Any JSON value up to 64 KB.
       * @param {{expectedRevision?: number, coinsDelta?: number}} [opts] expectedRevision: write only if the
       *   stored revision still equals this. coinsDelta: how the player's Coins in this game changed since
       *   your last save: plus for Coins earned in the game, minus for Coins spent on items. DareHop adds it
       *   to the Coin balance with the save (needs the economy.balance.read grant and a signed-in player).
       *   Send each change once; saving with expectedRevision makes a repeated request a no-op.
       * @returns {Promise<{key: string, revision: number, coins?: number}>} `coins` (when a change was sent) is the balance DareHop now holds.
       */
      set: function (key, value, opts) {
        var p = { key: String(key), value: value === undefined ? null : value };
        if (opts && opts.expectedRevision !== undefined) p.expectedRevision = opts.expectedRevision;
        if (opts && opts.coinsDelta !== undefined) p.coinsDelta = opts.coinsDelta;
        return call("storage.set", p);
      },
      /**
       * @param {string} key Save key.
       * @param {{expectedRevision?: number}} [opts] Conflict check.
       * @returns {Promise<{key: string, removed: boolean}>}
       */
      remove: function (key, opts) {
        var p = { key: String(key) };
        if (opts && opts.expectedRevision !== undefined) p.expectedRevision = opts.expectedRevision;
        return call("storage.remove", p);
      },
    }),

    game: Object.freeze({
      /**
       * Loading progress; at 1 the host hides its loading screen. Fire and forget.
       * Works before init too, so a game can report progress while it loads.
       * @param {number} progress 0 to 1.
       */
      loading: function (progress) {
        request("game.loading", { progress: Math.max(0, Math.min(1, +progress || 0)) }).catch(function () {});
      },
      /** The player is actively playing (level start, unpause). Fire and forget. */
      gameplayStart: function () { quiet("game.gameplayStart"); },
      /** A break: menu, pause, level end, game over. Fire and forget. */
      gameplayStop: function () { quiet("game.gameplayStop"); },
      /** @returns {Promise<{sessionId: string}>} A new round on the server. */
      start: function () { return call("game.sessionStart"); },
      /**
       * Ends a round.
       * @param {string} sessionId The id from start().
       * @param {{score?: number|null}} [result] A whole-number score (rounded down), or null for none.
       * @returns {Promise<{sessionId: string, status: string, note: string|null, credits: number}>}
       */
      end: function (sessionId, result) {
        var s = result && typeof result.score === "number" ? Math.floor(result.score) : null;
        return call("game.sessionEnd", { sessionId: String(sessionId), score: s });
      },
    }),

    settings: Object.freeze({
      /** @returns {Promise<{muted: boolean, language: string}>} Current platform settings. */
      get: function () { return call("settings.get"); },
    }),

    analytics: Object.freeze({
      /**
       * An analytics event. Fire and forget; resolves with { accepted, persisted }.
       * @param {string} name 1 to 64 characters.
       * @param {Object} [data] Up to 8 KB as JSON.
       * @returns {Promise<Object|null>}
       */
      event: function (name, data) { return quiet("analytics.event", { name: String(name), data: data || {} }); },
    }),

    economy: Object.freeze({
      /**
       * This game's Coins for this player. Needs the economy.balance.read grant and a signed-in player.
       * DareHop Credits are never shown to games.
       * @returns {Promise<{coins: number}>}
       */
      getCoins: function () { return call("economy.getCoins"); },
      /**
       * The Coin packages this game sells. A package is a fixed price in Credits for a fixed number
       * of Coins; players cannot buy single Coins. Use it to label buttons; DareHop's own dialog
       * shows the real price.
       * @returns {Promise<{packages: Array<{id: string, title: string, credits: number, coins: number}>}>}
       */
      getPackages: function () { return call("economy.getPackages"); },
      /**
       * Asks the player to buy a package. DareHop shows its own confirmation dialog, so this waits
       * for the player. Rejects with "cancelled" when they decline, "insufficient_credits" when they
       * lack the Credits, and "package_not_found" for an unknown id.
       * @param {string} packageId A package id from getPackages().
       * @returns {Promise<{purchaseId: string, packageId: string, coins: number, coinsTotal: number, creditsSpent: number}>} purchaseId matches the developer console's purchase log
       */
      buyPackage: function (packageId) { return call("economy.buyPackage", { packageId: String(packageId) }); },
    }),

    ads: Object.freeze({
      /** @returns {boolean} Whether this portal shows ads (false before init and on hosts without ads). Hide "watch an ad" buttons when false. */
      get enabled() { return !!(ready && ready.ads && ready.ads.enabled); },
      /**
       * A break ad: call it at a natural pause (level end, game over, before a restart), after gameplayStop().
       * DareHop decides whether an ad plays now (none in the first minute, then at most one every 2 minutes),
       * pauses and mutes the game while it plays (pause event reason "ad"), and resumes it after.
       * Continue the game when the promise settles. Never rejects.
       * @param {string} [placement] Where in the game, for reports: 1 to 32 letters, digits, _ or - (e.g. "level_end").
       * @returns {Promise<{shown: boolean, status: string}>}
       */
      "break": function (placement) { return adCall("ads.break", placement, function (s) { return { shown: false, status: s }; }); },
      /**
       * A rewarded ad: only after the player chose to watch one for a reward (a "Watch an ad for a hint" button).
       * Give the reward only when `rewarded` is true. DareHop pauses and mutes the game while the ad plays. Never rejects.
       * @param {string} [placement] Where in the game, for reports (e.g. "extra_life").
       * @returns {Promise<{rewarded: boolean, shown: boolean, status: string}>}
       */
      rewarded: function (placement) { return adCall("ads.rewarded", placement, function (s) { return { rewarded: false, shown: false, status: s }; }); },
    }),

    rewards: Object.freeze({
      /**
       * @deprecated Reward tables are gone. Add the Coins the player earned to `coinsDelta` on your next
       * storage.set instead. This call always fails with "not_supported".
       */
      claim: function () { return fail("not_supported", "rewards.claim is no longer available: send Coins earned in the game as coinsDelta with storage.set"); },
    }),

    /**
     * Listens to a host event.
     * @param {"pause"|"resume"|"settings"|"player"} name Event name.
     * @param {function(Object): void} fn Called with the event data.
     * @returns {function(): void} Call it to stop listening.
     */
    on: function (name, fn) {
      // Deprecated "mute" event: delivered from "settings" as { muted }.
      if (name === "mute" && typeof fn === "function") {
        var wrap = function (s) { fn({ muted: !!s.muted }); };
        wrap.original = fn;
        listeners.settings.push(wrap);
        // Earlier games learned the mute state only from this event: if init is already done and the
        // portal is muted, say so now (listeners added before init are told by init itself).
        if (ready && settings && settings.muted) wrap(settings);
        return function () { api.off("settings", wrap); };
      }
      if (!listeners[name] || typeof fn !== "function") throw new DareHopError("invalid_request", "Unknown event " + name);
      listeners[name].push(fn);
      return function () { api.off(name, fn); };
    },
    /**
     * Stops listening.
     * @param {string} name Event name.
     * @param {function} fn The listener given to on().
     */
    off: function (name, fn) {
      if (name === "mute") name = "settings";
      var a = listeners[name]; if (!a) return;
      for (var i = a.length - 1; i >= 0; i--) if (a[i] === fn || a[i].original === fn) a.splice(i, 1);
    },
  };

  // ---------- deprecated shortcuts (the SDK's earlier calls) ----------
  // Games uploaded before the current API keep working through these. New games use the API above.

  // The round opened through sessionStart(), so sessionEnd() can name it.
  var legacyRound = null;
  // sessionStart and sessionEnd run one at a time. Tic-Tac-Toe calls end() and then start()
  // without waiting. The end must finish, with the score it was given, before the next start.
  // Otherwise both calls end the same round and the reply from the first end erases the new one.
  var legacyTail = Promise.resolve();
  /**
   * Runs `fn` after every earlier sessionStart/sessionEnd, and keeps the queue moving if `fn` fails.
   * @param {function(): Promise<*>} fn The next shortcut call.
   * @returns {Promise<*>} What `fn` returns.
   */
  function legacyQueue(fn) {
    var run = legacyTail.then(fn, fn);
    legacyTail = run.then(function () {}, function () {});
    return run;
  }
  /** @deprecated Use game.loading(progress). */
  api.loading = function (p) { api.game.loading(p); };
  /**
   * @deprecated Use game.start(). A round still open from an earlier sessionStart() is ended first
   * with no score, so it is not left open forever. An end that is already in flight is left as it
   * was sent; this waits for it instead of ending that round again.
   * @returns {Promise<{sessionId: string}>}
   */
  api.sessionStart = function () {
    return legacyQueue(function () {
      var open = legacyRound; legacyRound = null;
      var before = open ? call("game.sessionEnd", { sessionId: open, score: null }).catch(function () {}) : Promise.resolve();
      return before.then(function () { return api.game.start(); }).then(function (r) { legacyRound = r.sessionId; return r; });
    });
  };
  /**
   * @deprecated Use game.end(sessionId, { score }).
   * @returns {Promise<{credits: number, status: string, note: string|null}>}
   */
  api.sessionEnd = function (o) {
    return legacyQueue(function () {
      if (!legacyRound) return fail("session_not_found", "No round in progress. Call sessionStart first.");
      var id = legacyRound;
      legacyRound = null;
      return api.game.end(id, o).then(function (r) {
        return { credits: r.credits, status: r.status, note: r.note };
      }, function (err) {
        // The end did not land. Remember the id so a later sessionStart can close it, unless a new
        // round was stored meanwhile.
        if (legacyRound === null) legacyRound = id;
        throw err;
      });
    });
  };
  /** @deprecated Use storage.get / storage.set. */
  api.save = Object.freeze({
    get: function (key) { return api.storage.get(key).then(function (r) { return r.value; }); },
    set: function (key, value) { return api.storage.set(key, value).then(function () { return { ok: true }; }); },
  });
  /** @deprecated Use analytics.event(name, data). */
  api.event = function (name, data) { api.analytics.event(name, data); };
  /**
   * @deprecated Use ads.break(placement) or ads.rewarded(placement). { kind: "rewarded" } plays a rewarded ad and
   * resolves { shown: true } only when the player watched it to the end; anything else is a paced break ad.
   */
  api.ad = function (o) {
    if (o && o.kind === "rewarded") return api.ads.rewarded().then(function (r) { return { shown: r.rewarded }; });
    return api.ads["break"]().then(function (r) { return { shown: r.shown }; });
  };
  /** @deprecated Credits can no longer buy game items directly. Game Coins replace them: see economy.buyPackage(). */
  api.spend = function () { return fail("not_supported", "spend is no longer available: DareHop Credits cannot buy game items directly"); };

  // Debug-only helpers (absent outside debug mode).
  if (mode === "debug") {
    api.debug = Object.freeze({
      /**
       * Simulates a host event.
       * @param {"pause"|"resume"|"settings"|"player"} name Event name.
       * @param {Object} [data] Event data (settings: { muted, language }; player: { status, storage, reloadRecommended }).
       */
      emit: function (name, data) {
        if (!listeners[name]) throw new DareHopError("invalid_request", "Unknown event " + name);
        dispatch(name, data || {});
      },
      /** Deletes every debug save and the debug Coin balance on this origin. */
      clearStorage: function () {
        var s = ls(); if (!s) return;
        for (var i = s.length - 1; i >= 0; i--) { var k = s.key(i); if (k && k.indexOf("dh:debug:") === 0) s.removeItem(k); }
      },
    });
  }

  window.DareHop = Object.freeze(api);
  // The same SDK under the FairPlay name, for games written against the FairPlay site's docs. DareHop stays for shipped games.
  if (!window.FairPlay) window.FairPlay = window.DareHop;
})();
