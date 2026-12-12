import "./game.css";
import "./temple.css";
import { platform } from "../shell/platform";
import {
  jungle,
  initial,
  step,
  won,
  meets,
  index,
  parts,
  cost,
  route,
  type State,
} from "./jungle";

const el = (id: string) => document.getElementById(id)!;
const dialog = (id: string) => el(id) as HTMLDialogElement;
const map = dialog("campaign"),
  popup = dialog("popup"),
  settings = dialog("settings-dialog");
const motion = el("reduce-motion") as HTMLInputElement;
const tiles = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-room]"),
);
const number = (i: number) => String(i + 1).padStart(2, "0");
const names = ["Milo", "Toto"];
const count = (x: number) => x.toString(2).split("1").length - 1;
let id = 0,
  r = jungle[0],
  s = initial(r),
  history: State[] = [];
let playing = false,
  host = false,
  session = Promise.resolve(),
  revision = 0;
const key = "milo-toto.jungle24.v1",
  scores = jungle.map(() => -1);
function merge(data: unknown) {
  if (Array.isArray(data))
    scores.forEach((old, i) => {
      const n = data[i];
      if (Number.isInteger(n) && n >= 0 && n <= 7)
        scores[i] = Math.max(old, 0) | n;
    });
  return scores.slice();
}
function cards() {
  tiles.forEach((b, i) => {
    b.toggleAttribute("data-cleared", scores[i] >= 0);
    b.setAttribute("aria-current", i === id ? "step" : "false");
    const stars = count(Math.max(0, scores[i]));
    b.querySelector(".stars")!.textContent =
      scores[i] < 0 ? "···" : "✓ " + "★".repeat(stars) + "☆".repeat(3 - stars);
  });
  el("level-progress").textContent =
    scores.filter((n) => n >= 0).length + " of 24 rounds cleared";
  el("level-relics").textContent =
    scores.reduce((a, n) => a + count(Math.max(0, n)), 0) + " / 72";
}
const label = (t: string) =>
  parts(t)
    .map((k) => k[0] + (k[1] ?? 1))
    .join(" ");
