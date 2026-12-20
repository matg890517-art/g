/*
 * File: games/tile-harbor/src/screens.ts (DareHop first-party game "Tile Harbor").
 *
 * Screens and popups: the menu layout (landscape and portrait), the Adventure map, and the
 * Settings, Pause, Game Over, New Best, Level Complete, Rewards, How to Play, Themes, Ranking
 * and Stats popups. Also harbor environments (Themes), the daily streak and daily login rewards.
 */
import { TH, type CoinPackage } from "./state";
import { RECORD_MODES } from "./engine";
import { SPRITES } from "./atlas";
import type { LoginResult } from "./core";
import { adBusy, coinAdLabel, coinAdNow, nextAdIn, nextRun, rewardWaitMs, watchForCoins, watchForReplace } from "./offers";
const P = TH.profile;
const S: Record<string, any> = TH.screens = { current: "menu" };

// ---------- Environments ----------
TH.THEMES = [
  { id: "sunny", name: "Sunny Cove", env: "", level: 0, price: 0 },
  { id: "coral", name: "Coral Sunset", env: "sunset", level: 9, price: 400 },
  { id: "misty", name: "Misty Isles", env: "misty", level: 18, price: 800 },
  { id: "moon", name: "Moonlit Port", env: "night", level: 27, price: 1200 },
];
TH.currentEnv = function () {
  var t = TH.THEMES.filter(function (x) { return x.id === P.themes.current; })[0];
  return t ? t.env : "";
};
TH.setEnv = function (env) {
  document.querySelectorAll(".env").forEach(function (e) {
    e.classList.remove("env-sunset", "env-misty", "env-night");
    if (env) e.classList.add("env-" + env);
  });
};
function themeOwned(t) {
  if (P.themes.owned.indexOf(t.id) >= 0) return true;
  if (t.level && P.adventure.stars[t.level]) { P.themes.owned.push(t.id); TH.save(); return true; }
  return false;
}

// ---------- Daily streak and login rewards ----------
TH.completeDaily = function (key) {
  var d = P.daily;
  if (d.lastDone === key) return { streak: d.streak, coins: 0 };
  d.streak = d.lastDone && TH.dayDiff(d.lastDone, key) === 1 ? d.streak + 1 : 1;
  d.bestStreak = Math.max(d.bestStreak, d.streak);
  d.lastDone = key;
  var coins = TH.dailyReward(d.streak);
  TH.changeCoins(coins);
  TH.save();
  TH.sdk.event("daily_complete", { streak: d.streak });
  return { streak: d.streak, coins: coins };
};
var LOGIN = [50, 100, 150, 200, 250, 300, 500];
function loginState() {
  var r = P.rewards, today = TH.todayKey();
  var day = r.day % 7;
  if (r.lastClaim && TH.dayDiff(r.lastClaim, today) > 1) day = 0; // a missed day restarts the week
  return { day: day, canClaim: r.lastClaim !== today };
}
TH.refreshDots = function () {
  document.getElementById("dailyDot").classList.toggle("on", P.daily.lastDone !== TH.todayKey());
  document.getElementById("rewardDot").classList.toggle("on", loginState().canClaim);
};

// ---------- Screen switching ----------
S.show = function (name) {
  S.current = name;
  document.querySelectorAll(".screen").forEach(function (s) { s.classList.toggle("on", s.id === name); });
  if (name === "menu") { TH.setEnv(TH.currentEnv()); S.refreshMenu(); void TH.refreshWallet(); }
  if (name === "levels") S.buildLevels();
  TH.fit();
};
S.refreshMenu = function () {
  TH.setDigits(document.getElementById("menuBest"), Math.max(...RECORD_MODES.map(mode => P.best[mode] || 0)), 44, 140);
  const scores = document.getElementById("menuModeScores")!;
  scores.replaceChildren(...RECORD_MODES.map(mode => {
    const entry = document.createElement("div");
    const name = document.createElement("dt");
    const score = document.createElement("dd");
    name.textContent = TH.MODES[mode].name;
    score.textContent = TH.fmt(P.best[mode] || 0);
    entry.append(name, score);
    return entry;
  }));
  TH.refreshCoinDisplays();
  TH.refreshDots();
};

