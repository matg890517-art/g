/*
 * File: games/tile-harbor/src/screens.ts (DareHop first-party game "Tile Harbor").
 *
 * Screens and popups: the menu layout (landscape and portrait), the Adventure map, and the
 * Settings, Pause, Game Over, New Best, Level Complete, Rewards, How to Play, Themes, Ranking
 * and Stats popups. Also harbor environments (Themes), the daily streak and daily login rewards.
 */
import { TH } from "./state";
import { SPRITES } from "./atlas";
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
  P.coins += coins;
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
  if (name === "menu") { TH.setEnv(TH.currentEnv()); S.refreshMenu(); }
  if (name === "levels") S.buildLevels();
  TH.fit();
};
S.refreshMenu = function () {
  var best = 0;
  Object.keys(P.best).forEach(function (k) { if (k !== "adventure") best = Math.max(best, P.best[k] || 0); });
  TH.setDigits(document.getElementById("menuBest"), best, 44);
  TH.refreshDots();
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
var NODE_POS = [[160, 90], [410, 90], [660, 90], [660, 280], [410, 280], [160, 280], [160, 470], [410, 470], [660, 470]];
var DECO = [["deco-lighthouse", 720, -40, 1.2], ["deco-palm", 20, 330, 1.2], ["deco-gull", 260, 180, 0.9], ["deco-barrel", 740, 360, 1], ["deco-house", 520, 370, 1.1], ["deco-island", 30, 140, 1.2], ["deco-lifebuoy", 300, 380, 0.9], ["deco-anchor", 770, 180, 1]];
S.buildLevels = function () {
  var host = document.getElementById("lvScroll"), total = 0, nextLevel = 1;
  host.innerHTML = "";
  for (var i = 1; i <= TH.LEVELS; i++) { total += P.adventure.stars[i] || 0; if (P.adventure.stars[i]) nextLevel = i + 1; }
  document.getElementById("lvStars").textContent = String(total);
  TH.HARBORS.forEach(function (hb, hi) {
    var card = TH.el("div", "harbor"), first = hb.from, unlocked = first === 1 || !!P.adventure.stars[first - 1];
    if (!unlocked) card.classList.add("locked");
    card.innerHTML = "<h2>" + hb.name + "</h2><div class='h-sub'>Levels " + first + "–" + (first + 8) + (unlocked ? "" : " · clear level " + (first - 1) + " to unlock") + "</div>";
    var path = TH.el("div", "h-path");
    var pts = NODE_POS.map(function (p) { return p.join(","); }).join(" ");
    path.innerHTML = '<svg viewBox="0 0 820 560" preserveAspectRatio="none"><polyline points="' + pts + '" fill="none" stroke="#7a5230" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/><polyline points="' + pts + '" fill="none" stroke="#c99a5c" stroke-width="10" stroke-dasharray="16 10" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    [DECO[hi * 2], DECO[hi * 2 + 1]].forEach(function (dc) {
      var e = TH.spr(dc[0], { k: dc[3] }); e.classList.add("h-deco"); e.style.position = "absolute"; e.style.left = dc[1] + "px"; e.style.top = dc[2] + "px";
      path.appendChild(e);
    });
    NODE_POS.forEach(function (p, j) {
      var lv = first + j, stars = P.adventure.stars[lv] || 0, open = lv === 1 || !!P.adventure.stars[lv - 1];
      var node = TH.el("button", "node" + (open ? "" : " lock") + (lv === nextLevel && open ? " next" : ""));
      node.style.left = p[0] + "px"; node.style.top = p[1] + "px";
      node.innerHTML = '<div class="disc">' + (open ? lv : '<svg viewBox="0 0 24 24">' + TH.ICONS.lock + "</svg>") + "</div>";
      if (open) {
        var st = TH.el("div", "stars");
        for (var s = 0; s < 3; s++) st.appendChild(TH.spr(s < stars ? "star" : "star-dark", { w: 36 }));
        node.appendChild(st);
        node.addEventListener("click", function () { TH.sfx.click(); S.play("adventure", { level: lv }); });
      } else {
        node.addEventListener("click", function () { TH.sfx.bad(); TH.toast("Clear level " + (lv - 1) + " first", 1200); });
      }
      path.appendChild(node);
    });
    card.appendChild(path);
    host.appendChild(card);
  });
  // Scroll to the harbor holding the next level.
  var idx = Math.min(TH.HARBORS.length - 1, Math.floor((Math.min(nextLevel, TH.LEVELS) - 1) / 9));
  setTimeout(function () { var c = host.children[idx] as HTMLElement | undefined; if (c) host.scrollTop = c.offsetTop - 20; }, 30);
};