const wheel = (t: string) => /^[a-z]/.test(t);
const icon = (name: string) => {
  if (/Stone|Boulder|Pillar|Load|Crate|Pebble|Raft/.test(name)) return "stone";
  if (/Lift|Stairs|Ladder|Bridge|Span|Dock/.test(name)) return "lift";
  if (/Gaze|Screen|Bell/.test(name)) return "guardian";
  if (/Lens|Sun|Ray|Prism|Beam|Mirror|Seal|Earth|Light|Sky/.test(name))
    return "sun";
  if (/Pool|Tide|Water|Drain|Valve|Pump/.test(name)) return "water";
  return "door";
};
const action = (t: string) => t.toUpperCase().split("").join("+");
function explain(t: string) {
  return parts(t)
    .map((k) => {
      const g = r.gears[index(k)];
      return g[0] + " " + g[Number(k[1] ?? 1) + 1];
    })
    .join(" + ");
}
const msg = (text: string) => (el("message").textContent = text);
function render() {
  el("undo").toggleAttribute("disabled", !history.length);
  el("gears").innerHTML =
    r.gears
      .map(([name, ...values], i) => {
        const k = String.fromCharCode(65 + i);
        return `<div><strong>${k}${s.v[i]}</strong><span>${name}<b>${values[s.v[i]]}</b></span><small>${values.map((_, j) => (s.v[i] === j ? "●" : "○")).join("")}</small></div>`;
      })
      .join("") + (r.budget ? `<div>◆ ${cost(r, s.v)}/${r.budget}</div>` : "");
  r.paths.forEach((path, i) => {
    const lane = el("lane" + i);
    const x = s.pos[i];
    lane.style.setProperty("--n", String(path.length));
    lane.style.setProperty("--x", String(x));
    lane.querySelectorAll("button").forEach((b, j) => {
      const t = path[j],
        open = meets(s, t);
      b.className =
        (wheel(t)
          ? "wheel"
          : t === "$"
            ? "chest"
            : t === "."
              ? "start"
              : open
                ? "open"
                : "locked") + (x === j ? " here" : "");
      b.dataset.kind = icon(r.gears[index(t)]?.[0] ?? "");
      b.dataset.code = action(t);
      b.innerHTML = wheel(t)
        ? "⚙ " + action(t)
        : t === "$"
          ? ""
          : t === "."
            ? names[i]
            : label(t);
      b.title = wheel(t)
        ? "Turn " + [...t].map((c) => r.gears[index(c)][0]).join(" + ")
        : t === "$"
          ? "Treasure"
          : explain(t);
      b.classList.toggle("near", Math.abs(j - x) === 1);
      b.setAttribute(
        "aria-label",
        names[i] + " " + (b.title || "start") + (x === j ? " here" : ""),
      );
    });
  });
  el("loot").innerHTML = r.relics
    .map(
      (t, i) =>
        `<span title="${explain(t)}" class="${s.loot & (1 << i) ? "found" : ""}">${s.loot & (1 << i) ? "★" : "☆"} ${label(t)}</span>`,
    )
    .join("");
}
function finish() {
  playing = false;
  platform.gameplayStop();
  scores[id] = Math.max(0, scores[id]) | s.loot;
  cards();
  const points = 100 + 25 * count(s.loot);
  session = session.then(async () => {
    await platform.roundEnd(points);
    const result = await platform.save(key, scores.slice(), revision, 0, merge);
    if (result) revision = result.revision;
    cards();
  });
  el("result").textContent = scores.every((n) => n >= 0)
    ? "Jungle Temple complete!"
    : "Treasure found together!";
  el("summary").textContent = r.name + " · " + count(s.loot) + " of 3 relics";
  el("play").textContent = "Play again";
  el("next").hidden = id === 23;
  popup.showModal();
}
function move(i: number, d: number) {
  if (!playing || host || document.querySelector("dialog[open]")) return;
  const t = r.paths[i][s.pos[i] + d];
  const n = step(r, s, i, d);
  if (!n) {
    msg(
      !t
        ? "Follow the path toward the chest."
        : d
          ? "Needs " + label(t) + " · " + explain(t)
          : wheel(t)
            ? "Out of power. Turn off another wheel first."
            : "Stand on a gold wheel to turn it.",
    );
    return;
  }
  history.push(s);
  const bonus = n.loot !== s.loot;
  const changes = r.gears
    .map((g, k) => (s.v[k] === n.v[k] ? "" : g[0] + " → " + g[n.v[k] + 1]))
    .filter(Boolean);
  s = n;
  render();
  msg(
    (bonus ? "★ Relic found!  " : "") +
      (!d
        ? changes.join("  ·  ")
        : wheel(t)
          ? names[i] +
            " · " +
            (i ? "↓" : "E") +
            " turns " +
            action(t) +
            " · " +
            [...t].map((c) => r.gears[index(c)].join(" → ")).join(" / ")
          : t === "$"
            ? "Waiting for your partner…"
            : r.hint),
  );
  if (won(r, s)) finish();
}
function start(i: number) {
  if (host) return;
  const restart = playing;
  popup.close();
  map.close();
  id = i;
  r = jungle[i];
  s = initial(r);
  history = [];
  playing = true;
  el("title-screen").hidden = true;
  el("game").hidden = false;
  el("round").textContent = number(i) + " · " + r.name;
  el("room-frame").dataset.art = String(i === 23 ? 4 : Math.floor(i / 6));
  el("trails").innerHTML = r.paths
    .map(
      (path, p) =>
        `<section><div class="keys">${names[p]}  ·  ${p ? "←  →   /   ↓" : "A  D   /   E"}</div><div class="lane" id="lane${p}">${path.map(() => "<button></button>").join("")}<i></i></div></section>`,
    )
    .join("");
  r.paths.forEach((_, p) =>
    el("lane" + p)
      .querySelectorAll("button")
      .forEach((b, j) => {
        b.onclick = () => {
          const delta = j - s.pos[p];
          if (Math.abs(delta) > 1)
            msg("Tap a neighboring stop, or your current wheel to turn it.");
          else move(p, delta);
        };
      }),
  );
  render();
  msg(
    i === 0
      ? "Milo needs A1. Move Toto right (→) to wheel A, then turn it (↓)."
      : r.hint,
  );
  session = session.then(async () => {
    if (restart) await platform.roundEnd(null);
    await platform.roundStart();
  });
  platform.gameplayStart();
}
function sync() {
  if (playing && !host && !document.querySelector("dialog[open]"))
    platform.gameplayStart();
  else platform.gameplayStop();
}
function pause() {
  if (!playing || popup.open) return;
  el("result").textContent = "Paused";
  el("summary").textContent = r.hint;
  el("play").textContent = "Resume";
  el("next").hidden = true;
  popup.showModal();
  sync();
}
el("play").onclick = () => {
  if (!host) {
    if (playing) popup.close();
    else start(id);
  }
};
el("next").onclick = () => start(id + 1);
el("return-title").onclick = () => {
  if (playing)
    session = session.then(async () => {
      await platform.roundEnd(null);
    });
  playing = false;
  popup.close();
  el("game").hidden = true;
  el("title-screen").hidden = false;
  el("title-note").textContent = "Selected · " + number(id) + " " + r.name;
};
el("pause").onclick = pause;
el("reset").onclick = () => start(id);
el("undo").onclick = () => {
  if (history.length && !host) {
    s = history.pop()!;
    render();
    msg("Last step undone.");
  }
};
el("hint").onclick = () => {
  const path = route(r, s);
  if (!path) {
    msg("This route is blocked. Undo a few moves or restart.");
    return;
  }
  const j = "alefdr".indexOf(path[0]),
    i = j % 2;
  msg(
    names[i] +
      (j < 2
        ? " · move left"
        : j > 3
          ? " · move right"
          : " · turn " + action(r.paths[i][s.pos[i]])),
  );
};
tiles.forEach((b, i) => (b.onclick = () => start(i)));
el("title-levels").onclick = el("game-levels").onclick = () => {
  cards();
  map.showModal();
  sync();
};
el("help").onclick =
  el("title-settings").onclick =
  el("pause-settings").onclick =
    () => {
      settings.showModal();
      sync();
    };
