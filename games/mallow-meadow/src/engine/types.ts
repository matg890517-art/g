/** Shared engine types. The engine has no Phaser dependency and is fully unit-tested. */

export type Color = 0 | 1 | 2 | 3 | 4 | 5;
export type SpecialKind = "stripedRow" | "stripedCol" | "bomb" | "rainbow";
export type CollectKind = "drop" | "bottle" | "chick";
export type BlockerKind = "biscuit" | "marshmallow" | "chocolate" | "donut";

export interface Pos { r: number; c: number }

export interface Piece {
  id: number;
  /** Regular candy colour. Undefined for specials and collectibles. */
  color?: Color;
  special?: SpecialKind;
  collect?: CollectKind;
  /** Licorice cage hit points on this piece (0 or undefined = no cage). Caged pieces cannot move. */
  cage?: number;
}

export interface Blocker { kind: BlockerKind; hp: number }

export interface Cell {
  exists: boolean;
  piece: Piece | null;
  /** A blocker fills the whole cell: no piece can be in it. */
  blocker: Blocker | null;
}

export type ObjectiveDef =
  | { kind: "color"; color: Color; count: number }
  | { kind: "blocker"; blocker: BlockerKind | "licorice"; count: number }
  | { kind: "collect"; item: CollectKind; count: number };

export interface LevelDef {
  id: number;
  moves: number;
  /** Number of candy colours that can spawn (first N of the six). */
  colors: number;
  /**
   * 10 rows of 9 characters:
   *  .  random candy          #  no cell (board shape)
   *  0-5 fixed candy colour   L  random candy in a licorice cage
   *  B  biscuit  b damaged biscuit   M marshmallow   C chocolate   D donut box
   *  d  drop item   o candy bottle   k chick
   */
  layout: string[];
  objectives: ObjectiveDef[];
  /** Collectibles that keep dropping in from the top until enough have appeared. */
  spawn?: { item: CollectKind; total: number };
  /** Seed for the random candy fill; the same seed always gives the same start board. */
  seed: number;
}

export type RemovalReason = "match" | "blast" | "booster";

export interface Activation {
  pos: Pos;
  kind: SpecialKind;
  /** Rainbow Sphere: the colour it cleared. */
  color?: Color;
  /** Cells this activation hit. */
  cells: Pos[];
}

export type Step =
  | { t: "swap"; a: Pos; b: Pos }
  | { t: "swapBack"; a: Pos; b: Pos }
  | {
      t: "clear";
      cascade: number;
      matched: Pos[];
      removed: { id: number; pos: Pos; piece: Piece; reason: RemovalReason }[];
      activations: Activation[];
      created: { pos: Pos; piece: Piece }[];
      blockerHits: { pos: Pos; kind: BlockerKind; hp: number }[];
      cageHits: { pos: Pos; id: number; hp: number }[];
      remaining: number[];
    }
  | { t: "fall"; moves: { id: number; piece: Piece; path: Pos[]; spawned: boolean }[] }
  | { t: "collect"; items: { id: number; pos: Pos; kind: CollectKind }[]; remaining: number[] }
  | { t: "shuffle"; moves: { id: number; from: Pos; to: Pos }[] };

export interface MoveResult {
  valid: boolean;
  steps: Step[];
}
