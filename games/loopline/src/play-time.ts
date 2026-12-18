/**
 * DareHop keeps no rounds or scores: it counts play time between gameplayStart and gameplayStop, and players need play
 * time to vote. Play time runs from the first car the player releases in a round until the next break (pause, DareHop's
 * pause, Help, Skins, Map, a hidden tab, the result card). The platform sends only the changes.
 */
export function inPlay(state: { running: boolean; roundOpen: boolean; released: boolean }) {
  return state.running && state.roundOpen && state.released;
}