TH.refreshCoinDisplays = function () {
  const value = TH.fmt(TH.coinBalance());
  document.querySelectorAll("[data-coin-balance]").forEach(el => { el.textContent = value; });
};

function coinChip() {
  const chip = TH.el("div", "coins-chip");
  const balance = TH.el("span", "", TH.fmt(TH.coinBalance()));
  balance.dataset.coinBalance = "";
  chip.append(TH.spr("coin", { w: 44 }), balance);
  return chip;
}

S.coins = async function () {
  const popup = TH.openPopup({ frame: "pop-howto", title: "DareHop Coins", close: true, closeTop: 0.04, pad: [14, 26, 24, 26] });
  popup.inner.appendChild(coinChip());
  if (TH.sdk.adsEnabled) popup.inner.appendChild(coinAdRow(popup));
  const status = TH.el("p", "note coin-store-status", "Loading Coin packages…");
  status.setAttribute("aria-live", "polite");
  popup.inner.appendChild(status);
  const result: { packages?: CoinPackage[]; message?: string } = await TH.coinPackages();
  if (!popup.isOpen()) return;
  const packages = result.packages ?? [];
  status.textContent = result.message ?? (packages.length ? "" : "DareHop has no Coin packages for Tile Harbor yet.");
  if (TH.sdk.canLogin) popup.inner.append(...loginRow(status));
  if (!packages.length) return;
  const list = TH.el("div", "coin-store-packs") as HTMLElement;
  for (const pack of packages) {
    const button = TH.el("button", "coin-store-pack") as HTMLButtonElement;
    const title = document.createElement("strong");
    title.textContent = pack.title;
    const price = document.createElement("span");
    price.textContent = TH.fmt(pack.coins) + " Coins · " + TH.fmt(pack.credits) + " Credits";
    button.append(title, price);
    button.addEventListener("click", async () => {
      list.querySelectorAll<HTMLButtonElement>("button").forEach(item => { item.disabled = true; });
      status.textContent = "Confirm your purchase on DareHop.";
      try {
        await TH.buyCoinPackage(pack.id);
        status.textContent = "Coins added.";
      } catch (error) {
        const code = (error as { code?: string })?.code;
        status.textContent = code === "cancelled" ? "" : code === "insufficient_credits"
          ? "You need more DareHop Credits for this package." : "DareHop could not complete the purchase.";
      } finally {
        list.querySelectorAll<HTMLButtonElement>("button").forEach(item => { item.disabled = false; });
      }
    });
    list.appendChild(button);
  }
  popup.inner.appendChild(list);
};

/** Guests: the Log in button of the Coins popup and what it does. */
function loginRow(status: HTMLElement) {
  const button = TH.gb("Log in", async () => {
    if (adBusy()) return;
    button.disabled = true;
    status.textContent = "Saving your game…";
    const result: LoginResult = await TH.login();
    button.disabled = result === "done";
    status.textContent = {
      done: "Loading your account…", cancelled: "Log in to use Coins.",
      not_saved: "Your game could not be saved. Please try again.", error: "The login did not work. Please try again.",
    }[result];
    TH.sdk.event("login", { from: "coins", status: result });
  }, "blue watch");
  return [button, TH.el("p", "note login-note", "Your progress and coins go with you. If your account already has a Tile Harbor save, that one is used.")];
}

