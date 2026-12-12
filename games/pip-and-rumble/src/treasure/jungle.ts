// Lowercase gear names advance a dial. Uppercase requirements are tested on
// entry only. A hero can always stand still, even when the bridge retracts.
export type Room = {
  name: string;
  hint: string;
  gears: string[][];
  paths: string[][];
  relics: string[];
  budget: number;
};
function room(
  name: string,
  hint: string,
  gears: string,
  milo: string,
  toto: string,
  relics: string,
  budget = 0,
): Room {
  return {
    name,
    hint,
    gears: gears.split("|").map((g) => g.split("/")),
    paths: [milo, toto].map((p) => [".", ...p.split(" "), "$"]),
    relics: relics.split(" "),
    budget,
  };
}
export const jungle = [
  room(
    "Temple Entrance",
    "Toto can raise the gate. Milo must leave the stone set until Toto crosses.",
    "Gate/down/up|Stone/free/set|Lift/low/high|Stairs/in/out",
    "A b a C d D",
    "a B c A0 D",
    "B0D1 A0C1 A1D1",
  ),
  room(
    "The Forgotten Gate",
    "The chute needs the plate down. Release the plate to roll the stone into place.",
    "Plate/free/down|Chute/shut/open|Stone/free/set|Latch/in/out",
    "a B A0 c D",
    "A b C d B0",
    "A1D1 A1C1 A1B0",
  ),
  room(
    "Stones of Different Sizes",
    "Use the boulder as a step before docking it. The small stone fits through the chute.",
    "Boulder/home/step/dock|Chute/shut/open|Pebble/free/set|Seal/off/on",
    "a B a C d",
    "A b A2 c D",
    "B1C1 B0C1 A2C1",
  ),
  room(
    "The Helping Hand",
    "Raise Toto, then lower the lift to clear the ladder. Return to the winch after opening the wall.",
    "Lift/low/high|Ladder/up/down|Wall/whole/open|Winch/off/on",
    "a B A0 c D",
    "A b d C A",
    "B0D1 A0C1 C1D0",
  ),
  room(
    "Three Doors, Two Friends",
    "A linked lever reverses both doors. Cross first and change the doors behind you.",
    "Arch/shut/open|Bars/down/up|Iris/shut/open|Bolt/in/out",
    "ab C b A0 d B",
    "B ac A D c C0",
    "AB A0C B0D",
  ),
  room(
    "The Seed of Life",
    "Only two vines can grow. Reclaim a seed once your partner has climbed.",
    "Fern/bare/grown|Ivy/bare/grown|Fig/bare/grown|Palm/bare/grown",
    "B a C d A0D",
    "b A c D B0C",
    "AB BC AD",
    2,
  ),
  room(
    "The Balance Chamber",
    "Match the two weights at one, then at two. Unload both to release the lock.",
    "West/0/1/2|East/0/1/2|Bolt/in/out|Seal/off/on",
    "a AB c B2 a A2B2 d a A0B0",
    "b C b A2 D b A0",
    "A2B AB2 A0B2",
  ),
  room(
    "The Hidden Passage",
    "Return to the entry wheel. Turning the pillar also shifts the tunnel.",
    "Tunnel/shut/open|Wall/whole/open|Pillar/left/right|Hatch/shut/open",
    "B ac D a A0C",
    "b A d C B0",
    "A1B1C0 A1B1D1 A1B0D0",
  ),
  room(
    "The Rising Water",
    "Float the raft at mid tide, dock it at high tide, then drain the pool.",
    "Tide/low/mid/high|Raft/free/tied|Dock/out/in|Valve/shut/open",
    "A b A2 c A0D",
    "a B a C d A0",
    "A1B0D1 A0B0C1 A2B0D1",
  ),
  room(
    "The Stone Elevator",
    "Two lifts share a cable. When west rises, east descends. Secure the brake before returning.",
    "West/base/mid/top|Load/off/on|Brake/free/set|Gate/shut/open",
    "b A2 c A d A0",
    "B a C a D A2",
    "A1B0C0 B1C0D1 A0B0D1",
  ),
  room(
    "The Sleeping Guardian",
    "Ring the bell to turn the guardian. A pillar shields the middle crossing.",
    "Gaze/west/east/north|Pillar/home/mid/far|Bell/mute/live|Lock/in/out",
    "A b A2B c b B2 D",
    "a B a C A0 d B2",
    "B0C1D0 B1C0D1 A1B2C1",
  ),
  room(
    "The Mirror Gallery",
    "Each paired mirror turns two beams. Align the first receiver before splitting the light.",
    "Sun/left/up/right|Ray/low/high|Prism/left/up/right|Lens/dim/lit|Moon/off/on",
    "ab C ac B0 d A2C2E",
    "A c B ae D C0",
    "A2C2E0 A1B1D1 A2B1D0",
  ),
  room(
    "The Twin Chambers",
    "Each side controls the opposite route. Leave the pump running until both cross.",
    "Pump/off/on|Lift/low/mid/high|Gate/shut/open|Bridge/in/out|Bolt/in/out",
    "a B2 ac D bd E",
    "b A bd C ce B0A0",
    "A0B2E1 A1B1E1 B0C0E1",
  ),
  room(
    "The Borrowed Bridge",
    "The bridge serves three banks. Pin a shortcut before calling it back.",
    "Span/west/east/south|Stone/free/set|Pin/out/in|Rope/up/down",
    "A ab A2B bc A0 D",
    "a B a C d A",
    "A0B A2D A0D",
  ),
  room(
    "The Sun and Moon",
    "Sun extends bridges and Moon reveals stairs. The central gear also reverses the latch.",
    "Sky/sun/moon|Latch/in/out|Bridge/in/out|Stairs/in/out|Seal/off/on",
    "b A c A0D ae B0",
    "a C ad B0 E A",
    "A0B0C1 A1B1C1 A0C1E0",
  ),
  room(
    "The Flooded Sanctuary",
    "Transfer water between pools. The stone can sink the loaded raft only in the east pool.",
    "Pool/west/even/east|Raft/west/mid/east|Load/off/on|Drain/shut/open",
    "A ab A2 b B2 ac A0D",
    "a B a B2C d a A",
    "A0B2C0 A2B0C1 A2B0C0",
  ),
  room(
    "The Guardian’s Secret",
    "Turn both sentries with the bell. Use the mirror to change just the eastern gaze.",
    "West/left/right/up|East/left/right/up|Screen/in/out|Mirror/dim/lit|Bolt/in/out",
    "B c A2 b D e A0B2",
    "ab C b B2 d E A",
    "A2B1E0 C0D0E1 B1C0E1",
  ),
  room(
    "The Ancient Power",
    "Recover power from old machines. The gate costs two crystals. Free all three for the vault.",
    "Lift/off/on|Pump/off/on|Span/off/on|Gate/off/on|Vault/off/on",
    "a B c c a D e E",
    "b A C b d d A0B0C0 E",
    "ABC AD BD",
    3,
  ),
  room(
    "The Puzzle of Four Stones",
    "Each rail has three stops. The inner winches pull two stones at once.",
    "Jade/0/1/2|Gold/0/1/2|Ruby/0/1/2|Opal/0/1/2",
    "a B2 ac D b A2C2 B0D2",
    "b A bd C c A2 D2",
    "A2B0 C2D0 A0D2",
  ),
  room(
    "The Temple Without Light",
    "Charge both receivers, then divert the split beam to the exit.",
    "Beam/left/up/right|Split/off/on|Lens/low/mid/high|West/off/on|East/off/on",
    "a B ac C2 bd A0E",
    "b A bc D ce A2B0",
    "B1C1E1 A0C2E0 B0C1E0",
  ),
  room(
    "The Three Faces",
    "Eclipse opens the tunnels. Anchor both spans before switching back to Sun.",
    "Sky/sun/moon/eclipse|West/in/out|East/in/out|Lift/low/high|Lock/in/out",
    "b A bc A2D ae B0C",
    "a B ad C b E A0",
    "B1C0E1 B1D0E0 A2B1E1",
  ),
  room(
    "The Lost Machinery",
    "Power only two machines at once. Unplug each lift after use and keep a return route.",
    "Lift/off/on|Pump/off/on|Span/off/on|Crane/off/on|Lock/off/on|Raft/off/on",
    "a B a c D c e F c CE",
    "b A b d C d f E f A0",
    "C1D0F1 A0E1F0 B1C0F1",
    2,
  ),
  room(
    "The Final Trial",
    "Route the cargo through both chutes. The central winches move a shutter with each load.",
    "Crate/home/mid/far|Gem/home/mid/far|Bell/west/east|Screen/in/out|Seal/off/on|Lift/low/high",
    "a B2 ac D bf E a A0B",
    "b A bd C ae F b a B0A2",
    "A1C0D1 B1C1F0 A2D0F1",
  ),
  room(
    "The Sunstone Vault",
    "Balance the pool, align the lens and set both seals. Return the sky to Sun for the vault.",
    "Pool/low/mid/high|Lens/left/up/right|Sky/sun/moon/eclipse|Water/off/on|Light/off/on|Earth/off/on",
    "a B ac B2C ad C2E bf c A0B0C0",
    "b A bc A2C2 be D a F b A0B0C0",
    "A1B0F1 C2E0F1 C1D1E1",
  ),
];
export type State = { pos: number[]; v: number[]; loot: number };
export const initial = (r: Room): State => ({
  pos: [0, 0],
  v: r.gears.map(() => 0),
  loot: 0,
});
export const index = (s: string) => s.toUpperCase().charCodeAt(0) - 65;
export const parts = (s: string) => s.match(/[A-Z]\d?/g) ?? [];
export const meets = (s: State, t: string) =>
  parts(t).every((k) => s.v[index(k)] === Number(k[1] ?? 1));
