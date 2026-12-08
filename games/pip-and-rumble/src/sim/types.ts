// Level data and simulation state. Everything here is plain JSON so a world can be cloned,
// saved by the editor and replayed in Node by `npm test`.

export const TILE = 32;
export const FPS = 60;
export const DT = 1 / FPS;

export type Who = 0 | 1; // 0 = Pip (small), 1 = Rumble (big)
export type Key = "L" | "R" | "J" | "K"; // left, right, jump, action (kick; Rumble only)

/** One recorded input change: on `frame`, character `who` pressed (1) or released (0) `key`. */
export type SolveEvent = [frame: number, who: Who, key: Key, down: 0 | 1];

export interface DoorDef { id: string; x: number; y: number; h: number } // tiles; slides up when opened
export interface BreakDef { x: number; y: number; h: number } // breakable wall, Rumble kicks it down
export interface BoxDef { x: number; y: number; big?: boolean } // tile of the top-left corner
export interface ButtonDef { x: number; y: number; heavy?: boolean; links: string[] } // y = row the button sits in
export interface LiftDef { id: string; x: number; y: number; w: number; y2: number } // rest top row y, moves to row y2
export interface GuardDef { x: number; y: number; x2?: number; face?: 1 | -1; wait?: number; turn?: number }
// guard: feet on the floor under row y; walks between tile columns x and x2 (or stands and turns every `turn` s)
export interface StarDef { x: number; y: number }
export interface ExitDef { x: number; y: number; w: number; h: number }

export interface LevelDef {
  id: string;
  name: string;
  /** Rows of characters: '#' wall, '=' one-way floor, '.' empty. Every row the same length. */
  tiles: string[];
  spawns: { small: [number, number]; big: [number, number] }; // tile column, row of the feet
  exit: ExitDef;
  stars: StarDef[];
  doors?: DoorDef[];
  breaks?: BreakDef[];
  boxes?: BoxDef[];
  buttons?: ButtonDef[];
  lifts?: LiftDef[];
  guards?: GuardDef[];
  /** Poster hints drawn into the level (key pictures), tile positions. */
  posters?: { x: number; y: number; who: Who }[];
  /** First hint (free). */
  hint: string;
  /** Bonus level: opens only when every star of the other levels is collected. */
  bonus?: boolean;
  /** Recorded solve: replays to a win. */
  solve: SolveEvent[];
}

export interface Body {
  x: number; y: number; w: number; h: number; // integer pixels, top-left
  rx: number; ry: number; // sub-pixel remainders
  vx: number; vy: number; // px/s
  grounded: boolean;
}

export interface CharState extends Body {
  who: Who;
  face: 1 | -1;
  coyote: number; jumpBuf: number; jumpHeld: boolean; cut: boolean;
  kickT: number; kickCd: number;
  pushing: boolean;
  inExit: boolean;
}

export interface BoxState extends Body { big: boolean; gone: boolean }
export interface DoorState { id: string; x: number; y: number; w: number; h: number; open: number } // open = px raised
export interface BreakState { x: number; y: number; w: number; h: number; broken: boolean; t: number }
export interface LiftState { id: string; x: number; y: number; w: number; h: number; y1: number; y2: number; ry: number; dir: number; wait: number; linked: boolean }
export interface GuardState {
  x: number; feet: number; x1: number; x2: number; face: 1 | -1;
  mode: "walk" | "wait" | "ko"; t: number; wait: number; turn: number; rx: number;
}

export type Status = "play" | "caught" | "fell" | "won";

export interface WorldState {
  frame: number;
  status: Status;
  chars: [CharState, CharState];
  boxes: BoxState[];
  doors: DoorState[];
  breaks: BreakState[];
  lifts: LiftState[];
  guards: GuardState[];
  pressed: boolean[]; // per button
  stars: boolean[]; // collected
  caught: { guard: number; who: Who } | null;
  events: string[]; // sound/fx cues for this frame (cleared every step)
}

export interface CharInput { L: boolean; R: boolean; J: boolean; K: boolean }