/** "Watch ad · +50 Coins" in the Coins popup: ready, counting down to the next one, or used up for today. */
function coinAdRow(popup) {
  const row = TH.el("div", "watch-row");
  const note = TH.el("span", "note");
  note.setAttribute("aria-live", "polite");
  const button = TH.gb("", async () => {
    const message = await watchForCoins();
    show();
    if (message) note.textContent = message;
  }, "gold watch");
  function show() {
    const state = coinAdNow(P.coinAd);
    button.textContent = coinAdLabel(state);
    button.disabled = !state.ready;
    button.classList.toggle("off", !state.ready);
    note.textContent = state.left ? state.left + " left today" : "No more Coin ads today";
  }
  show();
  // Only the countdown needs the timer; it ends with the popup.
  const timer = setInterval(() => {
    if (!popup.isOpen()) clearInterval(timer);
    else if (button.disabled) show();
  }, 500);
  row.append(button, note);
  return row;
}

/** Adventure, no Replaces left: one more for an ad. */
S.replaceOffer = function () {
  const run = TH.game;
  const popup = TH.openPopup({ frame: "pop-howto", title: "Replace", titleIcon: "refresh", close: true, closeTop: 0.04, pad: [40, 26, 24, 26] });
  popup.inner.appendChild(TH.el("div", "note", "No Replaces left on this level."));
  const ready = TH.icon("play") + "Watch ad · new pieces";
  const button = TH.gb(ready, async () => {
    const message = await watchForReplace(run, () => popup.close(true));
    if (message) status.textContent = message;
  }, "gold");
  button.style.margin = "34px 0 24px";
  const status = TH.el("div", "note", "Once per level try.");
  status.setAttribute("aria-live", "polite");
  popup.inner.append(button, status);
  // The wait between reward ads: greyed "Next ad in m:ss" until it is over.
  let waiting: boolean | null = null;
  function show() {
    const ms = rewardWaitMs();
    if (ms > 0) button.innerHTML = nextAdIn(ms);
    else if (waiting) button.innerHTML = ready;
    if ((ms > 0) !== waiting) { waiting = ms > 0; button.disabled = waiting; button.classList.toggle("off", waiting); }
  }
  show();
  const timer = setInterval(() => { if (!popup.isOpen()) clearInterval(timer); else show(); }, 500);
};

// ---------- Menu layout ----------
// Positions in design px for the landscape (L, 1672×941) and portrait (P, 941×1672) menus.
function sheetPos(name, ox, oy, sx0, sy0, k) { var s = SPRITES[name]; return [ox + (s[1] - sx0) * k, oy + (s[2] - sy0) * k, k]; }
S.layoutMenu = function (land) {
  var place = function (el, x, y, k) { el.style.left = x + "px"; el.style.top = y + "px"; if (k) el.querySelector(".spr").style.setProperty("--k", k); };
  var best = document.querySelector<HTMLElement>(".m-best");
  var logo = document.querySelector<HTMLElement>(".m-logo");
  var modes = document.querySelectorAll(".m-mode"), navs = document.querySelectorAll(".m-navbtn"), plank = document.querySelector<HTMLElement>(".m-plank");
  var names = ["classic", "adventure", "rush", "daily", "mini", "zen"];
  if (land) {
    best.style.left = "28px"; best.style.top = "22px";
    place(document.querySelector<HTMLElement>(".m-stats"), 1398, 18, 0.78);
    place(document.querySelector<HTMLElement>(".m-settings"), 1528, 18, 0.78);
    logo.style.left = "540px"; logo.style.top = "-4px"; logo.style.setProperty("--k", "1.96");
    modes.forEach(function (b, i) { var p = sheetPos("mode-" + names[i], 330, 322, 48, 190, 0.75); place(b, p[0], p[1], 0.75); });
    plank.style.cssText = "left:440px;top:826px;width:782px;height:100px";
    navs.forEach(function (b, i) { var nm = ["themes", "ranking", "stats", "rewards"][i]; var p = sheetPos("nav-" + nm, 457, 784, 103, 810, 0.6); place(b, p[0], p[1], 0.6); });
  } else {
    best.style.left = "24px"; best.style.top = "30px";
    place(document.querySelector<HTMLElement>(".m-stats"), 712, 28, 0.76);
    place(document.querySelector<HTMLElement>(".m-settings"), 826, 28, 0.76);
    logo.style.left = "116px"; logo.style.top = "140px"; logo.style.setProperty("--k", "2.35");
    var k = 0.95, bottoms = [880, 1170, 1460];
    modes.forEach(function (b, i) {
      var s = SPRITES["mode-" + names[i]], col = i % 2, row = Math.floor(i / 2);
      place(b, col ? 478 : 50, bottoms[row] - s[4] * k, k);
    });
    plank.style.cssText = "left:16px;top:1520px;width:909px;height:118px";
    navs.forEach(function (b, i) { place(b, 14 + i * 230, 1480, 0.74); });
  }
};

