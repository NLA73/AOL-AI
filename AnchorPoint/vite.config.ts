import { fileURLToPath } from "node:url";
import { build as viteBuild, defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function buildFocusGuardContentScript(): Plugin {
  let isBuild = false;
  return {
    name: "build-focus-guard-content-script",
    configResolved(config) {
      isBuild = config.command === "build";
    },
    async closeBundle() {
      if (!isBuild) return;
      const outDir = fileURLToPath(new URL("./dist", import.meta.url));
      await viteBuild({
        configFile: false,
        publicDir: false,
        build: {
          outDir,
          emptyOutDir: false,
          lib: {
            entry: fileURLToPath(
              new URL("./src/content/focusGuard.ts", import.meta.url),
            ),
            name: "AnchorPointFocusGuard",
            formats: ["iife"],
            fileName: () => "focusGuard.js",
          },
        },
      });
      await viteBuild({
        configFile: false,
        publicDir: false,
        build: {
          outDir,
          emptyOutDir: false,
          lib: {
            entry: fileURLToPath(
              new URL("./src/background/serviceWorker.ts", import.meta.url),
            ),
            name: "AnchorPointBackground",
            formats: ["iife"],
            fileName: () => "background.js",
          },
        },
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), buildFocusGuardContentScript()],
});
