/** Where each row of the Coins popup stands, from the popup's top, in units (× the screen scale). Every row has its own room. */
export const SHOP_PACKS = 4;
export const PACK_H = 54;
export const PACK_GAP = 10;
export const BACK_H = 50;

export function shopLayout(ad: boolean) {
  const packs = ad ? 210 : 124; // the top of the first pack, under the Coin ad or the balance line
  const packsEnd = packs + SHOP_PACKS * PACK_H + (SHOP_PACKS - 1) * PACK_GAP;
  const back = packsEnd + 22 + BACK_H / 2; // the middle of Back
  return { title: 46, info: 92, ad: 146, packs, packsEnd, back, height: back + BACK_H / 2 + 26 };
}
