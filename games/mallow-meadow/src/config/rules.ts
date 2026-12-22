/**
 * Gameplay and economy configuration.
 *
 * SPECIFIED values come from GAME-REQUIREMENTS-v1.md and must not change without updating that doc.
 * PROVISIONAL values fill items the doc marks TBD (section "Open decisions"). They exist only so the
 * game is playable end to end; none of them is final, none is printed on screen as a name or a price,
 * and each one is listed in README "Choices made in this build". Replace them when the gameplay /
 * economy specs are written.
 */

/* ---------------- SPECIFIED ---------------- */

/** Target board: 9 columns x 10 rows (doc: Board). */
export const BOARD_COLS = 9;
export const BOARD_ROWS = 10;

/** Exactly six regular candy types, colour + silhouette (doc: Regular candy types). Index = colour id. */
export const CANDIES = [
  { id: 0, name: "Red flower", color: "Red", shape: "Five-petal flower", frame: "candy-red-flower" },
  { id: 1, name: "Yellow star", color: "Yellow", shape: "Star", frame: "candy-yellow-star" },
  { id: 2, name: "Blue drop", color: "Blue", shape: "Teardrop", frame: "candy-blue-drop" },
  { id: 3, name: "Purple berry", color: "Purple", shape: "Cluster of berries", frame: "candy-purple-berry" },
  { id: 4, name: "Orange crescent", color: "Orange", shape: "Crescent-shaped fruit", frame: "candy-orange-crescent" },
  { id: 5, name: "Pink heart", color: "Pink", shape: "Heart", frame: "candy-pink-heart" },
] as const;

/** Three special-piece families (doc: Special pieces). */
export const SPECIAL_FAMILIES = ["Striped Candy", "Garden Bomb", "Rainbow Sphere"] as const;

/** Eight blocker / objective visual types (doc: Blockers and level objectives). */
export const BLOCKER_TYPES = ["Biscuit", "Licorice", "Marshmallow", "Chocolate", "Drop item", "Candy bottle", "Donut box", "Chick"] as const;

/** Economy (doc: Economy and progression). */
export const ECONOMY = {
  lives: false,
  premiumCurrency: false,
  /** DareHop ads (owner, Dec 15, 2026): numbers in AD_RULES. */
  ads: true,
  realMoney: false,
  extraMoves: { moves: 5, priceCoins: 300 },
  /** The first second chance each day is free. */
  firstDailySecondChanceFree: true,
  /** One free undo per level. */
  undosPerLevel: 1,
  inLevelBoosterSlots: 4,
  preGameBoosterSlots: 3,
  /** Stars per completed level: 1..3, from remaining moves (not speed). */
  starsMin: 1,
  starsMax: 3,
} as const;

/** Palette (doc: Color palette). Orange is a candy colour only, never a UI colour. */
export const PALETTE = {
  strawberry: 0xf47b91,
  mint: 0x8edb9d,
  butter: 0xffd66e,
  lavender: 0xa98ae5,
  sky: 0x70c9f0,
  cream: 0xfff0d4,
  peach: 0xf6b18c,
  berry: 0x74466f,
  leaf: 0x438a55,
} as const;

/* ---------------- PROVISIONAL (doc: TBD) ---------------- */

/**
 * TBD #5 star thresholds. Share of the level's move limit still left when the goals are done.
 * 1 star = completed; 2 and 3 stars need at least these shares left.
 */
export const STAR_THRESHOLDS = { two: 0.15, three: 0.3 };

/** TBD #4 blocker rules. Hits to remove each blocker (the art has one healthy and one damaged look). */
export const BLOCKER_HP = { biscuit: 2, marshmallow: 2, chocolate: 2, donut: 2, licorice: 2 } as const;

/**
 * TBD #1 special-piece creation and combinations. Familiar genre conventions, used until the gameplay
 * spec defines the seven combination recipes:
 * - 4 in a line -> Striped Candy (horizontal line -> row stripes, vertical line -> column stripes)
 * - lines crossing in an L or T -> Garden Bomb
 * - 5 in a line -> Rainbow Sphere
 * - specials have no colour: swapping one with a neighbour activates it (Rainbow Sphere clears the
 *   swapped candy's colour). Two specials swapped together simply both activate: no combo effect.
 */
export const SPECIAL_RULES = { stripedAt: 4, rainbowAt: 5, bombOnCross: true, comboEffects: "none-both-activate" } as const;

/**
 * Boosters (doc TBD #2 / #3). Names, icons, effects and prices defined Dec 6, 2026 at the owner's
 * request ("boosters are not exist"), replacing the earlier unnamed placeholders. Icons are SVG drawn
 * for this build (public/art/svg/boosters). Prices are still to be balanced in playtests.
 */
export const BOOSTERS = {
  inLevel: [
    { slot: 1, name: "Trowel", desc: "Clear one piece or blocker.", hint: "Tap a piece", effect: "clearCell", price: 200, icon: "in1-trowel" },
    { slot: 2, name: "Garden Rake", desc: "Clear a whole row.", hint: "Tap a row", effect: "clearRow", price: 250, icon: "in2-rake" },
    { slot: 3, name: "Watering Can", desc: "Clear a whole column.", hint: "Tap a column", effect: "clearColumn", price: 250, icon: "in3-watering-can" },
    { slot: 4, name: "Breeze", desc: "Shuffle the board.", hint: "", effect: "shuffle", price: 150, icon: "in4-breeze" },
  ],
  preGame: [
    { slot: 1, name: "Extra Moves", desc: "Start with 3 more moves.", hint: "", effect: "extraMoves3", price: 150, unlockLevel: 8, icon: "pre1-extra-moves" },
    { slot: 2, name: "Striped Seed", desc: "Start with a Striped Candy.", hint: "", effect: "startStriped", price: 200, unlockLevel: 1, icon: "pre2-striped-seed" },
    { slot: 3, name: "Bomb Bulb", desc: "Start with a Garden Bomb.", hint: "", effect: "startBomb", price: 250, unlockLevel: 1, icon: "pre3-bomb-bulb" },
  ],
} as const;

/** Every new player (and every save made before boosters had names) gets one of each booster once. */
export const STARTER_BOOSTERS = 1;

/** Coins (values configurable, to be balanced). Only the extra-moves price above is specified. */
export const COIN_RULES = {
  startingCoins: 600,
  perStar: 10,
  firstClearBonus: 20,
};

/** DareHop ads (owner, Dec 15, 2026). Every reward needs an ad watched to the end. */
export const AD_RULES = {
  /** "+5 moves" from an ad, per level attempt; offered once the free daily chance is used. */
  movesPerLevel: 1,
  /** A break ad may follow a level only after this many moves (the shortest level has 18). */
  breakMinMoves: 5,
  /** Coin ad in the Coins window: as much as a 3-star first clear. */
  coins: 50,
  coinsPerDay: 5,
  coinsWaitMs: 10 * 60_000,
  /** Owner's rule (2026-12-20): every reward ad (+5 moves, Coin ad) waits 2 minutes after the last one watched to the end. */
  rewardWaitMs: 120_000,
} as const;

/** Collectible spawning (provisional): at most this many collectibles on the board at once. */
export const MAX_COLLECTIBLES_ON_BOARD = 2;
