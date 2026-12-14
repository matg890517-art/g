// Copied from the darehop repo (packages/contracts/src/index.ts), only what checks.ts needs.
export const SDK_VERSIONS = ["1.0"] as const;

export const CHECKS = [
  // The zip must contain index.html at its root, or inside exactly one top-level folder.
  { key: "structure", label: "Archive structure", help: "index.html at the root of the zip (or of one top folder)." },
  // Limits match MAX_UNPACKED_BYTES and MAX_FILES below.
  { key: "size", label: "Size", help: "Up to 50 MB unpacked, 1,500 files." },
  // index.html must include a script tag that loads the SDK from the game's own origin.
  { key: "sdk", label: "DareHop SDK", help: "index.html loads /__darehop/sdk.js." },
  // Any absolute http(s) address in text files fails, except XML namespace identifiers.
  { key: "network", label: "Outside network requests", help: "No http(s) URLs to other hosts. Ads and saves go through the SDK." },
  // Cookie access and reaching into the portal window fail the check. Note: eval and new Function are only
  // warnings in runBuildChecks (they do not block review), although this help text lists them as forbidden.
  { key: "forbidden", label: "Forbidden code", help: "No eval, new Function, document.cookie, or access to window.top/parent." },
  // Required store page fields must be set, and the declared SDK version must match the one the build loads.
  { key: "manifest", label: "Manifest", help: "Store page fields are filled and the SDK version matches the build." },
] as const;
/** Union of the check keys: "structure" | "size" | "sdk" | "network" | "forbidden" | "manifest". */
export type CheckKey = (typeof CHECKS)[number]["key"];
/** Largest allowed unpacked build size: 50 MB, in bytes (52,428,800). */
export const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;
/** Largest allowed number of files in a build. */
export const MAX_FILES = 1500;