// ---------- Adventure map ----------
const MAP_WIDTH = 900;
const HARBOR_HEIGHT = 960;
const ROUTE_X = [248, 468, 667, 722, 549, 313, 174, 342, 577];

S.buildLevels = function () {
  const host = document.getElementById("lvScroll")!;
  const map = TH.el("div", "journey-map") as HTMLElement;
  const height = HARBOR_HEIGHT * TH.HARBORS.length;
  map.style.height = height + "px";
  host.replaceChildren(map);

  let total = 0, nextLevel = 1;
  for (let i = 1; i <= TH.LEVELS; i++) {
    total += P.adventure.stars[i] || 0;
    if (P.adventure.stars[i]) nextLevel = Math.min(i + 1, TH.LEVELS);
  }
  document.getElementById("lvStars")!.textContent = String(total);

  const points: { x: number; y: number }[] = [];
  const path = document.createElement("canvas");
  path.width = MAP_WIDTH;
  path.height = height;
  path.setAttribute("aria-hidden", "true");
  map.appendChild(path);
  let nextNode: HTMLElement | undefined;

  TH.HARBORS.forEach((harbor, harborIndex) => {
    const offset = harborIndex * HARBOR_HEIGHT;
    const heading = TH.el("h2", "journey-harbor", harbor.name) as HTMLElement;
    heading.style.top = offset + 42 + "px";
    map.appendChild(heading);

    ROUTE_X.forEach((x, index) => {
      const id = harbor.from + index;
      const stars = P.adventure.stars[id] || 0;
      const open = id === 1 || Boolean(stars || P.adventure.stars[id - 1]);
      const point = { x: harborIndex % 2 ? MAP_WIDTH - x : x, y: offset + 190 + index * 89 };
      points.push(point);
      const node = TH.el("button", "node" + (open ? "" : " lock") + (id === nextLevel ? " next" : "")) as HTMLButtonElement;
      node.style.left = point.x + "px";
      node.style.top = point.y + "px";
      node.setAttribute("aria-label", "Level " + id + (open ? "" : ", locked"));
      node.setAttribute("aria-disabled", String(!open));
      const disc = TH.el("div", "disc", String(id));
      node.appendChild(disc);
      if (open) {
        const rating = TH.el("div", "stars");
        for (let star = 0; star < 3; star++) rating.appendChild(TH.spr(star < stars ? "star" : "star-dark", { w: 32 }));
        node.appendChild(rating);
        node.addEventListener("click", () => { TH.sfx.click(); S.play("adventure", { level: id }); });
      } else {
        node.addEventListener("click", () => { TH.sfx.bad(); TH.toast("Clear level " + (id - 1) + " first", 1200); });
      }
      if (id === nextLevel) nextNode = node;
      map.appendChild(node);
    });
  });

  const ctx = path.getContext("2d")!;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1], point = points[i];
    const halfway = (previous.y + point.y) / 2;
    ctx.bezierCurveTo(previous.x, halfway, point.x, halfway, point.x, point.y);
  }
  ctx.lineCap = "round";
  ctx.lineWidth = 17;
  ctx.strokeStyle = "#103b567d";
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.setLineDash([11, 17]);
  ctx.strokeStyle = "#ffdf8c";
  ctx.stroke();
  host.scrollTop = nextLevel > 1 && nextNode ? Math.max(0, nextNode.offsetTop - 215) : 0;
};

