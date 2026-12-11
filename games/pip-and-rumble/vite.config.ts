import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

// The Pages preview needs the fake SDK; the production portal serves its own.
// Legacy art stays in source for regression tests, not in the reboot bundles.
const pagesSdk = ():Plugin => ({
  name:"darehop-sdk-pages",
  apply:"build",
  generateBundle() {
    this.emitFile({type:"asset",fileName:"__darehop/sdk.js",source:readFileSync(new URL("./public/__darehop/sdk.js",import.meta.url))});
  },
  transformIndexHtml:{order:"post",handler:html=>html.replace(/<script src="[^"]*__darehop\/sdk\.js"><\/script>/,'<script src="./__darehop/sdk.js"></script>')},
});

export default defineConfig(({ mode })=>({
  base:"./",
  plugins:mode==="pages"?[pagesSdk()]:[],
  build:{outDir:mode==="pages"?"dist-pages":"dist",target:"es2020",assetsInlineLimit:0,copyPublicDir:false},
  server:{host:true},
}));