// ---------- Starting / leaving runs ----------
S.play = function (mode, opts) {
  if (TH.game.on && !TH.game.ended) TH.endRun();
  TH.closeAllPopups();
  S.lastPlay = { mode: mode, opts: opts };
  S.show("game");
  TH.startGame(mode, opts);
  TH.fit();
  if (!P.tutorial) { P.tutorial = true; TH.save(); setTimeout(function () { S.howto(); }, 400); }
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
  if (S.current !== "game" || TH.game.over) return;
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
  btns.appendChild(TH.rb("refresh", function () { finish(function () { S.restart(); }); }, "Restart"));
  if (canRevive) {
    var cont = TH.gb(TH.icon("play").replace("<svg", '<svg style="fill:#fffbe8"'), function () {
      cont.classList.add("off");
      TH.sdk.rewarded().then(function (ok) {
        if (!ok) { cont.classList.remove("off"); TH.toast("Ad not available", 1200); return; }
        p.close(true); TH.revive(); TH.toast("Second wind!<small>Space cleared — keep going</small>", 1500);
      });
    });
    cont.setAttribute("aria-label", "Continue");
    btns.appendChild(cont);
    p.inner.appendChild(TH.el("div", "note", "▶ Continue once: clears the middle rows"));
  } else {
    btns.appendChild(TH.gb(TH.icon("play").replace("<svg", '<svg style="fill:#fffbe8"'), function () { S.restart(); }));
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
  setTimeout(go, 2600);
};

S.levelComplete = function () {
  var G = TH.game, def = G.level, stars = TH.starsFor(def, G.placed);
  var prev = P.adventure.stars[def.id] || 0;
  var coins = prev ? 10 : 40 + stars * 10;
  var gift = stars === 3 && prev < 3;
  P.adventure.stars[def.id] = Math.max(prev, stars);
  P.coins += coins;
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
  btns.appendChild(TH.rb("refresh", function () { S.play("adventure", { level: def.id }); }, "Retry"));
  if (def.id < TH.LEVELS) btns.appendChild(TH.gb(TH.icon("play").replace("<svg", '<svg style="fill:#fffbe8"'), function () { S.play("adventure", { level: def.id + 1 }); }));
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
        P.coins += amt; P.rewards.day = st.day + 1; P.rewards.lastClaim = TH.todayKey(); TH.save();
        TH.sfx.coin(); TH.toast("+" + amt + " coins", 1200);
        TH.sdk.event("daily_reward", { day: i + 1 });
        build(); chip.lastChild.textContent = TH.fmt(P.coins); TH.refreshDots();
      });
      grid.appendChild(cell);
    });
  }
  var chip = TH.el("div", "coins-chip"); chip.appendChild(TH.spr("coin", { w: 44 })); chip.appendChild(document.createTextNode(TH.fmt(P.coins)));
  chip.style.marginBottom = "8px";
  p.inner.appendChild(chip);
  build();
  p.inner.appendChild(grid);
};

