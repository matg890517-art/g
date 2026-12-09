/*
 * sprites.ts — image sprites cut from the owner's art sheets by tools/cut-sprites.mjs.
 * Used as <img> in the HTML overlay; the stretchy ones (bars, pills, panels) are CSS
 * border-images in style.css.
 */
import coin from "../assets/ui/coin.webp";
import star from "../assets/ui/star.webp";
import temple from "../assets/ui/temple.webp";
import sparkle from "../assets/ui/sparkle.webp";
import plus from "../assets/ui/plus-green.webp";
import btnPause from "../assets/ui/btn-pause.webp";
import btnBack from "../assets/ui/btn-left.webp";
import btnHome from "../assets/ui/btn-home.webp";
import arrowUp from "../assets/ui/arrow-up.webp";
import arrowDown from "../assets/ui/arrow-down.webp";
import arrowLeft from "../assets/ui/arrow-left.webp";
import arrowRight from "../assets/ui/arrow-right.webp";
import divider from "../assets/ui/divider-leaf.webp";
import dotGold from "../assets/ui/dot-gold.webp";
import dotTeal from "../assets/ui/dot-teal.webp";
import tower from "../assets/bg/tower.webp";
import cloudBig from "../assets/bg/cloud-big.webp";
import cloudSmall from "../assets/bg/cloud-small.webp";
import island from "../assets/bg/island.webp";
import pillar from "../assets/bg/pillar.webp";
import banner from "../assets/bg/banner.webp";
import vine from "../assets/bg/vine.webp";
import arch from "../assets/bg/arch.webp";
import flowers from "../assets/bg/flowers.webp";

export const SPR = {
  coin, star, temple, sparkle, plus, btnPause, btnBack, btnHome, arrowUp, arrowDown, arrowLeft, arrowRight,
  divider, dotGold, dotTeal, tower, cloudBig, cloudSmall, island, pillar, banner, vine, arch, flowers,
};

/** An <img> for a sprite (decorative unless alt is given). */
export const img = (src: string, cls = "", alt = "") => `<img src="${src}" class="${cls}" alt="${alt}" draggable="false"${alt ? "" : ' aria-hidden="true"'}>`;
