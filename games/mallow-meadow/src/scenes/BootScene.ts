import Phaser from "phaser";
import f500 from "@fontsource/fredoka/files/fredoka-latin-500-normal.woff2?url";
import f600 from "@fontsource/fredoka/files/fredoka-latin-600-normal.woff2?url";
import f700 from "@fontsource/fredoka/files/fredoka-latin-700-normal.woff2?url";
import { platform } from "../platform/darehop";

/** Loads the font and the few images the Loading screen itself shows. */
export class BootScene extends Phaser.Scene {
  constructor() { super("Boot"); }

  preload() {
    platform.loading(0.05);
    this.load.setPath("art/");
    this.load.image("bg-home-landscape", "bg-home-landscape.webp");
    this.load.image("bg-home-portrait", "bg-home-portrait.webp");
    this.load.image("logo", "logo.webp");
    this.load.multiatlas("ui", "ui.json");
    this.load.multiatlas("cells", "cells.json");
  }

  async create() {
    // Fredoka (SIL OFL), bundled with the game: no font is fetched from outside.
    const faces = [[f500, "500"], [f600, "600"], [f700, "700"]].map(([url, weight]) => new FontFace("Fredoka", `url(${url})`, { weight }));
    try {
      await Promise.all(faces.map(async (f) => { await f.load(); document.fonts.add(f); }));
    } catch { /* falls back to the default sans-serif */ }
    platform.loading(0.15);
    this.scene.start("Loading");
  }
}
