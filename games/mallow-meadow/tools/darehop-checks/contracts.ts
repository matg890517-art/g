/* The constants checks.ts needs, copied from the DareHop repo (packages/contracts/src/index.ts). */
export const SDK_VERSIONS = ["1.0"] as const;
export const CHECKS = [
  { key: "structure", label: "Archive structure", help: "index.html at the root of the zip (or of one top folder)." },
  { key: "size", label: "Size", help: "Up to 50 MB unpacked, 1,500 files." },
  { key: "sdk", label: "DareHop SDK", help: "index.html loads /__darehop/sdk.js." },
  { key: "network", label: "Outside network requests", help: "No http(s) URLs to other hosts. Ads and saves go through the SDK." },
  { key: "forbidden", label: "Forbidden code", help: "No eval, new Function, document.cookie, or access to window.top/parent." },
  { key: "manifest", label: "Manifest", help: "Store page fields are filled and the SDK version matches the build." },
] as const;
export type CheckKey = (typeof CHECKS)[number]["key"];
export const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;
export const MAX_FILES = 1500;