S.howto = function () {
  var p = TH.openPopup({ frame: "pop-howto", close: true, closeTop: 0.04, pad: [10, 26, 24, 26] });
  var page = 0, art = TH.el("div", "howto-art"), txt = TH.el("div", "note"), dots = TH.el("div", "dots", "<i></i><i></i><i></i>");
  txt.style.fontSize = "34px"; txt.style.minHeight = "90px"; txt.style.color = "#5a3410";
  function grid(cells, cols, color) {
    var g = TH.el("div", "mini-grid"); g.style.gridTemplateColumns = "repeat(" + cols + ", 62px)";
    cells.forEach(function (v) { g.appendChild(v === 1 ? TH.spr("crate-" + color, { w: 62 }) : v === 2 ? TH.spr("crate-3", { w: 62 }) : v === 0 ? TH.el("i") : TH.el("i", "", "")); if (v === -1) g.lastChild.style.visibility = "hidden"; });
    return g;
  }
  var arrow = '<svg class="howto-arrow" viewBox="0 0 70 50"><path d="M0 18h40V4l30 21-30 21V32H0z"/></svg>';
  var PAGES = [
    function () { art.innerHTML = ""; art.appendChild(grid([-1, 1, 1, 1], 2, 0)); art.insertAdjacentHTML("beforeend", arrow); art.appendChild(grid([0, 0, 0, 0, 1, 0, 1, 1, 1], 3, 0)); txt.innerHTML = "Drag crates from the tray onto the dock."; },
    function () { art.innerHTML = ""; art.appendChild(grid([2, 2, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0], 4, 0)); art.insertAdjacentHTML("beforeend", arrow); art.appendChild(grid([1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0], 4, 6)); txt.innerHTML = "Fill a whole row or column to clear it.<br>Clear again soon after for a <b>combo</b>!"; },
    function () { art.innerHTML = ""; var a = TH.el("div", "", ""); a.style.cssText = "display:flex;gap:30px;align-items:center"; a.appendChild(TH.spr("pill-replace", { w: 300 })); a.appendChild(TH.spr("stash-bag", { w: 150 })); art.appendChild(a); txt.innerHTML = "<b>Replace</b> swaps your pieces. <b>Stash</b> keeps one for later.<br>No room for any piece? The game ends."; },
  ];
  function show() { PAGES[page](); dots.querySelectorAll("i").forEach(function (d, i) { d.classList.toggle("on", i === page); }); }
  var nav = TH.el("div", "row-btns");
  nav.style.gap = "120px";
  nav.appendChild(TH.rb("prev", function () { page = (page + 2) % 3; show(); }, "Previous"));
  nav.appendChild(dots);
  nav.appendChild(TH.rb("next", function () { page = (page + 1) % 3; show(); }, "Next"));
  p.inner.appendChild(art); p.inner.appendChild(txt); p.inner.appendChild(nav);
  show();
};

S.themes = function () {
  var p = TH.openPopup({ frame: "pop-howto", title: "Themes", titleIcon: "palette", close: true, closeTop: 0.04, pad: [14, 26, 24, 26] });
  var chip = TH.el("div", "coins-chip"); chip.appendChild(TH.spr("coin", { w: 44 })); chip.appendChild(document.createTextNode(TH.fmt(P.coins)));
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
          if (P.coins < t.price) { TH.sfx.bad(); TH.toast("Not enough coins<small>Clear Adventure level " + t.level + " to unlock free</small>", 1600); return; }
          P.coins -= t.price; P.themes.owned.push(t.id); TH.sfx.coin();
        }
        P.themes.current = t.id; TH.save(); TH.sfx.click();
        if (S.current === "menu") TH.setEnv(t.env);
        chip.lastChild.textContent = TH.fmt(P.coins);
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
    ["Daily streak", P.daily.streak + " (best " + P.daily.bestStreak + ")"], ["Coins", TH.fmt(P.coins)], ["Time at sea", mins + " min"],
  ];
  MODE_ORDER.forEach(function (m) { if (m !== "adventure") rows.push(["Best · " + TH.MODES[m].name, TH.fmt(P.best[m] || 0)]); });
  var list = TH.el("div", "list");
  rows.forEach(function (r) { list.appendChild(TH.el("div", "li", '<span class="k">' + r[0] + '</span><span class="v">' + r[1] + "</span>")); });
  p.inner.appendChild(list);
};