// ---------- Starting / leaving runs ----------
S.play = function (mode, opts) {
  if (!P.tutorial) { S.howto(() => S.play(mode, opts)); return; }
  if (TH.game.on && !TH.game.ended) TH.endRun();
  TH.closeAllPopups();
  S.lastPlay = { mode: mode, opts: opts };
  S.show("game");
  TH.startGame(mode, opts);
  TH.fit();
};
S.restart = function () {
  if (TH.game.on && !TH.game.ended) TH.endRun();
  S.play(S.lastPlay.mode, S.lastPlay.opts);
};
S.home = function () {
  if (TH.game.on && !TH.game.ended) TH.endRun();
  TH.leaveGame();
  TH.closeAllPopups();
  S.show(TH.game.mode === "adventure" && S.current === "game" ? "levels" : "menu");
};

// ---------- Popups ----------
S.settings = function () {
  var inGame = S.current === "game";
  var p = TH.openPopup({ frame: "pop-settings", close: true, closeTop: 0.06 });
  [["music", "Music"], ["sound", "Sound"], ["vibration", "Vibration"]].forEach(function (it) {
    var row = TH.el("div", "set-row", TH.icon(it[0] === "vibration" ? "phone" : it[0]) + "<span>" + it[1] + "</span>");
    var tg = TH.el("button", "tg" + (P.settings[it[0]] ? " on" : ""));
    tg.setAttribute("aria-label", it[1]);
    tg.addEventListener("click", function () {
      P.settings[it[0]] = !P.settings[it[0]];
      tg.classList.toggle("on", P.settings[it[0]]);
      TH.save(); TH.applyAudio(); TH.sfx.click();
      if (it[0] === "vibration") TH.vibrate(30);
    });
    row.appendChild(tg);
    p.inner.appendChild(row);
  });
  var btns = TH.el("div", "row-btns");
  btns.appendChild(TH.rb("home", function () { if (inGame) S.home(); else p.close(); }, "Home"));
  btns.appendChild(TH.rb("info", function () { S.howto(); }, "How to play"));
  var rs = TH.rb("restart", function () { S.restart(); }, "Restart");
  if (!inGame) { rs.style.opacity = "0.45"; rs.style.pointerEvents = "none"; }
  btns.appendChild(rs);
  p.inner.appendChild(btns);
  return p;
};

S.pause = function () {
  if (S.current !== "game" || TH.game.over || TH.game.tutorial != null) return;
  var p = TH.openPopup({ frame: "pop-pause", close: true, closeTop: 0.06 });
  var big = TH.gb(TH.icon("play").replace("<svg", '<svg style="fill:#fffbe8"'), function () { p.close(); }, "big");
  big.style.marginTop = "34px";
  p.inner.appendChild(big);
  var btns = TH.el("div", "row-btns");
  btns.appendChild(TH.rb("home", function () { S.home(); }, "Home"));
  btns.appendChild(TH.rb("refresh", function () { S.restart(); }, "Restart"));
  btns.appendChild(TH.rb("gear", function () { S.settings(); }, "Settings"));
  p.inner.appendChild(btns);
};

function scoreBlock(p, label, value) {
  p.inner.appendChild(TH.el("div", "lbl", label));
  var sb = TH.el("div", "scorebox", TH.fmt(value));
  p.inner.appendChild(sb);
  return sb;
}

