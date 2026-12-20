/**
 * The Coins popup for guests: where each row stands, in popup units from the top (guests have no Coin packs, so Log in
 * takes their place). `note`: the top of the line under the button, with room for four lines.
 */
export function loginRows(ad: boolean): { login: number; note: number; height: number } {
  const login = ad ? 5.1 : 3.0; // the middle of the button, under the Coin ad's line or the balance
  return { login, note: login + 0.7, height: login + 6.2 };
}

/** The line a guest sees in the Coins popup where the Coin packs would be. */
export const GUEST_COINS_LINE = "Log in to use Coins.";

/**
 * What the Coins popup shows in place of the packs: Log in for a guest on DareHop (the only place the game asks for a
 * login), the packs for a signed-in player and for local play. `noAds`: opened from an editor test.
 */
export function coinsPopupKind(canLogin: boolean, noAds = false): "login" | "packs" {
  return canLogin && !noAds ? "login" : "packs";
}
