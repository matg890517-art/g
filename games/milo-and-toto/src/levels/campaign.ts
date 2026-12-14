// The campaign: four chapters of five rooms (ZOOM-BE style: one screen per room, three gems each).
// Rooms are data (levels.json, written by tools/make-levels.ts from tools/rooms/). A chapter without
// rooms would show as "coming next" in Level Select.
import levelsJson from "./levels.json";
import type { LevelDef } from "../sim/types";

export const levels = levelsJson as LevelDef[];

export interface Chapter { name: string; chamber: "gate" | "canopy" | "ruins" | "sanctum"; rooms: string[] }
export const ROOMS_PER_CHAPTER = 5;
export const chapters: Chapter[] = [
  { name: "Jungle Edge", chamber: "gate", rooms: ["1-1", "1-2", "1-3", "1-4", "1-5"] },
  { name: "Treetop Canopy", chamber: "canopy", rooms: ["2-1", "2-2", "2-3", "2-4", "2-5"] },
  { name: "Outer Temple Ruins", chamber: "ruins", rooms: ["3-1", "3-2", "3-3", "3-4", "3-5"] },
  { name: "Lost Treasure Sanctum", chamber: "sanctum", rooms: ["4-1", "4-2", "4-3", "4-4", "4-5"] },
];

/** Every playable room, in play order. */
export const order: string[] = chapters.flatMap((c) => c.rooms).filter((id) => levels.some((l) => l.id === id));
export const level = (id: string): LevelDef => {
  const lv = levels.find((l) => l.id === id);
  if (!lv) throw new Error("No room " + id);
  return lv;
};
export const chapterOf = (id: string) => Math.max(0, chapters.findIndex((c) => c.rooms.includes(id)));
export const plannedRooms = chapters.length * ROOMS_PER_CHAPTER;