/** End of a run that can still be continued once (revive), else the final card. */
S.gameOver = function (why) {
  var G = TH.game, canRevive = !G.revived && !G.M.zen;
  if (!canRevive) return finish(function () { gameOverCard(why, false); });
  gameOverCard(why, true);
};
/** Records the run, shows New Best when earned, then calls next. */
function finish(next) {
  var res = TH.endRun();
  if (res.best) S.newBest(TH.game.score, next); else next();
}
function gameOverCard(why, canRevive) {
  var G = TH.game;
  var p = TH.openPopup({ frame: "pop-gameover", pad: [12, 24, 30, 24] });
  scoreBlock(p, "Score", G.score);
  var note = why === "Time's up!" ? "Time's up!" : "No room for your cargo.";
  if (G.mode === "daily") note = G.dailyDone ? "Captain's Challenge done ✓ · Streak <b>" + P.daily.streak + "</b>" : "Target " + TH.fmt(G.daily.target) + " — so close!";
  else if (G.level) note = "Level " + G.level.id + " not cleared";
  else if (G.mode !== "adventure") note += "<br>Best " + TH.fmt(Math.max(P.best[G.mode] || 0, G.score));
  p.inner.appendChild(TH.el("div", "note", note));
  var btns = TH.el("div", "row-btns");
  btns.appendChild(TH.rb("home", function () { finish(function () { S.home(); }); }, "Home"));
  btns.appendChild(TH.rb("refresh", function () { finish(function () { void nextRun(S.restart); }); }, "Restart"));
  if (canRevive) {
    var cont = TH.gb(TH.icon("play").replace("<svg", '<svg style="fill:#fffbe8"'), function () {
      p.close(true);
      TH.revive();
      TH.toast("Second wind!<small>Space cleared — keep going</small>", 1500);
    });
    cont.setAttribute("aria-label", "Continue");
    btns.appendChild(cont);
    p.inner.appendChild(TH.el("div", "note", "▶ Continue once: clears the middle rows"));
  } else {
    btns.appendChild(TH.gb(TH.icon("play").replace("<svg", '<svg style="fill:#fffbe8"'), function () { void nextRun(S.restart); }));
  }
  p.inner.appendChild(btns);
}

S.newBest = function (score, next) {
  var p = TH.openPopup({ frame: "pop-newbest" });
  var num = TH.el("div", "digits nb-num");
  TH.setDigits(num, score, 96);
  p.el.appendChild(num);
  TH.sfx.win();
  var done = false;
  function go() { if (done || !p.isOpen()) return; done = true; p.close(); if (next) next(); }
  p.el.addEventListener("click", go);
  p.el.style.cursor = "pointer";
  TH.later(go, 2600);
};

S.levelComplete = function () {
  var G = TH.game, def = G.level, stars = TH.starsFor(def, G.placed);
  var prev = P.adventure.stars[def.id] || 0;
  var coins = prev ? 10 : 40 + stars * 10;
  var gift = stars === 3 && prev < 3;
  P.adventure.stars[def.id] = Math.max(prev, stars);
  TH.changeCoins(coins);
  if (gift) P.adventure.bonusReplace = (P.adventure.bonusReplace || 0) + 1;
  TH.endRun();
  TH.THEMES.forEach(themeOwned);
  TH.sfx.win();
  var p = TH.openPopup({ frame: "pop-complete", pad: [10, 24, 30, 24] });
  // The frame shows three gold stars; dim the ones not earned.
  [[0.135, 0.06], [0.415, 0.0], [0.70, 0.06]].forEach(function (pos, i) {
    if (i < stars) return;
    var e = TH.spr("star-dark", { w: p.w * 0.2 });
    e.style.position = "absolute"; e.style.left = pos[0] * p.w + "px"; e.style.top = pos[1] * p.h + "px";
    p.el.appendChild(e);
  });
  scoreBlock(p, "Score", G.score);
  var line = TH.el("div", "rewards-line");
  var c1 = TH.el("span"); c1.appendChild(TH.spr("coin", { w: 62 })); c1.appendChild(document.createTextNode("+" + coins));
  line.appendChild(c1);
  if (gift) { var c2 = TH.el("span", "", '<span style="font-size:30px">Replace</span>'); c2.appendChild(document.createTextNode(" +1")); line.appendChild(c2); }
  p.inner.appendChild(line);
  var btns = TH.el("div", "row-btns");
  btns.appendChild(TH.rb("home", function () { S.home(); }, "Map"));
  btns.appendChild(TH.rb("refresh", function () { void nextRun(function () { S.play("adventure", { level: def.id }); }); }, "Retry"));
  if (def.id < TH.LEVELS) btns.appendChild(TH.gb(TH.icon("play").replace("<svg", '<svg style="fill:#fffbe8"'), function () { void nextRun(function () { S.play("adventure", { level: def.id + 1 }); }); }));
  p.inner.appendChild(btns);
  var hb = TH.harborOf(def.id + 1);
  if (def.id + 1 === hb.from && def.id < TH.LEVELS) setTimeout(function () { TH.toast("New harbor unlocked!<small>" + hb.name + " · new theme in Themes</small>", 2600); }, 600);
};

