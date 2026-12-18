/*
 * When DareHop's play time runs (gameplayStart / gameplayStop). DareHop keeps no rounds or scores: it only counts the
 * time between the two calls, and a player needs play time to vote for the game. main.ts asks this after every change
 * and platform.gameplay sends only the changes.
 */
export interface PlayState {
  screen: string;
  /** A game is on the board (closed at game over, New game and Home). */
  roundOpen: boolean;
  /** The player has moved since the round opened: play time starts with the first move. */
  moved: boolean;
  /** The game's pause or DareHop's (pause event, ad). */
  paused: boolean;
  /** A popup is open (settings, Coins, How to play, New game?). */
  modalOpen: boolean;
  /** False after the game ended or while the 2048 message waits for "Keep going". */
  canPlay: boolean;
}

export function playTimeOn(s: PlayState): boolean {
  return s.screen === "game" && s.roundOpen && s.moved && !s.paused && !s.modalOpen && s.canPlay;
}
