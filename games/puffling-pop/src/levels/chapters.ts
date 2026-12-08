/** Chapters on the level select: 20 levels each. */
export interface Chapter {
  id: number;
  name: string;
  first: number;
  last: number;
}

export const CHAPTERS: Chapter[] = [
  { id: 1, name: "Cliffside", first: 1, last: 20 },
  { id: 2, name: "Lighthouse Bay", first: 21, last: 40 },
];

export function chapterOf(level: number): Chapter {
  return CHAPTERS.find((c) => level >= c.first && level <= c.last) ?? CHAPTERS[CHAPTERS.length - 1];
}