for (const d of [settings, popup, map]) d.onclose = sync;
popup.oncancel = (e) => {
  if (host || !playing) e.preventDefault();
};
const keys: Record<string, [number, number]> = {
  KeyA: [0, -1],
  KeyD: [0, 1],
  KeyE: [0, 0],
  ArrowLeft: [1, -1],
  ArrowRight: [1, 1],
  ArrowDown: [1, 0],
};
window.addEventListener("keydown", (e) => {
  if (
    !playing ||
    host ||
    document.querySelector("dialog[open]") ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.repeat
  )
    return;
  if (e.code === "Escape") {
    e.preventDefault();
    pause();
  } else if (e.code === "KeyZ") el("undo").click();
  else if (keys[e.code]) {
    e.preventDefault();
    move(...keys[e.code]);
  }
});
motion.checked = matchMedia("(prefers-reduced-motion: reduce)").matches;
try {
  motion.checked ||=
    localStorage.getItem("pip-and-rumble:reduce-motion") === "true";
} catch {}
function reduce() {
  document.body.classList.toggle("still", motion.checked);
}
motion.onchange = () => {
  reduce();
  try {
    localStorage.setItem(
      "pip-and-rumble:reduce-motion",
      String(motion.checked),
    );
  } catch {}
};
reduce();
async function boot() {
  await platform.init();
  platform.onPause(() => {
    host = true;
    pause();
  });
  platform.onResume(() => {
    host = false;
    sync();
  });
  session = platform
    .load(key)
    .then((data) => {
      revision = data.revision;
      merge(data.value);
      cards();
    })
    .catch(() => {});
  el("title-play").onclick = () => start(id);
  for (const k of ["title-play", "title-levels"])
    el(k).removeAttribute("disabled");
  el("title-note").textContent = "24 rounds · Shared keyboard or tap";
  platform.loading(1);
}
void boot();
