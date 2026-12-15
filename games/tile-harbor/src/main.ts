/*
 * File: games/tile-harbor/src/main.ts (DareHop first-party game "Tile Harbor").
 *
 * Boot: fills the sprites, loads the sheets for the canvas, connects to DareHop, scales the
 * stage to the frame, and wires every button (data-act / data-mode) and the portal's
 * pause / resume / mute events.
 */
import "./core";
import "./engine";
import "./game";
import "./screens";
import { TH } from "./state";
import { adBusy } from "./offers";
const S = TH.screens;
const stage = document.getElementById("stage")!;

// ---------- Fit the stage to the frame ----------
TH.fit = function () {
  var vw = window.innerWidth, vh = window.innerHeight;
  var land = vw > vh * 1.05 && S.current !== "game";
  var W = land ? 1672 : 941, H = land ? 941 : 1672;
  var s = Math.min(vw / W, vh / H);
  TH.stage.w = W; TH.stage.h = H; TH.stage.scale = s;
  stage.style.width = W + "px"; stage.style.height = H + "px";
  stage.style.transform = "translate(" + (-W * s) / 2 + "px," + (-H * s) / 2 + "px) scale(" + s + ")";
  stage.classList.toggle("L", land); stage.classList.toggle("P", !land);
  if (TH._land !== land) { TH._land = land; S.layoutMenu(land); }
  TH.gameResize(s);
};

// ---------- Buttons ----------
var ACTIONS = {
  settings: function () { S.settings(); },
  stats: function () { S.stats(); },
  themes: function () { S.themes(); },
  ranking: function () { S.ranking(); },
  rewards: function () { S.rewards(); },
  coins: function () { void S.coins(); },
  pause: function () { S.pause(); },
  replace: function () { TH.replacePieces(); },
  home: function () { S.home(); },
  finishTutorial: function () { S.finishTutorial(); },
};
document.addEventListener("click", function (e) {
  TH.audioUnlock();
  var b = (e.target as Element).closest("[data-act],[data-mode]");
  if (!b) return;
  var mode = b.getAttribute("data-mode"), act = b.getAttribute("data-act");
  if (act !== "replace") TH.sfx.click();
  if (mode) {
    if (mode === "adventure") S.show("levels");
    else S.play(mode);
  } else if (ACTIONS[act]) ACTIONS[act]();
});
document.addEventListener("pointerdown", function () { TH.audioUnlock(); }, { once: true });
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && !adBusy()) {
    var top = TH.topPopup();
    if (top && top.opts.close) top.close();
    else if (TH.game.tutorial != null) S.finishTutorial();
    else if (S.current === "game" && !TH.popupOpen()) S.pause();
  }
});

// ---------- Pausing ----------
TH.paused = false;
function setPaused(on) {
  TH.paused = on;
  document.getElementById("veil").classList.toggle("on", on);
  TH.suspendAudio(on);
}
TH.sdk.on("player", TH.onPlayerChange);
TH.sdk.on("pause", function () { setPaused(true); });
TH.sdk.on("resume", function () { setPaused(false); void TH.refreshWallet(); });
TH.sdk.on("settings", (settings: { muted: boolean }) => { TH.setPortalMute(settings.muted); });
document.addEventListener("visibilitychange", function () {
  if (document.hidden) {
    TH.suspendAudio(true);
    if (S.current === "game" && TH.game.on && !TH.game.over && !TH.popupOpen()) S.pause();
  } else if (!TH.paused) { TH.suspendAudio(false); void TH.refreshWallet(); }
});

// ---------- Boot ----------
TH.hydrate(document);
stage.inert = true;
TH.gameInit()
  .then(() => TH.sdk.init())
  .then(() => TH.syncProfile())
  .then(() => {
    S.show("menu");
    window.addEventListener("resize", TH.fit);
    stage.inert = false;
  });
