/*
 * File: games/tile-harbor/src/ui.ts (DareHop first-party game "Tile Harbor").
 *
 * UI building blocks: sprites drawn from their sheets (CSS and canvas), sprite-digit numbers,
 * line icons, the popup system, toasts and floating texts.
 */
import { TH } from "./state";
import { SHEETS, SPRITES } from "./atlas";

const assets = import.meta.glob<string>("./assets/sheet-*.webp", {
  eager: true, query: "?url", import: "default",
});
export const sheetUrls: Record<string, string> = Object.fromEntries([
  ...Object.entries(SHEETS).map(([key, sheet]) => [key, assets["./" + sheet.src]]),
]);

// ---------- Sprites ----------
/** Sets an element up to show a sprite. opts.w (display width) or opts.k (scale); otherwise CSS --k. */
function applySprite(el, name, opts) {
  var s = SPRITES[name];
  if (!s) { console.warn("missing sprite", name); return el; }
  var sh = SHEETS[s[0]], st = el.style;
  el.classList.add("spr");
  st.setProperty("--img", 'url("' + sheetUrls[s[0]] + '")');
  st.setProperty("--sw", sh.w); st.setProperty("--sh", sh.h);
  st.setProperty("--x", s[1]); st.setProperty("--y", s[2]);
  st.setProperty("--w", s[3]); st.setProperty("--h", s[4]);
  opts = opts || {};
  if (opts.w) st.setProperty("--k", opts.w / s[3]);
  else if (opts.h) st.setProperty("--k", opts.h / s[4]);
  else if (opts.k) st.setProperty("--k", opts.k);
  return el;
}
TH.spr = function (name, opts) { return applySprite(document.createElement("i"), name, opts); };
TH.sprSize = function (name) { var s = SPRITES[name]; return { w: s[3], h: s[4] }; };
/** Fills every [data-s] element under root. data-w / data-h / data-k set the size. */
TH.hydrate = function (root) {
  (root || document).querySelectorAll("[data-s]").forEach(function (el) {
    applySprite(el, el.getAttribute("data-s"), {
      w: +el.getAttribute("data-w") || 0, h: +el.getAttribute("data-h") || 0, k: +el.getAttribute("data-k") || 0,
    });
  });
};

// Phaser supplies the decoded textures used by the Canvas renderer.
const images: Record<string, CanvasImageSource> = {};
export function setSheetImage(key: string, image: CanvasImageSource) {
  images[key] = image;
}
TH.drawSprite = function (ctx: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, h: number) {
  const [sheet, sx, sy, sw, sh] = SPRITES[name];
  ctx.drawImage(images[sheet], sx, sy, sw, sh, x, y, w, h);
};

// ---------- Numbers from the digit sprites ----------
var DIGIT_H = 275;
TH.setDigits = function (el, value: number, height: number, maxWidth = Infinity) {
  var str: string = TH.fmt(value);
  if (Number.isFinite(maxWidth)) {
    const widthPerPixel = Array.from(str).reduce((width, digit) => {
      return width + (digit === "," ? 0.11 : SPRITES["d" + digit][3] / DIGIT_H - 0.035);
    }, 0);
    height = Math.min(height, maxWidth / widthPerPixel);
  }
  if (el._val === str && el._h === height) return;
  el._val = str; el._h = height;
  el.innerHTML = "";
  var k = height / DIGIT_H;
  for (var i = 0; i < str.length; i++) {
    var ch = str[i];
    if (ch === ",") {
      var cm = document.createElement("i");
      cm.className = "comma";
      cm.style.width = height * 0.13 + "px"; cm.style.height = height * 0.26 + "px";
      cm.style.margin = "0 " + height * 0.03 + "px " + -height * 0.08 + "px";
      el.appendChild(cm);
    } else {
      var d = TH.spr("d" + ch, { k: k });
      d.style.marginLeft = -height * 0.035 + "px";
      el.appendChild(d);
    }
  }
};