S.rewards = function () {
  var p = TH.openPopup({ frame: "pop-rewards", close: true, closeTop: 0.04, pad: [16, 26, 26, 26] });
  var st = loginState(), grid = TH.el("div", "rw-grid");
  function build() {
    grid.innerHTML = "";
    st = loginState();
    LOGIN.forEach(function (amt, i) {
      var cell = TH.el("button", "rw-cell" + (i === 6 ? " wide" : ""));
      var claimed = i < st.day, today = i === st.day && st.canClaim;
      if (claimed) cell.classList.add("claimed");
      if (today) cell.classList.add("today");
      cell.appendChild(TH.el("span", "", "Day " + (i + 1)));
      cell.appendChild(TH.spr(i === 6 ? "coins" : "coin", { w: i === 6 ? 70 : 50 }));
      cell.appendChild(TH.el("span", "", "+" + amt));
      if (claimed) { var ck = TH.spr("ico-check", { w: 36 }); ck.classList.add("chk"); ck.style.position = "absolute"; cell.appendChild(ck); }
      cell.addEventListener("click", function () {
        if (!today) { TH.sfx.bad(); TH.toast(claimed ? "Already collected" : "Come back tomorrow!", 1000); return; }
        TH.changeCoins(amt); P.rewards.day = st.day + 1; P.rewards.lastClaim = TH.todayKey(); TH.save();
        TH.sfx.coin(); TH.toast("+" + amt + " coins", 1200);
        TH.sdk.event("daily_reward", { day: i + 1 });
        build(); TH.refreshDots();
      });
      grid.appendChild(cell);
    });
  }
  var chip = coinChip();
  chip.style.marginBottom = "8px";
  p.inner.appendChild(chip);
  build();
  p.inner.appendChild(grid);
};

let closeTutorial: (() => void) | undefined;
S.howto = function (after?: () => void) {
  if (closeTutorial) return;
  const returnTo = S.current;
  TH.closeAllPopups();
  S.show("game");
  TH.startTutorial();
  closeTutorial = () => {
    TH.stopTutorial();
    P.tutorial = true;
    TH.save();
    S.show(returnTo);
    after?.();
  };
};
S.finishTutorial = function () {
  const close = closeTutorial;
  closeTutorial = undefined;
  close?.();
};

