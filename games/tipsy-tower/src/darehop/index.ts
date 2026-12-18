/*
 * DareHop game shell 1.0 — shared by every DareHop game (session 7, Dec 2026).
 * Engine-agnostic core: platform (SDK + fallback, pause/mute, play time), save (+ Coins),
 * help rule, URL switches, console helper, seeded random, tiny sounds.
 * Engine bridges: phaser-bridge.ts (2D), three-bridge.ts (3D frame loop).
 * See SHELL.md for how to use it in a game.
 */
export * from "./platform";
export * from "./save";
export * from "./help";
export * from "./switches";
export * from "./console";
export * from "./rng";
export * from "./sfx";
export * from "./local-sdk";
export * from "./boot";
