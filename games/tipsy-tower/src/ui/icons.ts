/*
 * icons.ts — the line icons drawn in code as SVG (24×24 view box, 2.2 px outline, round caps),
 * cream on the teal and coral buttons of the owner's UI kit (art/58dd051e…png). The coin, star,
 * temple, square buttons and panels are sprites from the kit (src/assets/ui, see sprites.ts).
 * tools/make-art.ts exports these to art/svg/ with a manifest and a contact sheet.
 */
export const ICON_PAL = { ink: "#fbf1dc", inkLight: "#d7e6e1", coral: "#ef6a50", coralDark: "#c9472f", gold: "#f3c241", goldLight: "#ffd866", goldDark: "#b7841f", white: "#ffffff", teal: "#1f8577", grey: "#9fb8b2" };

const P = ICON_PAL;
const svg = (body: string, vb = 24) => `<svg viewBox="0 0 ${vb} ${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
/** 8 teeth, 4 points each. */
function gearPath() {
  const pts: string[] = [];
  for (let i = 0; i < 32; i++) { const a = ((i - 0.5) / 32) * Math.PI * 2, r = i % 4 < 2 ? 10 : 7.4; pts.push(`${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`); }
  return "M" + pts.join("L") + "Z";
}
const stroke = (c = P.ink, w = 2.2) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

export const ICONS: Record<string, string> = {
  pause: svg(`<rect x="6" y="5" width="4" height="14" rx="1.6" fill="${P.ink}"/><rect x="14" y="5" width="4" height="14" rx="1.6" fill="${P.ink}"/>`),
  play: svg(`<path d="M8 5.5v13l10.5-6.5z" fill="${P.white}" stroke="${P.white}" stroke-width="2" stroke-linejoin="round"/>`),
  undo: svg(`<path d="M9 7H4.5V2.5" ${stroke()}/><path d="M4.8 7.2A8 8 0 1 1 6 17.5" ${stroke()}/>`),
  restart: svg(`<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5" ${stroke()}/><path d="M19.5 3.5v4.8h-4.8" ${stroke()}/>`),
  hint: svg(`<path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z" fill="${P.goldLight}" stroke="${P.ink}" stroke-width="2" stroke-linejoin="round"/><path d="M9.8 19h4.4M10.6 21.5h2.8" ${stroke()}/>`),
  swap: svg(`<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" ${stroke()}/>`),
  skip: svg(`<path d="M5 5.5l8 6.5-8 6.5z" fill="${P.ink}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/><rect x="15.5" y="5" width="3.2" height="14" rx="1.4" fill="${P.ink}"/>`),
  soundOn: svg(`<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="${P.ink}" stroke="${P.ink}" stroke-width="1.4" stroke-linejoin="round"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" ${stroke()}/>`),
  soundOff: svg(`<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="${P.ink}" stroke="${P.ink}" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 9.5l5 5M21 9.5l-5 5" ${stroke()}/>`),
  coin: svg(`<circle cx="12" cy="12" r="9.2" fill="${P.goldLight}" stroke="${P.goldDark}" stroke-width="2.2"/><circle cx="12" cy="12" r="5.4" fill="none" stroke="${P.gold}" stroke-width="2"/><path d="M8.2 8.6a5 5 0 0 1 3-1.8" ${stroke(P.white, 1.6)}/>`),
  star: svg(`<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" fill="${P.goldLight}" stroke="${P.goldDark}" stroke-width="1.8" stroke-linejoin="round"/>`),
  starEmpty: svg(`<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" fill="${P.grey}" stroke="${P.inkLight}" stroke-width="1.8" stroke-linejoin="round" opacity="0.7"/>`),
  lock: svg(`<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="${P.inkLight}"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" ${stroke(P.inkLight, 2.4)}/>`),
  levels: svg(`<rect x="4" y="4" width="6.5" height="6.5" rx="1.8" fill="${P.ink}"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" fill="${P.ink}"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" fill="${P.ink}"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" fill="${P.ink}"/>`),
  home: svg(`<path d="M4 11.5L12 4.5l8 7M6.5 9.5V20h11V9.5" ${stroke()}/>`),
  arrow: svg(`<path d="M12 4.5l7 8h-4.2V19.5H9.2V12.5H5z" fill="${P.white}" stroke="${P.ink}" stroke-width="1.8" stroke-linejoin="round"/>`),
  close: svg(`<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" ${stroke()}/>`),
  next: svg(`<path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5" ${stroke(P.white, 2.6)}/>`),
  gear: svg(`<path d="${gearPath()}" fill="${P.ink}" stroke="${P.ink}" stroke-width="1" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.3" fill="${P.teal}"/>`),
};