S.themes = function () {
  var p = TH.openPopup({ frame: "pop-howto", title: "Themes", titleIcon: "palette", close: true, closeTop: 0.04, pad: [14, 26, 24, 26] });
  var chip = coinChip();
  chip.style.marginBottom = "12px";
  var grid = TH.el("div", "themes");
  function build() {
    grid.innerHTML = "";
    TH.THEMES.forEach(function (t) {
      var owned = themeOwned(t), on = P.themes.current === t.id;
      var b = TH.el("button", "theme" + (on ? " on" : ""));
      var pv = TH.el("div", "pv env" + (t.env ? " env-" + t.env : ""));
      b.appendChild(pv);
      b.appendChild(TH.el("b", "", t.name));
      var small = TH.el("small");
      if (on) small.textContent = "In use";
      else if (owned) small.textContent = "Tap to use";
      else { small.appendChild(TH.spr("coin", { w: 30 })); small.appendChild(document.createTextNode(t.price + " · or Adventure lvl " + t.level)); }
      b.appendChild(small);
      b.addEventListener("click", function () {
        if (!owned) {
          if (TH.coinBalance() < t.price) { TH.sfx.bad(); TH.toast("Not enough coins<small>Clear Adventure level " + t.level + " to unlock free</small>", 1600); return; }
          TH.changeCoins(-t.price); P.themes.owned.push(t.id); TH.sfx.coin();
        }
        P.themes.current = t.id; TH.save(); TH.sfx.click();
        if (S.current === "menu") TH.setEnv(t.env);
        build();
      });
      grid.appendChild(b);
    });
  }
  p.inner.appendChild(chip);
  build();
  p.inner.appendChild(grid);
};

var MODE_ORDER = ["classic", "adventure", "rush", "daily", "mini", "zen"];
S.ranking = function () {
  var p = TH.openPopup({ frame: "pop-howto", title: "Ranking", titleIcon: "cup", close: true, closeTop: 0.04, pad: [12, 26, 24, 26] });
  var tabs = TH.el("div", "tabs"), list = TH.el("div", "list"), cur = S.lastPlay && S.lastPlay.mode !== "adventure" ? S.lastPlay.mode : "classic";
  function build() {
    tabs.innerHTML = ""; list.innerHTML = "";
    MODE_ORDER.forEach(function (m) {
      var t = TH.el("button", "tab" + (m === cur ? " on" : ""), TH.MODES[m].name);
      t.addEventListener("click", function () { cur = m; TH.sfx.click(); build(); });
      tabs.appendChild(t);
    });
    var rows = P.ranking[m2(cur)] || [];
    if (!rows.length) list.appendChild(TH.el("div", "empty-msg", "No runs yet — set sail in " + TH.MODES[cur].name + "!"));
    rows.forEach(function (r, i) {
      list.appendChild(TH.el("div", "li", '<span class="rank r' + (i + 1) + '">' + (i + 1) + '</span><span class="k">' + r.d + (r.l ? " · Lvl " + r.l : "") + '</span><span class="v">' + TH.fmt(r.s) + "</span>"));
    });
  }
  function m2(m) { return m; }
  p.inner.appendChild(tabs); p.inner.appendChild(list);
  build();
};

S.stats = function () {
  var p = TH.openPopup({ frame: "pop-howto", title: "Stats", titleIcon: "bars", close: true, closeTop: 0.04, pad: [12, 26, 24, 26] });
  var st = P.stats, stars = 0, cleared = 0;
  Object.keys(P.adventure.stars).forEach(function (k) { stars += P.adventure.stars[k]; cleared++; });
  var mins = Math.round(st.seconds / 60);
  var rows = [
    ["Games played", TH.fmt(st.games)], ["Lines cleared", TH.fmt(st.lines)], ["Crates placed", TH.fmt(st.pieces)],
    ["Best combo", "x" + st.bestCombo], ["Adventure", cleared + " / " + TH.LEVELS + " · " + stars + "★"],
    ["Daily streak", P.daily.streak + " (best " + P.daily.bestStreak + ")"], ["Coins", TH.fmt(TH.coinBalance())], ["Time at sea", mins + " min"],
  ];
  MODE_ORDER.forEach(function (m) { rows.push(["Best · " + TH.MODES[m].name, TH.fmt(P.best[m] || 0)]); });
  var list = TH.el("div", "list");
  rows.forEach(function (r) { list.appendChild(TH.el("div", "li", '<span class="k">' + r[0] + '</span><span class="v">' + r[1] + "</span>")); });
  p.inner.appendChild(list);
};