// ---------- Icons (simple line art, white on the blue buttons) ----------
var ICONS = {
  home: '<path class="f" d="M12 3 2.5 11.2h2.8V21h5v-6h3.4v6h5v-9.8h2.8z"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4"/><path class="f" d="M3 3.5v6h6z"/>',
  refresh: '<path d="M19.5 9A8 8 0 0 0 5.2 7.6"/><path d="M4.5 15a8 8 0 0 0 14.3 1.4"/><path class="f" d="M20.8 3.5v6.3h-6.3z"/><path class="f" d="M3.2 20.5v-6.3h6.3z"/>',
  info: '<path class="f" d="M12 2.6a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zM9 9.5h4.8v9H16V21H8.5v-2.5h2.2v-6.5H9z"/>',
  gear: '<path class="f" d="M10.3 1.8h3.4l.5 2.8 1.8.8 2.4-1.6 2.4 2.4-1.6 2.4.8 1.8 2.8.5v3.4l-2.8.5-.8 1.8 1.6 2.4-2.4 2.4-2.4-1.6-1.8.8-.5 2.8h-3.4l-.5-2.8-1.8-.8-2.4 1.6-2.4-2.4 1.6-2.4-.8-1.8-2.8-.5v-3.4l2.8-.5.8-1.8L3.3 6.6l2.4-2.4 2.4 1.6 1.8-.8zM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"/>',
  play: '<path class="f" d="M7 3.8v16.4c0 .9 1 1.4 1.7.9l12.2-8.2c.6-.4.6-1.3 0-1.7L8.7 2.9C8 2.4 7 2.9 7 3.8z"/>',
  next: '<path d="M9 4l8 8-8 8"/>',
  prev: '<path d="M15 4l-8 8 8 8"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  music: '<path class="f" d="M9 3.5 20 1.5v14.2a3.3 3.3 0 1 1-2.2-3.1V6.2l-6.6 1.3v10.2a3.3 3.3 0 1 1-2.2-3.1z"/>',
  sound: '<path class="f" d="M3 9h4l5.5-4.6v15.2L7 15H3z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.8 5.8a9 9 0 0 1 0 12.4" stroke="#5b3a1c" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  phone: '<path class="f" d="M7.5 1.5h9A2.5 2.5 0 0 1 19 4v16a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 20V4a2.5 2.5 0 0 1 2.5-2.5zM7.3 4.2v13.6h9.4V4.2zM12 18.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z"/>',
  lock: '<path d="M7 10V7a5 5 0 0 1 10 0v3" stroke="#fff" stroke-width="2.6" fill="none"/><rect x="4.5" y="10" width="15" height="11.5" rx="2.5"/>',
  palette: '<path d="M12 2.5a9.5 9.5 0 0 0 0 19c1.3 0 1.9-.9 1.9-1.8 0-1.2-1-1.6-1-2.6 0-1 .8-1.7 1.8-1.7h2.2a4.6 4.6 0 0 0 4.6-4.6c0-4.7-4.2-8.3-9.5-8.3zM6.7 12.6a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm2.6-4a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm5.4 0a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm2.7 4a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z"/>',
  cup: '<path d="M6 3h12v3h3v2.5A4.5 4.5 0 0 1 16.7 13 5.5 5.5 0 0 1 13.2 15.6V18H17v3H7v-3h3.8v-2.4A5.5 5.5 0 0 1 7.3 13 4.5 4.5 0 0 1 3 8.5V6h3zm12 5v3a2.4 2.4 0 0 0 1-2V8zM6 8H5v1a2.4 2.4 0 0 0 1 2z"/>',
  bars: '<path d="M4 13h4v8H4zM10 4h4v17h-4zM16 9h4v12h-4z"/>',
};
TH.icon = function (name) { return '<svg viewBox="0 0 24 24">' + (ICONS[name] || "") + "</svg>"; };
TH.ICONS = ICONS;

// ---------- DOM helper ----------
TH.el = function (tag, cls, html) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
/** A round blue button with an icon. */
TH.rb = function (icon, onClick, label) {
  var b = TH.el("button", "rb", TH.icon(icon));
  b.setAttribute("aria-label", label || icon);
  b.addEventListener("click", function (e) { e.stopPropagation(); TH.sfx.click(); onClick(e); });
  return b;
};
/** A pill button (green by default). */
TH.gb = function (html, onClick, cls) {
  var b = TH.el("button", "gb " + (cls || ""), html);
  b.addEventListener("click", function (e) { e.stopPropagation(); TH.sfx.click(); onClick(e); });
  return b;
};

// ---------- Popups ----------
// Display width of each frame (design px) and its paper area as fractions of the frame.
var FRAMES = {
  "pop-settings": { w: 650, inner: [18, 96, 357, 376] },
  "pop-pause": { w: 600, inner: [17, 96, 321, 375] },
  "pop-complete": { w: 660, inner: [28, 131, 366, 437] },
  "pop-gameover": { w: 640, inner: [19, 167, 352, 434] },
  "pop-newbest": { w: 640, inner: [20, 300, 380, 440] },
  "pop-rewards": { w: 820, inner: [21, 80, 527, 442] },
  "pop-howto": { w: 820, inner: [20, 75, 492, 435] },
};
interface Popup {
  el: HTMLElement;
  inner: HTMLElement;
  k: number;
  w: number;
  h: number;
  opts: { close?: boolean; onClose?: () => void };
  isOpen(): boolean;
  close(silent?: boolean): void;
}

