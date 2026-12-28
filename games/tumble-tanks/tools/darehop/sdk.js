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
 * Test mode: on the developer's own computer (localhost, a file: page) there is no DareHop, so the SDK answers every
 * call itself, with the same rules. init({ testMode: { player: "guest" } }) chooses the starting settings, and a
 * "Test mode" label in the game opens a menu to change them while testing. Inside a DareHop page the SDK always asks
 * that page: in the developer console's preview the console answers with a fake player, over the same messages as on
 * the live site, and testMode is ignored.
 *
 * The SDK's earlier calls (sessionStart, sessionEnd, save.get/set, loading, event, ad, spend, and
 * the "mute" event) are still accepted as deprecated shortcuts onto the current API (see the end of
 * this file), so games built against them keep running. `spend` answers not_supported: DareHop
 * Credits can no longer buy game items directly. Rounds are gone: game.start()/game.end() (and
 * sessionStart/sessionEnd) only mark gameplay now, as gameplayStart()/gameplayStop(), and keep no score.
 */
/*! DareHop game SDK
 * One script, served at /__darehop/sdk.js. The older path /__darehop/sdk-v1.js is this same file.
 * Store pages declare SDK 1.0. Calls return promises, except loading, gameplay markers, and analytics, which are fire and forget.
 *   DareHop.init({ testMode }) -> { protocol, hostVersion, environment, capabilities, player, settings }  (call once; testMode is optional and only for testing)
 *   DareHop.player.get() -> { id, status, storage }
 *   DareHop.player.login() -> { id, status, storage }  (asks a guest to log in; call it from a click; after a login the game reloads with the player signed in)
 *   DareHop.storage.get(key) -> { key, value, revision }
 *   DareHop.storage.set(key, value, opts) -> { key, revision, coins? }  (opts.expectedRevision is optional; opts.coinsDelta is how the game's Coins changed since its last save: plus for Coins the player earned in the game, minus for Coins spent on items. DareHop adds it to the Coin balance with the save)
 *   DareHop.storage.remove(key, opts) -> { key, removed }
 *   DareHop.game.loading(progress) -> (0 to 1; allowed before init)
 *   DareHop.game.gameplayStart() -> (the player is actively playing; DareHop's play time counts from here)
 *   DareHop.game.gameplayStop() -> (a menu, pause, level end or game over; play time stops)
 *   DareHop.settings.get() -> { muted, language }
 *   DareHop.analytics.event(name, data) -> { accepted, persisted }
 *   DareHop.economy.getCoins() -> { coins }  (this game's Coins; needs the economy.balance.read grant)
 *   DareHop.economy.getPackages() -> { packages }  (Coin packages: fixed Credits for fixed Coins)
 *   DareHop.economy.buyPackage(packageId) -> { purchaseId, packageId, coins, coinsTotal, creditsSpent }  (the player confirms in a DareHop dialog)
 *   DareHop.ads.enabled -> whether this portal shows ads (known after init)
 *   DareHop.ads.break(placement) -> { shown, status }  (between levels; DareHop paces it, pauses and mutes the game; never rejects)
 *   DareHop.ads.rewarded(placement) -> { rewarded, shown, status }  (the player chose to watch; reward only if rewarded; never rejects)
 *   DareHop.rooms.create({ maxPlayers, public, meta }) -> room  (multiplayer: a room other players join with room.code; needs the rooms.use grant)
 *   DareHop.rooms.join(code) / quickJoin({ maxPlayers, meta }) / list() / update({ joinable, meta }) / leave() / inviteLink()
 *   DareHop.rooms.send(data, to) -> (a message to the other players of the room; to = one member id, or everyone)
 *   DareHop.rooms.invite -> the room code of the invite link the page was opened from, or null
 *   DareHop.on(name, fn) -> (pause, resume, settings, player, rooms.message, rooms.joined, rooms.left, rooms.host, rooms.closed, rooms.connection)
 */
