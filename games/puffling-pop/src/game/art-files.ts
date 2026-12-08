/**
 * Approved ChatGPT art (glossy pack v2), cut by tools/prep_art.py into public/art/.
 * Loaded under these texture keys in BootScene; anything missing falls back to the code art in art.ts.
 */
export const ART: Record<string, string> = {
  b0: "art/b0.png",
  b1: "art/b1.png",
  b2: "art/b2.png",
  b3: "art/b3.png",
  b4: "art/b4.png",
  stone: "art/stone.png",
  ice: "art/ice.png",
  trapped: "art/trapped.png",
  puffFly: "art/puffFly.png",
  puffling: "art/puffling.png",
  mama: "art/mama.png",
  mamaHappy: "art/mamaHappy.png",
  mamaSad: "art/mamaSad.png",
  launcher: "art/launcher.png",
  shard: "art/shard.png",
  shard2: "art/shard2.png",
  coin: "art/coin.png",
  star: "art/star.png",
  starEmpty: "art/starEmpty.png",
  pillGreen: "art/pillGreen.png",
  pillBlue: "art/pillBlue.png",
  pillGrey: "art/pillGrey.png",
  roundBlue: "art/roundBlue.png",
  roundGrey: "art/roundGrey.png",
  icPause: "art/icPause.png",
  icPlay: "art/icPlay.png",
  icRestart: "art/icRestart.png",
  icHome: "art/icHome.png",
  icList: "art/icList.png",
  icSoundOn: "art/icSoundOn.png",
  icSoundOff: "art/icSoundOff.png",
  icHint: "art/icHint.png",
  icSwap: "art/icSwap.png",
  icClose: "art/icClose.png",
  icLock: "art/icLock.png",
  icNext: "art/icNext.png",
};

/**
 * Code-drawn SVG art for the 1.1 additions (tools/make-svg-art.ts), rasterised by Phaser at load time
 * at the pack's bubble size. Missing files fall back to the code art in art.ts.
 */
export const ART_SVG: Record<string, string> = {
  fire: "art/fire.svg",
  fish: "art/fish.svg",
  b5: "art/b5.svg",
  icAim: "art/icAim.svg",
};
export const ART_SVG_SIZE = 128;
