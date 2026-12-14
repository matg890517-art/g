// The campaign: four chapters of five rooms (ZOOM-BE style: one screen per room, three gems each).
// Rooms are data (levels.json, written by tools/make-levels.ts). Chapters without rooms yet show
// as "coming next" in Level Select.
import levelsJson from "./levels.json";
import type { LevelDef } from "../sim/types";

export const levels = levelsJson as LevelDef[];

export interface Chapter { name: string; chamber: "gate" | "canopy" | "ruins" | "sanctum"; rooms: string[] }
export const ROOMS_PER_CHAPTER = 5;
export const chapters: Chapter[] = [
  { name: "Jungle Edge", chamber: "gate", rooms: ["1-1", "1-2", "1-3", "1-4", "1-5"] },
  { name: "Treetop Canopy", chamber: "canopy", rooms: [] },
  { name: "Outer Temple Ruins", chamber: "ruins", rooms: [] },
  { name: "Lost Treasure Sanctum", chamber: "sanctum", rooms: [] },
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
