/**
 * The Coins popup for guests: where each row stands, in popup units from the top (guests have no Coin packs, so Log in
 * takes their place). `note`: the top of the line under the button, with room for four lines.
 */
export function loginRows(ad: boolean): { login: number; note: number; height: number } {
  const login = ad ? 5.1 : 3.0; // the middle of the button, under the Coin ad's line or the balance
  return { login, note: login + 0.7, height: login + 6.2 };
}
