/** Where each row of the Coins popup stands, from the popup's top, in units (× the screen scale). Every row has its own room. */
export const SHOP_PACKS = 4;
export const PACK_H = 54;
export const PACK_GAP = 10;
export const BACK_H = 50;

/** Guests who can log in have no packs: the button and its line take their place. `note` is the top of that line. */
export const LOGIN_H = 48;
export const LOGIN_NOTE_SIZE = 15;

export function loginLayout(ad: boolean) {
  const login = ad ? 246 : 160; // the middle of the button, under the Coin ad's line or the text on top
  const note = login + LOGIN_H / 2 + 8;
  const back = note + 72 + 14 + BACK_H / 2; // room for a line that breaks twice
  return { title: 46, info: 98, ad: 160, login, note, back, height: back + BACK_H / 2 + 26 };
}

export function shopLayout(ad: boolean) {
  const packs = ad ? 210 : 124; // the top of the first pack, under the Coin ad or the balance line
  const packsEnd = packs + SHOP_PACKS * PACK_H + (SHOP_PACKS - 1) * PACK_GAP;
  const back = packsEnd + 22 + BACK_H / 2; // the middle of Back
  return { title: 46, info: 92, ad: 146, packs, packsEnd, back, height: back + BACK_H / 2 + 26 };
}
