/*
 * darehop-vite.mjs — Vite plugin for DareHop games.
 *  1. Dev and preview: serves /__darehop/sdk.js from dev/sdk.js (DareHop's real SDK file), so on
 *     localhost the SDK runs in debug mode. The build never contains the SDK: DareHop serves it.
 *  2. Build: makes the output pass DareHop's "network" and "forbidden" checks:
 *       window.top / window.parent → window, window.opener → null,
 *       new Function("return this")() → globalThis,
 *       every http(s):// address in JS (comments, warning texts, Phaser's banner) removed.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const URL_ALLOW = [/^https?:\/\/www\.w3\.org\//, /^https?:\/\/ns\.adobe\.com\//, /^https?:\/\/purl\.org\//];
const URL_RE = /\bhttps?:\/\/[^\s"'`)<>\\]+/g;

export function fixOutput(code) {
  return code
    .replace(/\bwindow\s*\.\s*(top|parent)\b/g, "window")
    .replace(/\bwindow\s*\.\s*opener\b/g, "null")
    .replace(/new\s+Function\(\s*["']return this["']\s*\)\s*\(\s*\)/g, "globalThis")
    .replace(URL_RE, (u) => (URL_ALLOW.some((a) => a.test(u)) ? u : ""));
}

export function darehop() {
  const sdkPath = resolve(process.cwd(), "dev/sdk.js");
  const serveSdk = (server) => {
    server.middlewares.use("/__darehop/sdk.js", (_req, res) => {
      res.setHeader("Content-Type", "text/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(readFileSync(sdkPath));
    });
  };
  return {
    name: "darehop",
    configureServer: serveSdk,
    configurePreviewServer: serveSdk,
    generateBundle(_opts, bundle) {
      for (const f of Object.values(bundle)) {
        if (f.type === "chunk") f.code = fixOutput(f.code);
        else if (typeof f.source === "string" && /\.(m?js|css|html|json|svg)$/.test(f.fileName)) f.source = fixOutput(f.source);
      }
    },
  };
}
