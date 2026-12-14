// The room list, in play order. Each chapter file holds its rooms: the map (built with the Grid
// helpers in tools/kit.ts) plus a bot script that solves it.
// `pnpm levels` runs every bot, checks the result and writes src/levels/levels.json.
import { ch1 } from "./rooms/ch1";
import { ch2 } from "./rooms/ch2";
import { ch3 } from "./rooms/ch3";
import { ch4 } from "./rooms/ch4";
export type { Source } from "./kit";
export const SOURCES = [...ch1, ...ch2, ...ch3, ...ch4];
