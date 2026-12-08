// Balance helper: npx tsx tools/sim.ts [god=1] [seeds=3] [tank=rookie] [revives=1] [from=1] [to=30]
import { playLevel } from "../src/core/headless";
import { LEVELS } from "../src/data/levels";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.split("=")));
const god = args.god !== "0";
const seeds = +(args.seeds ?? 3);
const tank = (args.tank ?? "rookie") as "rookie" | "bastion" | "sapper" | "skyhook";
const from = +(args.from ?? 1);
const to = +(args.to ?? LEVELS.length);
for (const L of LEVELS.filter((l) => l.n >= from && l.n <= to)) {
  const rows = [];
  for (let s = 1; s <= seeds; s++) rows.push(playLevel(L.n, { seed: s, god, tank, revives: +(args.revives ?? 1) }));
  const won = rows.filter((r) => r.won).length;
  const t = rows.map((r) => r.time).join("/");
  console.log(
    `L${L.n} won ${won}/${seeds} time ${t} kills ${rows.map((r) => r.kills + "/" + r.enemies).join(" ")} hp ${rows.map((r) => r.hpLeft).join(" ")} stars ${rows.map((r) => r.stars).join(" ")} rev ${rows.map((r) => r.revives).join(" ")} flips ${rows.map((r) => r.flips).join(" ")} shots ${rows.map((r) => r.shotsFired).join(" ")} hitsTaken ${rows.map((r) => r.hitsTaken).join(" ")}`,
  );
}