export const won = (r: Room, s: State) =>
  s.pos.every((x, i) => x === r.paths[i].length - 1);
export function cost(r: Room, v: number[]) {
  return v.reduce(
    (n, x, i) => n + x * (r.budget === 3 ? [1, 1, 1, 2, 3][i] : 1),
    0,
  );
}
export function step(
  r: Room,
  s: State,
  who: number,
  dir: number,
): State | null {
  const pos = s.pos.slice(),
    v = s.v.slice();
  const t = r.paths[who][(pos[who] += dir)];
  if (!t) return null;
  if (!dir) {
    if (!/^[a-z]+$/.test(t)) return null;
    for (const key of t) {
      const i = index(key);
      v[i] = (v[i] + 1) % (r.gears[i].length - 1);
    }
    if (r.budget && cost(r, v) > r.budget) return null;
  } else if (!meets(s, t)) return null;
  const next = { pos, v, loot: s.loot };
  r.relics.forEach((k, i) => {
    if (meets(next, k)) next.loot |= 1 << i;
  });
  return next;
}

// Find a sequential route. Ignore loot for ordinary hints to keep the search small.
export function route(
  r: Room,
  start: State,
  all = false,
  limit = [Infinity, Infinity],
) {
  const queue = [start],
    moves = [""],
    seen = new Set<string>();
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i],
      path = moves[i];
    if (won(r, s)) {
      if (!all || s.loot === 7) return path;
      continue;
    }
    for (let j = 0; j < 6; j++) {
      const who = j % 2,
        dir = Math.floor(j / 2) - 1;
      if (
        !dir &&
        limit[who] !== Infinity &&
        path.split("ef"[who]).length > limit[who]
      )
        continue;
      const n = step(r, s, who, dir);
      if (!n) continue;
      const p = path + "alefdr"[j];
      let key = n.pos.join(",") + ":" + n.v.join("");
      if (all) key += n.loot;
      if (limit[0] !== Infinity) key += p.split("e").length;
      if (limit[1] !== Infinity) key += p.split("f").length;
      if (!seen.has(key)) {
        seen.add(key);
        queue.push(n);
        moves.push(p);
      }
    }
  }
  return "";
}
