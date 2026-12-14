import { defineConfig, type Plugin } from "vite";

// Standalone players use real local saves. The production DareHop build
// keeps only its host SDK reference; no local SDK or mock is bundled.
const stripHostScript = ():Plugin => ({
  name:"standalone-player",
  apply:"build",
  transformIndexHtml:{order:"post",handler:html=>html.replace(
    /<script src="[^"]*__darehop\/sdk\.js"><\/script>/,'')},
});

export default defineConfig(({ mode,command })=>({
  base:"./",
  define:{__MILO_PLAYER__:JSON.stringify(command==="build")},
  plugins:mode==="pages"?[stripHostScript()]:[],
  build:{outDir:mode==="pages"?"dist-pages":"dist",target:"es2020",assetsInlineLimit:0,copyPublicDir:false,sourcemap:false},
  server:{host:true},
}));
