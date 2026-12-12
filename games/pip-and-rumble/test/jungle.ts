import { jungle, initial, route, step, won } from "../src/treasure/jungle";
import assert from "node:assert/strict";
assert.equal(jungle.length, 24);
for (const [i, r] of jungle.entries()) {
  const s = initial(r);
  const best = route(r, s),
    full = route(r, s, true);
  assert(best, r.name);
  assert(full.length > best.length, r.name + " should reward a detour");
  // Each hero must own a mechanism required by a gate on the other path.
  for (const who of [0, 1]) {
    const own = r.paths[who].join("").replace(/[^a-z]/g, "");
    const other = r.paths[1 - who].join("");
    assert(
      [...own].some(
        (k) =>
          !other.includes(k) &&
          new RegExp(k.toUpperCase() + "(?!0)").test(other),
      ),
      r.name,
    );
  }
  assert.equal(route(r, s, false, [1, Infinity]), "", r.name);
  assert.equal(route(r, s, false, [Infinity, 1]), "", r.name);
  console.log(i + 1, full);
  let state = s;
  for (const m of full) {
    const j = "alefdr".indexOf(m);
    state = step(r, state, j % 2, Math.floor(j / 2) - 1)!;
  }
  assert(won(r, state) && state.loot === 7, r.name);
}
