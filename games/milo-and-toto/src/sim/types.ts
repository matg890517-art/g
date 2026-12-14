// Level data and simulation state. Everything here is plain JSON so a world can be cloned,
// saved by the editor and replayed in Node by `npm test`.

export const TILE = 32;
export const FPS = 60;
export const DT = 1 / FPS;

export type Who = 0 | 1; // 0 = Pip (small), 1 = Rumble (big)
export type Key = "L" | "R" | "J" | "K"; // left, right, jump, action (kick; Rumble only)

/** One recorded input change: on `frame`, character `who` pressed (1) or released (0) `key`. */
export type SolveEvent = [frame: number, who: Who, key: Key, down: 0 | 1];

export interface DoorDef { id: string; x: number; y: number; h: number; inv?: boolean; w?: number }
// gate: tiles; slides up when opened (inv: open until its link is on).
// w: a floor hatch instead, w tiles wide on the top of row y; its two leaves slide apart and whatever stands on it drops.
export interface BreakDef { x: number; y: number; h: number } // breakable wall, Rumble kicks it down
export interface BoxDef { x: number; y: number; big?: boolean } // tile of the top-left corner
export interface ButtonDef { x: number; y: number; heavy?: boolean; links: string[] } // y = row the button sits in
/** Floor switch: latches. Each time a toy or crate steps onto it, it flips its gates and lifts (two switches on one gate work like two-way light switches). */
export interface SwitchDef { x: number; y: number; links: string[]; on?: boolean }
export interface LiftDef { id: string; x: number; y: number; w: number; y2: number; stopFrames?: number; guardedShaft?: boolean } // rest top row y, moves to row y2
export interface GuardDef { x: number; y: number; x2?: number; face?: 1 | -1; wait?: number; turn?: number; bell?: number }
// guard: feet on the floor under row y; walks between tile columns x and x2 (or stands and turns every `turn` s).
// bell: tile column of an alarm bell on his floor. When he sees a toy he runs to ring it instead of catching it at once;
// the toys lose only if he gets there (kick him from behind or shut a gate in his way).
/** Snake: lies still until a hero is on its floor in plain sight (glass does not hide you), then chases him.
 *  Touching a hero loses the room; touching a watchman makes him faint. A fast stone knocks it out; it falls
 *  through open hatches; it is light enough (1) to hold a plate. Kicks do nothing to it. */
export interface SnakeDef { x: number; y: number; face?: 1 | -1 }
export interface StarDef { x: number; y: number }
export interface ExitDef { x: number; y: number; w: number; h: number }

export interface LevelDef {
  id: string;
  name: string;
  /** Rows of characters: '#' wall, '=' one-way floor, '%' glass (solid, but watchmen see through it), '.' empty. Every row the same length. */
  tiles: string[];
  spawns: { small: [number, number]; big: [number, number] }; // tile column, row of the feet
  exit: ExitDef;
  stars: StarDef[];
  doors?: DoorDef[];
  breaks?: BreakDef[];
  boxes?: BoxDef[];
  buttons?: ButtonDef[];
  switches?: SwitchDef[];
  lifts?: LiftDef[];
  guards?: GuardDef[];
  snakes?: SnakeDef[];
  /** Poster hints drawn into the level (key pictures), tile positions. */
  posters?: { x: number; y: number; who: Who }[];
  /** First hint (free): a nudge, never the whole answer. */
  hint: string;
  /** Later hints, each a bigger step towards the answer (shown after failed tries). */
  hints?: string[];
  /** One line on the room's title card. */
  intro?: string;
  /** Who the intro camera starts on. */
  first?: Who;
  /** Bonus level: opens only when enough gems of the other levels are collected. */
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
export interface DoorState { id: string; x: number; y: number; w: number; h: number; open: number; hatch?: boolean } // open = px raised (hatch: px slid apart)
export interface BreakState { x: number; y: number; w: number; h: number; broken: boolean; t: number }
export interface LiftState { id: string; x: number; y: number; w: number; h: number; y1: number; y2: number; ry: number; dir: number; wait: number; stopFrames?: number; guardedShaft?: boolean; linked: boolean }
export interface GuardState {
  x: number; feet: number; x1: number; x2: number; face: 1 | -1;
  mode: "walk" | "wait" | "run" | "ko"; t: number; wait: number; turn: number; rx: number;
  bell?: number; saw?: Who; // alarm watchmen: bell x (px); the toy he saw
}

export interface SnakeState extends Body { face: 1 | -1; mode: "rest" | "chase" | "ko"; t: number }

export type Status = "play" | "caught" | "fell" | "won";

export interface BoostState {
  tick: number;
  startX: number;
  floor: number;
  miloX: number;
  face: 1 | -1;
  returning: boolean;
}

export interface WorldState {
  boost?: BoostState;
  partnerContact?: { mover: Who; dir: 1|-1; moved: boolean };
  frame: number;
  status: Status;
  chars: [CharState, CharState];
  boxes: BoxState[];
  doors: DoorState[];
  breaks: BreakState[];
  lifts: LiftState[];
  guards: GuardState[];
  snakes: SnakeState[];
  pressed: boolean[]; // per button
  switched: boolean[]; // per switch: on
  onSwitch: boolean[]; // per switch: something stood on it last step
  stars: boolean[]; // collected
  caught: { guard: number; who: Who; alarm?: boolean; snake?: number } | null;
  events: string[]; // sound/fx cues for this frame (cleared every step)
}

export interface CharInput { L: boolean; R: boolean; J: boolean; K: boolean; A?: boolean; C?: boolean; H?: boolean }