let layer: HTMLElement | null = null;
const stack: Popup[] = [];
TH.popupOpen = function () { return stack.length > 0; };
TH.topPopup = function () { return stack[stack.length - 1]; };

/**
 * Opens a popup on a frame sprite. opts: { frame, title (covers the frame's own title), close (fn or true),
 * pad: [top, right, bottom, left] extra padding in design px, dim: false to not dim, onClose }.
 * Returns { el, inner, close() }.
 */
TH.openPopup = function (opts) {
  layer = layer || document.getElementById("popups");
  var f = FRAMES[opts.frame], s = SPRITES[opts.frame];
  var scale = TH.stageW() > TH.stageH() ? Math.min(1, 840 / (f.w * s[4] / s[3])) : 1;
  var w = f.w * scale, k = w / s[3], h = s[4] * k;
  var dim = TH.el("div", "pop-dim"), pop = TH.el("div", "pop");
  pop.style.width = w + "px"; pop.style.height = h + "px";
  pop.appendChild(TH.spr(opts.frame, { k: k })).classList.add("frame");
  var pad = opts.pad || [18, 24, 28, 24];
  var inner = TH.el("div", "inner");
  inner.style.left = f.inner[0] * k + pad[3] + "px";
  inner.style.top = f.inner[1] * k + pad[0] + "px";
  inner.style.width = (f.inner[2] - f.inner[0]) * k - pad[1] - pad[3] + "px";
  inner.style.height = (f.inner[3] - f.inner[1]) * k - pad[0] - pad[2] + "px";
  pop.appendChild(inner);
  if (opts.title) {
    // Covers the frame's own title pill (pop-howto) with a pill carrying this popup's title.
    var tc = TH.el("div", "title-cover", (opts.titleIcon ? TH.icon(opts.titleIcon) : "") + opts.title);
    tc.style.left = 0.195 * w + "px"; tc.style.width = 0.63 * w + "px";
    tc.style.top = 0.012 * h + "px"; tc.style.height = 0.17 * h + "px";
    pop.appendChild(tc);
  }
  const api: Popup = { el: pop, inner, k, w, h, opts, isOpen, close };
  if (opts.close) {
    var x = TH.el("button", "close", TH.icon("close"));
    x.setAttribute("aria-label", "Close");
    x.style.right = -24 * scale + "px"; x.style.top = (opts.closeTop != null ? opts.closeTop : 0.02) * h + "px";
    x.addEventListener("click", function (e) { e.stopPropagation(); TH.sfx.click(); api.close(); });
    pop.appendChild(x);
  }
  function isOpen() { return stack.includes(api); }
  function close(silent = false) {
    var i = stack.indexOf(api);
    if (i < 0) return;
    stack.splice(i, 1);
    pop.classList.add("closing");
    dim.style.transition = "opacity .16s"; dim.style.opacity = "0";
    setTimeout(function () { dim.remove(); pop.remove(); }, 170);
    if (!silent && opts.onClose) opts.onClose();
    if (TH.onPopupsChanged) TH.onPopupsChanged();
  };
  if (opts.dismiss !== false && opts.close) dim.addEventListener("click", function () { api.close(); });
  document.getElementById("toast").classList.remove("on");
  layer.appendChild(dim); layer.appendChild(pop);
  stack.push(api);
  if (TH.onPopupsChanged) TH.onPopupsChanged();
  return api;
};
TH.closeAllPopups = function () { stack.slice().forEach(function (p) { p.close(true); }); };

// ---------- Toast ----------
var toastTimer = null;
TH.toast = function (html, ms) {
  var t = document.getElementById("toast");
  t.innerHTML = html; t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove("on"); }, ms || 1800);
};

// ---------- Floating texts over the game ----------
TH.float = function (text, x, y, cls) {
  var host = document.getElementById("gFloat"), e = TH.el("div", "float-txt " + (cls || ""));
  e.textContent = text; e.style.left = x + "px"; e.style.top = y + "px";
  host.appendChild(e);
  setTimeout(function () { e.remove(); }, cls && cls.indexOf("big") >= 0 ? 1550 : 1150);
};

// ---------- Stage size (set by main.ts) ----------
TH.stage = { w: 941, h: 1672, scale: 1 };
TH.stageW = function () { return TH.stage.w; };
TH.stageH = function () { return TH.stage.h; };