(function () {
  "use strict";

  // ---------- constants and environment ----------

  // Channel tag on every message (must equal SDK_CHANNEL in @darehop/contracts).
  var CHANNEL = "darehop-sdk";
  // Message format number on every message (the `v` field; docs/SDK_Protocol.md §2).
  var PROTOCOL = 1;
  // Internal build number of this script, sent at init so a host can refuse an SDK newer than itself.
  var VERSION = "1.4";
  // Default time a request may take, in ms (protocol §4).
  var TIMEOUT_MS = 30000;
  // Error codes worth retrying after a delay (protocol §9).
  var RETRYABLE = { timeout: 1, rate_limited: 1, network_error: 1, server_error: 1 };
  // Method prefixes whose undefined names are reserved (wallet, economy, rewards, store).
  var RESERVED = ["wallet.", "economy.", "rewards.", "store."];
  // Every method this SDK knows.
  var METHODS = ["core.init", "player.get", "storage.get", "storage.set", "storage.remove", "game.loading",
    "game.gameplayStart", "game.gameplayStop", "settings.get",
    "analytics.event", "diagnostics.error", "economy.getCoins", "economy.getPackages", "economy.buyPackage",
    "ads.break", "ads.rewarded",
    "rooms.create", "rooms.join", "rooms.quickJoin", "rooms.list", "rooms.send", "rooms.update", "rooms.leave", "rooms.inviteLink"];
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
  // Query parameters (the older switches of test mode).
  var query = new URLSearchParams(location.search);
  // Whether the game is opened on the developer's computer.
  var localPage = location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  // Whether a DareHop page frames this game.
  var hosted = framed && !!hostOrigin;
  // "host" = talk to the framing page; "test" = answer locally; "none" = every call fails.
  // Test mode is on from the start on a local page that nothing frames, or with the older switch ?darehop_debug=1.
  var mode = hosted ? "host" : !framed && (localPage || query.get("darehop_debug") === "1") ? "test" : "none";
  // Where init({ testMode }) counts: only where no DareHop page answers, on the developer's computer.
  var testAllowed = !hosted && (mode === "test" || localPage);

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
  var seq = 0, pending = {}, listeners = { pause: [], resume: [], settings: [], player: [],
    "rooms.message": [], "rooms.joined": [], "rooms.left": [], "rooms.host": [], "rooms.closed": [], "rooms.connection": [] };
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
    if (mode === "test") return testCall(method, params || {});
    if (mode !== "host") return fail("not_in_portal", "DareHop SDK: not running inside DareHop. Open the game on localhost to use test mode.");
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
    if (!hosted || e.source !== parentWin || e.origin !== hostOrigin) return;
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

  // ---------- test mode settings ----------

  // The choices of each setting, the default first. `coins` is checked apart: a whole number from 0.
  var TEST_CHOICES = {
    player: ["signed_in", "guest"],
    login: ["ask", "success", "cancelled"],
    purchase: ["success", "cancelled", "insufficient_credits"],
    ads: ["viewed", "dismissed", "no_fill", "disabled"],
  };
  var TEST_COINS = 1000;
  // The settings in use (null until init, and when test mode is off).
  var test = null;
  // sessionStorage key of the choices made in the menu, or by the fake login: they win over the code until the tab is closed.
  var TEST_MENU = "dh:test:menu";

  /**
   * Reads the `testMode` value given to init.
   * @param {boolean|number|Object} v true (or 1) for every default, or an object with the settings to change.
   * @returns {Object} Every setting, with defaults filled in.
   * @throws {DareHopError} invalid_request naming the correct settings or values.
   */
  function readTestMode(v) {
    var out = { coins: TEST_COINS }, k;
    for (k in TEST_CHOICES) out[k] = TEST_CHOICES[k][0];
    if (v === true || v === 1) return out;
    var quote = function (x) { return '"' + x + '"'; };
    if (typeof v !== "object" || Object.prototype.toString.call(v) === "[object Array]") throw new DareHopError("invalid_request", 'testMode must be true, false, or an object such as { player: "guest" }');
    for (k in v) {
      if (!Object.prototype.hasOwnProperty.call(v, k) || v[k] === undefined) continue;
      if (k === "coins") {
        if (!(typeof v.coins === "number" && Math.floor(v.coins) === v.coins && v.coins >= 0 && v.coins <= 1e12)) throw new DareHopError("invalid_request", "testMode.coins must be a whole number from 0");
      } else if (!Object.prototype.hasOwnProperty.call(TEST_CHOICES, k)) {
        throw new DareHopError("invalid_request", "testMode has no setting " + quote(k) + ". Use: player, coins, login, purchase, ads");
      } else if (TEST_CHOICES[k].indexOf(v[k]) < 0) {
        throw new DareHopError("invalid_request", "testMode." + k + " cannot be " + (typeof v[k] === "string" ? quote(v[k]) : String(v[k])) + ". Use: " + TEST_CHOICES[k].map(quote).join(", "));
      }
      out[k] = v[k];
    }
    return out;
  }

  /**
   * The settings when the code gives none: the defaults, or the older URL switches ?darehop_player=guest|signed_in
   * and ?darehop_ads=off|nofill|dismiss, which some game projects still use.
   * @returns {Object} Every setting.
   */
  function urlSettings() {
    var out = readTestMode(true), ads = { off: "disabled", nofill: "no_fill", dismiss: "dismissed" }[query.get("darehop_ads")];
    if (query.get("darehop_player") === "guest") out.player = "guest";
    if (ads) out.ads = ads;
    return out;
  }
  /** @returns {Object|null} The choices made in the menu in this tab, or null when there are none. */
  function menuChoices() {
    try { var c = JSON.parse(ss().getItem(TEST_MENU)); readTestMode(c); return c; } catch (e) { return null; }
  }
  /**
   * Remembers one choice for the next loads in this tab.
   * @returns {boolean} false when the browser blocks sessionStorage.
   */
  function saveChoice(name, value) {
    var c = menuChoices() || {}; c[name] = value;
    try { ss().setItem(TEST_MENU, JSON.stringify(c)); return true; } catch (e) { return false; }
  }
  /**
   * Sets test mode up at init, and turns it on when the code asks for it and this page allows it.
   * @param {Object} [opts] The argument of init.
   * @throws {DareHopError} invalid_request for a wrong setting (only where test mode is allowed, so a mistake never breaks the live game).
   */
  function setUpTestMode(opts) {
    var o = opts && typeof opts === "object" ? opts : {};
    var warn = function (t) { (console.warn || console.error).call(console, "DareHop SDK: " + t); };
    if (o.testMode === undefined && o.testmode !== undefined) warn("init() has no option \"testmode\". Write testMode, with a capital M.");
    if (o.testMode && !testAllowed) return warn("testMode is ignored here. It works only on your own computer; inside DareHop, the preview included, DareHop answers.");
    // Off in the code: a local page still answers itself (nothing else could), with the defaults.
    if (!o.testMode && mode !== "test") return;
    var code = o.testMode ? readTestMode(o.testMode) : urlSettings(), choices = menuChoices(), k;
    mode = "test";
    test = {};
    for (k in code) test[k] = choices && choices[k] !== undefined ? choices[k] : code[k];
    useTestSaves(test.player === "signed_in");
    testCoins = test.coins;
    showTestLabel();
  }

  // ---------- test mode windows (drawn inside the game's page) ----------

  // Base style of every element, so the game's own CSS does not change it.
  var UI = "all:initial;box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;";
  /**
   * Makes one element.
   * @param {string} tag Tag name.
   * @param {string} css Inline style, after the base style.
   * @param {string} [text] Text content.
   * @returns {HTMLElement}
   */
  function el(tag, css, text) {
    var e = document.createElement(tag);
    e.style.cssText = UI + css;
    if (text) e.textContent = text;
    return e;
  }
  /** Keeps clicks and keys in an element of the SDK away from the game. */
  function notForGame(e) {
    ["click", "mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "touchend", "keydown"].forEach(function (n) {
      e.addEventListener(n, function (x) { if (x) x.stopPropagation(); });
    });
  }
  /**
   * Opens a window that covers the game. A <dialog> is drawn above everything, a game in fullscreen too.
   * @param {HTMLElement[]} children What it shows.
   * @param {function(): void} [onEscape] Called when the Escape key is pressed.
   * @param {string} [css] More style for the window.
   * @returns {function(): void} Closes it. Does nothing when the page has no document body yet.
   */
  function cover(children, onEscape, css) {
    if (typeof document === "undefined" || !document.body) return function () {};
    var d = el("dialog", "position:fixed;top:0;left:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:16px;border:0;z-index:2147483647;" +
      "display:flex;flex-direction:column;align-items:center;justify-content:center;justify-content:safe center;gap:12px;overflow:auto;background:rgba(30,26,38,.92);text-align:center;" + (css || ""));
    children.forEach(function (c) { d.appendChild(c); });
    d.addEventListener("cancel", function (e) { e.preventDefault(); if (onEscape) onEscape(); });
    notForGame(d);
    document.body.appendChild(d);
    if (d.showModal) d.showModal();
    return function () { if (d.close) d.close(); if (d.parentNode) d.parentNode.removeChild(d); };
  }
  /** A line of text in a window. */
  function line(text, big) { return el("div", "text-align:center;color:#fff;font-size:" + (big ? "22px;font-weight:700" : "14px;line-height:20px;max-width:340px") + ";", text); }
  /** A button in a window. `small` makes a menu button. */
  function button(text, main, fn, small) {
    var b = el("button", "cursor:pointer;text-align:center;font-weight:600;border:1px solid #fff;" + (small ? "padding:5px 9px;border-radius:7px;font-size:12px;line-height:16px;" : "min-width:120px;padding:10px 18px;border-radius:10px;font-size:15px;") + (main ? "background:#fff;color:#1e1a26;" : "background:transparent;color:#fff;"), text);
    b.addEventListener("click", fn);
    return showFocus(b);
  }
  /** Shows which element has the keyboard (the base style removes the browser's own ring). */
  function showFocus(e) {
    e.addEventListener("focus", function () { e.style.outline = "2px solid #5cc8e6"; e.style.outlineOffset = "2px"; });
    e.addEventListener("blur", function () { e.style.outline = "none"; });
    return e;
  }
  // The "Test mode" label, and the texts of the menu's choices, in the order of TEST_CHOICES.
  var testLabel = null;
  var MENU = {
    player: ["Player", "Signed in", "Guest"],
    login: ["Login", "Ask", "Success", "Cancelled"],
    purchase: ["Purchase", "Success", "Cancelled", "Not enough Credits"],
    ads: ["Ads", "Viewed", "Closed early", "No ad", "Off"],
  };
  /** Writes the label's text: who plays, and whether the menu changed the code's settings. */
  function writeTestLabel() { if (testLabel) testLabel.textContent = "Test mode · " + (test.player === "guest" ? "guest" : "signed in") + (menuChoices() ? " · changed" : ""); }
  /**
   * Shows the small "Test mode" label in a corner of the game, so nobody takes these answers for real ones. A click
   * opens the menu; it can be dragged out of the way.
   */
  function showTestLabel() {
    if (typeof document === "undefined" || testLabel) return;
    var b = testLabel = el("button", "position:fixed;left:6px;bottom:6px;z-index:2147483646;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;padding:3px 8px;border-radius:6px;background:rgba(30,26,38,.8);color:#fff;font-size:11px;line-height:16px;");
    b.title = "Change the test settings. Drag to move.";
    writeTestLabel();
    // Where the pointer went down, and whether it moved since (a drag, not a click).
    var from = null, moved = false;
    b.addEventListener("pointerdown", function (e) {
      var r = b.getBoundingClientRect();
      from = { x: e.clientX, y: e.clientY, left: r.left, top: r.top }; moved = false;
      if (b.setPointerCapture) b.setPointerCapture(e.pointerId);
    });
    b.addEventListener("pointermove", function (e) {
      if (!from || (!moved && Math.abs(e.clientX - from.x) + Math.abs(e.clientY - from.y) < 5)) return;
      moved = true;
      b.style.bottom = "auto";
      b.style.left = Math.max(0, Math.min(window.innerWidth - b.offsetWidth, from.left + e.clientX - from.x)) + "px";
      b.style.top = Math.max(0, Math.min(window.innerHeight - b.offsetHeight, from.top + e.clientY - from.y)) + "px";
    });
    ["pointerup", "pointercancel"].forEach(function (n) { b.addEventListener(n, function () { from = null; }); });
    // Keep the keyboard with the game: otherwise its next Space or Enter would press the label.
    b.addEventListener("mousedown", function (e) { e.preventDefault(); });
    b.addEventListener("click", function () { if (!moved) openTestMenu(); moved = false; });
    notForGame(showFocus(b));
    var add = function () { document.body.appendChild(b); };
    if (document.body) add(); else document.addEventListener("DOMContentLoaded", add);
  }
  /**
   * Opens the menu that changes the test settings. The game is paused while it is open. Who plays, the Coins, and
   * ads on or off are things a game reads at its start, so changing one of them reloads the game.
   */
  function openTestMenu() {
    var closeWindow = function () {};
    var close = function () { closeWindow(); dispatch("resume", {}); };
    /** Applies one choice: for the next call, or with a reload. */
    var choose = function (name, value) {
      if (test[name] === value) return;
      var kept = saveChoice(name, value);
      if (name === "player" || name === "coins" || (name === "ads" && (value === "disabled" || test.ads === "disabled"))) {
        if (kept) location.reload();
        else draw("This browser blocks storage here, so this choice cannot survive the reload. Set it in the code: testMode: { " + name + ": " + JSON.stringify(value) + " }.");
        return;
      }
      test[name] = value;
      draw();
    };
    var row = function (title, items) {
      var r = el("div", "display:flex;flex-wrap:wrap;align-items:center;gap:6px;width:100%;max-width:400px;");
      r.appendChild(el("div", "width:72px;color:#fff;font-size:13px;line-height:18px;", title));
      items.forEach(function (i) { r.appendChild(i); });
      return r;
    };
    var draw = function (note) {
      var parts = [];
      ["player", "coins", "login", "purchase", "ads"].forEach(function (name) {
        if (name === "coins") {
          var n = showFocus(el("input", "width:96px;padding:5px 8px;border:1px solid #fff;border-radius:7px;background:#fff;color:#1e1a26;font-size:12px;line-height:16px;"));
          n.type = "number"; n.min = "0"; n.step = "1"; n.value = String(test.coins);
          n.setAttribute("aria-label", "Coins at the start");
          var set = function () {
            var v = Number(n.value);
            if (n.value === "" || Math.floor(v) !== v || v < 0 || v > 1e12) return draw("Coins must be a whole number from 0.");
            choose("coins", v);
          };
          n.addEventListener("keydown", function (e) { if (e.key === "Enter") set(); });
          return parts.push(row("Coins", [n, button("Set", false, set, true)]));
        }
        parts.push(row(MENU[name][0], TEST_CHOICES[name].map(function (value, i) {
          var b = button(MENU[name][i + 1], test[name] === value, function () { choose(name, value); }, true);
          b.setAttribute("aria-pressed", String(test[name] === value));
          return b;
        })));
      });
      parts.push(line(note || "Player, Coins and ads on or off reload the game. Choices stay until you close this tab."));
      var last = [button("Close", true, close, true), button("Hide label", false, function () { close(); testLabel.style.display = "none"; }, true)];
      if (menuChoices()) last.push(button("Reset to code settings", false, function () { try { ss().removeItem(TEST_MENU); } catch (e) { /* nothing is kept */ } location.reload(); }, true));
      parts.push(row("", last));
      writeTestLabel();
      closeWindow();
      closeWindow = cover(parts, close, "gap:7px;padding:6px 12px;");
    };
    dispatch("pause", { reason: "dialog" });
    draw();
  }

  // ---------- test mode answers (local, with DareHop's rules) ----------

  // Saves in localStorage, apart from real saves: a guest's and an account's apart too, as on DareHop. SV and SR are the
  // prefixes of the values and revisions of the player of this run (useTestSaves).
  var SAVES = "dh:test:", SV = "", SR = "";
  // The Coin balance: starts at the `coins` setting on every page load.
  var testCoins = 0;
  // Demo Coin packages. Real packages come from the game's developer settings in DareHop.
  var TEST_PACKAGES = [
    { id: "small", title: "Small pack", credits: 10, coins: 1000 },
    { id: "large", title: "Large pack", credits: 50, coins: 6000 },
  ];
  // How long a test ad covers the game, in ms. Test ads are never paced, so every call plays one.
  var TEST_AD_MS = 1500;
  // Whether a test ad is playing (a second request meanwhile answers "busy", as on DareHop).
  var testAdBusy = false;

  /**
   * Plays a test ad: a "Test ad" window covers the game, with the same pause / mute / resume events a real host
   * sends, then the result. A rewarded ad can be closed early (no reward), as on DareHop.
   * @param {string} kind "break" or "rewarded".
   * @param {string} placement The placement name.
   * @returns {Promise<Object>} The method's result.
   */
  function testAd(kind, placement) {
    var r = function (status, shown) {
      return kind === "break" ? { shown: shown, status: status } : { rewarded: status === "viewed" && shown, shown: shown, status: status };
    };
    var ends = test.ads;
    if (ends === "disabled") { testLog("ads." + kind + " " + placement + ": ads are turned off"); return Promise.resolve(r("disabled", false)); }
    if (testAdBusy) return Promise.resolve(r("busy", false));
    if (ends === "no_fill") { testLog("ads." + kind + " " + placement + ": no ad available"); return Promise.resolve(r("no_fill", false)); }
    testAdBusy = true;
    testLog("ads." + kind + " " + placement + ": test ad for " + TEST_AD_MS / 1000 + " s (on DareHop, break ads are paced: none in the first minute, then one every 2 minutes at most)");
    // The player's own settings, restored when the ad ends.
    var own = settings || { muted: false, language: "en" };
    dispatch("pause", { reason: "ad" });
    dispatch("settings", { muted: true, language: own.language });
    return new Promise(function (resolve) {
      var timer, closeWindow = function () {};
      var end = function (status) {
        if (!testAdBusy) return;
        testAdBusy = false;
        clearTimeout(timer);
        closeWindow();
        dispatch("settings", own);
        dispatch("resume", {});
        resolve(r(status, true));
      };
      timer = setTimeout(function () { end(ends); }, TEST_AD_MS);
      if (typeof document === "undefined") return;
      var parts = [line("Test ad", true), line(kind === "break" ? "Break ad. The game should be paused and silent now." : "Rewarded ad. Close it early to test a player who gets no reward.")];
      if (kind === "rewarded") parts.push(button("Close", false, function () { end("dismissed"); }));
      closeWindow = cover(parts);
    });
  }

  // The saves when the browser blocks localStorage (a preview frame with third-party storage off): kept until the page closes.
  var memory = {}, memoryStore = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(memory, k) ? memory[k] : null; },
    setItem: function (k, v) { memory[k] = String(v); },
    removeItem: function (k) { delete memory[k]; },
    key: function (i) { return Object.keys(memory)[i] || null; },
    get length() { return Object.keys(memory).length; },
  };
  /** @returns {Storage|null} localStorage, or null when blocked (memory instead, in test mode). */
  function ls() { var s = null; try { s = window.localStorage; } catch (e) { s = null; } return s || (mode === "test" ? memoryStore : null); }
  /** @returns {Storage|null} sessionStorage, or null when blocked. */
  function ss() { try { return window.sessionStorage || null; } catch (e) { return null; } }
  /**
   * Points the save functions at the guest's saves or account saves.
   * @param {boolean} account true for the signed-in player's saves.
   */
  function useTestSaves(account) { SV = SAVES + (account ? "account" : "guest") + ":v:"; SR = SAVES + (account ? "account" : "guest") + ":r:"; }
  /** A fake login: the guest's saves move to the account, but only when the account has none. */
  function moveGuestSaves() {
    var s = ls(), from = SAVES + "guest:v:", to = SAVES + "account:v:", keys = [];
    for (var i = 0; i < s.length; i++) keys.push(s.key(i));
    if (keys.some(function (k) { return k.indexOf(to) === 0; })) { testLog("login: the account already has saves, so the guest's saves stay where they are"); return; }
    keys = keys.filter(function (k) { return k.indexOf(from) === 0; });
    keys.forEach(function (k) {
      var name = k.slice(from.length);
      s.setItem(to + name, s.getItem(k)); s.setItem(SAVES + "account:r:" + name, "1");
      s.removeItem(k); s.removeItem(SAVES + "guest:r:" + name);
    });
    testLog("login: " + keys.length + " guest save(s) moved to the account");
  }

  // The open login request, so a second call while the window is open gets the same answer.
  var loginPromise = null;
  /**
   * player.login() in test mode: a fake login window (or the answer fixed by testMode.login). After a login the
   * page reloads as a signed-in player, as it will on DareHop, so the promise then never settles.
   * @returns {Promise<Object>} Rejects with "cancelled" when the player closes the window.
   */
  function testLogin() {
    if (loginPromise) return loginPromise;
    loginPromise = new Promise(function (resolve, reject) {
      var closeWindow = function () {};
      var no = function () { loginPromise = null; closeWindow(); dispatch("resume", {}); reject(new DareHopError("cancelled", "The player closed the login window")); };
      var yes = function () {
        if (!saveChoice("player", "signed_in")) {
          loginPromise = null; closeWindow(); dispatch("resume", {});
          return reject(new DareHopError("not_supported", 'This browser blocks storage here, so the fake login cannot survive the reload. Use testMode: { player: "signed_in" } instead.'));
        }
        moveGuestSaves();
        testLog("login: reloading as a signed-in player");
        location.reload();
      };
      dispatch("pause", { reason: "dialog" });
      if (test.login === "success") return yes();
      if (test.login === "cancelled" || typeof document === "undefined" || !document.body) return no();
      closeWindow = cover([line("Log in", true), line("Test login window. On DareHop the real one opens here. No account is used."), button("Log in", true, yes), button("Close", false, no)], no);
    });
    return loginPromise;
  }
  /**
   * Revision of a save key (0 when absent).
   * @param {string} key Save key.
   * @returns {number}
   */
  function testRev(key) {
    var s = ls(); if (!s || s.getItem(SV + key) == null) return 0;
    var n = Number(s.getItem(SR + key)); return n > 0 ? n : 1;
  }
  /**
   * Logs one line.
   * @param {string} text What happened.
   * @param {*} [data] Extra data.
   */
  function testLog(text, data) { console.info("[DareHop test] " + text, data === undefined ? "" : data); }
  /** @returns {boolean} Whether v is a string of 1 to max characters. */
  function str(v, max) { return typeof v === "string" && v.length > 0 && v.length <= max; }
  /**
   * Adds Coins to the balance, or takes them away; it never goes below 0.
   * @param {number} n Coins to add (negative: take away).
   * @returns {number} The new balance.
   */
  function addTestCoins(n) { testCoins = Math.max(0, testCoins + n); return testCoins; }

  /**
   * Answers one call locally, following the protocol's rules.
   * @param {string} method Protocol method.
   * @param {Object} p Params.
   * @returns {Promise<*>}
   */
  function testCall(method, p) {
    var bad = function (m) { return fail("invalid_request", m); };
    if (METHODS.indexOf(method) < 0) {
      for (var i = 0; i < RESERVED.length; i++) if (method.indexOf(RESERVED[i]) === 0) return fail("not_supported", method + " is not available yet");
      return fail("unknown_method", "Unknown method " + method);
    }
    if (method !== "core.init" && method !== "game.loading" && !ready) return fail("not_initialized", "Call DareHop.init() first");
    var s = ls();
    switch (method) {
      case "core.init":
        testLog("init (test mode: the SDK answers every call itself)", test);
        return Promise.resolve({
          protocol: PROTOCOL, hostVersion: VERSION, environment: "test",
          capabilities: ["player.read", "storage.read", "storage.write", "analytics.event",
            "economy.balance.read", "economy.exchange"],
          player: { id: "p_test", status: test.player, storage: test.player === "signed_in" ? "cloud" : "local" },
          settings: settings || { muted: false, language: "en" },
          ads: { enabled: test.ads !== "disabled" },
        });
      case "player.get": return Promise.resolve(player);
      case "settings.get": return Promise.resolve(settings);
      case "storage.get": {
        if (!str(p.key, 64)) return bad("key must be 1 to 64 characters");
        var raw = s && s.getItem(SV + p.key);
        if (raw == null) return Promise.resolve({ key: p.key, value: null, revision: 0 });
        var v = null; try { v = JSON.parse(raw); } catch (e) { v = null; }
        return Promise.resolve({ key: p.key, value: v, revision: testRev(p.key) });
      }
      case "storage.set": {
        if (!str(p.key, 64)) return bad("key must be 1 to 64 characters");
        var json; try { json = JSON.stringify(p.value === undefined ? null : p.value); } catch (e) { return bad("value must be JSON"); }
        if (json.length > MAX_SAVE) return fail("save_too_large", "Saves are limited to 64 KB per key");
        var cur = testRev(p.key);
        if (p.expectedRevision !== undefined && p.expectedRevision !== cur) return fail("save_conflict", "This save changed since you read it", { currentRevision: cur });
        if (p.coinsDelta !== undefined && !(typeof p.coinsDelta === "number" && Math.floor(p.coinsDelta) === p.coinsDelta && Math.abs(p.coinsDelta) <= 1e12)) return bad("coinsDelta must be a whole number");
        try { s.setItem(SV + p.key, json); s.setItem(SR + p.key, String(cur + 1)); } catch (e) { return fail("server_error", "Couldn't save on this device"); }
        testLog("storage.set " + p.key + " → revision " + (cur + 1));
        var saved = { key: p.key, revision: cur + 1 };
        // The change in the game's Coins, saved with it: plus earned, minus spent, never below 0. Guests have no Coins.
        if (p.coinsDelta !== undefined && test.player === "signed_in") {
          saved.coins = addTestCoins(p.coinsDelta);
          testLog("storage.set: Coins " + (p.coinsDelta >= 0 ? "+" : "") + p.coinsDelta + " → " + saved.coins);
        }
        return Promise.resolve(saved);
      }
      case "storage.remove": {
        if (!str(p.key, 64)) return bad("key must be 1 to 64 characters");
        var r = testRev(p.key);
        if (p.expectedRevision !== undefined && p.expectedRevision !== r) return fail("save_conflict", "This save changed since you read it", { currentRevision: r });
        if (s) { s.removeItem(SV + p.key); s.removeItem(SR + p.key); }
        return Promise.resolve({ key: p.key, removed: r > 0 });
      }
      case "game.loading": case "game.gameplayStart": case "game.gameplayStop":
        if (method !== "game.loading" || p.progress >= 1) testLog(method);
        return Promise.resolve(null);
      case "analytics.event":
        if (!str(p.name, 64)) return bad("name must be 1 to 64 characters");
        testLog("event " + p.name, p.data);
        return Promise.resolve({ accepted: true, persisted: false });
      case "diagnostics.error":
        testLog("error " + p.message);
        return Promise.resolve({ accepted: true, persisted: false });
      // Fake Coins, so a game can be built against the final shape. As on DareHop, they need a signed-in player. No dialog is shown.
      case "economy.getCoins": case "economy.getPackages": case "economy.buyPackage": {
        if (test.player !== "signed_in") return fail("not_signed_in", "Coins need a signed-in player. This test player is a guest: call DareHop.player.login(), or change the player in the Test mode menu.");
        if (method === "economy.getCoins") return Promise.resolve({ coins: testCoins });
        if (method === "economy.getPackages") return Promise.resolve({ packages: TEST_PACKAGES.map(function (k) { return { id: k.id, title: k.title, credits: k.credits, coins: k.coins }; }) });
        if (!str(p.packageId, 64)) return bad("packageId must be 1 to 64 characters");
        var pack = null; for (var j = 0; j < TEST_PACKAGES.length; j++) if (TEST_PACKAGES[j].id === p.packageId) pack = TEST_PACKAGES[j];
        // The game's own packages are not known here, so any other id sells the small pack's Coins.
        if (!pack) {
          pack = { id: p.packageId, credits: TEST_PACKAGES[0].credits, coins: TEST_PACKAGES[0].coins };
          testLog("buyPackage " + pack.id + ": not a demo package (small, large). On DareHop this id must exist on your game's Coins tab.");
        }
        if (test.purchase !== "success") return fail(test.purchase, test.purchase === "cancelled" ? "The player cancelled" : "The player does not have enough Credits");
        var total = addTestCoins(pack.coins);
        testLog("buyPackage " + pack.id + ": +" + pack.coins + " Coins (no Credits are spent)");
        return Promise.resolve({ purchaseId: "test_" + Date.now().toString(36), packageId: pack.id, coins: pack.coins, coinsTotal: total, creditsSpent: pack.credits });
      }
      // Rooms need two players, so they are tested where two can play: the Game kit or the console preview, open in two tabs.
      case "rooms.create": case "rooms.join": case "rooms.quickJoin": case "rooms.list": case "rooms.send":
      case "rooms.update": case "rooms.leave": case "rooms.inviteLink":
        return fail("not_supported", "Rooms are not in test mode. Test them in the Game kit or the developer console preview: open it in two tabs, one for each player.");
      // A test ad, with the host's events (see testAd).
      case "ads.break": case "ads.rewarded": {
        var place = p.placement === undefined ? "default" : p.placement;
        if (typeof place !== "string" || !AD_PLACEMENT.test(place)) return bad("placement must be 1 to 32 letters, digits, _ or -");
        return testAd(method === "ads.break" ? "break" : "rewarded", place);
      }
    }
    return fail("unknown_method", "Unknown method " + method);
  }

  // ---------- public API ----------

  /**
   * A rooms call with the given options, without the ones left out (so the host's defaults apply).
   * @param {string} method Protocol method.
   * @param {Object} [o] The options.
   * @param {Array<string>} keys The options the call has.
   * @returns {Promise<*>}
   */
  function roomCall(method, o, keys) {
    var p = {};
    if (o !== undefined && o !== null) {
      if (typeof o !== "object") return fail("invalid_request", "Room options must be an object, such as { maxPlayers: 2 }");
      for (var i = 0; i < keys.length; i++) if (o[keys[i]] !== undefined) p[keys[i]] = o[keys[i]];
    }
    return call(method, p);
  }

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

  // Whether the game was told, once, that rounds are gone.
  var roundsWarned = false;
  /** Says once, in the console, that game.start()/game.end() only mark gameplay now. */
  function removedRounds() {
    if (roundsWarned) return;
    roundsWarned = true;
    (console.warn || console.error).call(console, "DareHop SDK: game.start() and game.end() are removed. They now only mark gameplay, and no score is kept. Use game.gameplayStart() and game.gameplayStop().");
  }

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
    /** @returns {"host"|"test"|"none"} How this SDK runs on this page. */
    get mode() { return mode; },
    /** Error type of every rejected call. */
    DareHopError: DareHopError,

    /**
     * Handshake. Call once, before anything else; later calls return the same promise.
     * @param {{testMode?: boolean|Object}} [opts] testMode: the settings of test mode, where the SDK answers every call itself. true, or
     *   { player: "signed_in" | "guest", coins: 1000, login: "ask" | "success" | "cancelled",
     *     purchase: "success" | "cancelled" | "insufficient_credits", ads: "viewed" | "dismissed" | "no_fill" | "disabled" }
     *   (the first choice is the default). Test mode is always on when the game runs on your own
     *   computer. Inside DareHop, the console preview included, this option is ignored and DareHop answers.
     * @returns {Promise<Object>} { protocol, hostVersion, environment, capabilities, player, settings }
     */
    init: function (opts) {
      if (initPromise) return initPromise;
      try { setUpTestMode(opts); } catch (e) { return Promise.reject(e); }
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
      /**
       * Asks a guest to log in. A signed-in player resolves at once. After a login the game's page reloads with the
       * player signed in, so save first. The guest's saves move to the account only when it has none in this game. Call
       * it from a click on a login button.
       * @returns {Promise<{id: string, status: string, storage: string}>} Rejects with "cancelled" when the player closes the window.
       */
      login: function () {
        if (!ready) return fail("not_initialized", "Call DareHop.init() first");
        if (player.status === "signed_in") return Promise.resolve(player);
        if (mode === "test") return testLogin();
        if (loginPromise) return loginPromise;
        loginPromise = request("player.login").then(function (p) { loginPromise = null; player = p; return p; }, function (err) {
          loginPromise = null;
          // A host from before this call does not know its name.
          throw err.code === "unknown_method" ? new DareHopError("not_supported", "player.login() is not available here yet") : err;
        });
        return loginPromise;
      },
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
      /**
       * @deprecated Rounds are gone. Use gameplayStart(). Kept so older games keep running: it marks gameplay and
       * resolves at once, with no round on the server.
       * @returns {Promise<{sessionId: string}>}
       */
      start: function () { removedRounds(); quiet("game.gameplayStart"); return Promise.resolve({ sessionId: "none" }); },
      /**
       * @deprecated Rounds and scores are gone. Use gameplayStop(). Kept so older games keep running: it marks the end
       * of gameplay and resolves at once; the score is not kept.
       * @returns {Promise<{sessionId: string, status: string, note: null, credits: number}>}
       */
      end: function (sessionId) {
        removedRounds(); quiet("game.gameplayStop");
        return Promise.resolve({ sessionId: String(sessionId), status: "none", note: null, credits: 0 });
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

    rooms: Object.freeze({
      /**
       * The room code of the invite link this page was opened from (e.g. "K7QX2M"), or null. Offer to join it:
       * `if (DareHop.rooms.invite) DareHop.rooms.join(DareHop.rooms.invite)`. Known after init.
       */
      get invite() { return (ready && ready.room && ready.room.invite) || null; },
      /**
       * Makes a room and joins it as its host. Other players join with room.code, an invite link, or quickJoin (public rooms).
       * @param {{maxPlayers?: number, public?: boolean, meta?: *}} [opts] maxPlayers 2 to 8 (default 2); public: listed and
       *   found by quickJoin (default false); meta: what the room is, such as { mode: "duel" } (at most 512 characters as JSON).
       * @returns {Promise<Object>} The room: { code, you, hostId, members, maxPlayers, joinable, public, meta }.
       */
      create: function (opts) { return roomCall("rooms.create", opts, ["maxPlayers", "public", "meta"]); },
      /**
       * Joins a room by its code. Rejects with room_not_found, room_full, room_closed or wrong_build (another version of the game).
       * @param {string} code The 6-character code.
       * @returns {Promise<Object>} The room.
       */
      join: function (code) { return call("rooms.join", { code: String(code) }); },
      /**
       * Joins the oldest open public room of this version of the game, or makes a public one when none has a place.
       * @param {{maxPlayers?: number, meta?: *}} [opts] For the room made when none is open.
       * @returns {Promise<Object>} The room.
       */
      quickJoin: function (opts) { return roomCall("rooms.quickJoin", opts, ["maxPlayers", "meta"]); },
      /** @returns {Promise<{rooms: Array<{code: string, players: number, maxPlayers: number, meta: *}>}>} Open public rooms with a free place. */
      list: function () { return call("rooms.list"); },
      /**
       * Sends a message to the other players in the room (not to yourself). At most 20 a second and 4096 characters as JSON:
       * send what changed a few times a second, not every frame.
       * @param {*} data Any JSON value.
       * @param {string} [to] One member's id; without it, everyone else in the room.
       * @returns {Promise<null>}
       */
      send: function (data, to) { var p = { data: data === undefined ? null : data }; if (to !== undefined && to !== null) p.to = String(to); return call("rooms.send", p); },
      /**
       * The host changes the room: joinable false when the match starts, so no one joins in the middle.
       * @param {{joinable?: boolean, meta?: *}} changes
       * @returns {Promise<Object>} The room.
       */
      update: function (changes) { return roomCall("rooms.update", changes, ["joinable", "meta"]); },
      /** Leaves the room. @returns {Promise<null>} */
      leave: function () { return call("rooms.leave"); },
      /** @returns {Promise<{url: string}>} A link that opens this game on DareHop with the room's code, for the player to share. */
      inviteLink: function () { return call("rooms.inviteLink"); },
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
     * Rooms: "rooms.message" { from, data }, "rooms.joined" { member }, "rooms.left" { memberId, reason },
     * "rooms.host" { hostId } (the host left: this member is host now), "rooms.closed" { reason } (the player is in no room
     * now), "rooms.connection" { state: "reconnecting" | "connected" } (show "Reconnecting…" meanwhile).
     * @param {string} name Event name: pause, resume, settings, player, or a rooms event.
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

  /** @deprecated Use game.loading(progress). */
  api.loading = function (p) { api.game.loading(p); };
  /**
   * @deprecated Rounds are gone. Use game.gameplayStart(). Marks gameplay and resolves at once.
   * @returns {Promise<{sessionId: string}>}
   */
  api.sessionStart = function () { return api.game.start(); };
  /**
   * @deprecated Rounds and scores are gone. Use game.gameplayStop(). Marks the end of gameplay and resolves at once.
   * @returns {Promise<{credits: number, status: string, note: null}>}
   */
  api.sessionEnd = function () { return api.game.end("none").then(function (r) { return { credits: r.credits, status: r.status, note: r.note }; }); };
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

  // Helpers that exist only in test mode.
  var testTools = Object.freeze({
    /**
     * Simulates a host event.
     * @param {"pause"|"resume"|"settings"|"player"} name Event name.
     * @param {Object} [data] Event data (settings: { muted, language }; player: { status, storage, reloadRecommended }).
     */
    emit: function (name, data) {
      if (!listeners[name]) throw new DareHopError("invalid_request", "Unknown event " + name);
      dispatch(name, data || {});
    },
    /** Deletes every test save on this origin (those of the earlier debug mode too) and gives the starting Coins back. */
    clearStorage: function () {
      var s = ls();
      for (var i = s.length - 1; i >= 0; i--) { var k = s.key(i); if (k && /^dh:(test|debug):/.test(k)) s.removeItem(k); }
      if (test) testCoins = test.coins;
    },
  });
  /** `DareHop.test`, undefined outside test mode. `DareHop.debug` is its earlier name (deprecated). */
  ["test", "debug"].forEach(function (name) {
    Object.defineProperty(api, name, { enumerable: true, get: function () { return mode === "test" ? testTools : undefined; } });
  });

  window.DareHop = Object.freeze(api);
  // The same SDK under the FairPlay name, for games written against the FairPlay site's docs. DareHop stays for shipped games.
  if (!window.FairPlay) window.FairPlay = window.DareHop;
})();
