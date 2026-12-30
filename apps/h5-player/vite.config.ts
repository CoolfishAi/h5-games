import { readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const GAMES_ROOT = path.resolve(THIS_DIR, "../../packages/games");

const VIRTUAL_PLAYER_ID = "virtual:h5-player-engines";
const RESOLVED_PLAYER_ID = `\0${VIRTUAL_PLAYER_ID}`;
const VIRTUAL_WORKBENCH_ID = "virtual:h5-workbench-engines";
const RESOLVED_WORKBENCH_ID = `\0${VIRTUAL_WORKBENCH_ID}`;

function discoverEngineIds(): readonly string[] {
  if (!existsSync(GAMES_ROOT)) {
    return [];
  }
  return readdirSync(GAMES_ROOT, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith(".") &&
        existsSync(path.join(GAMES_ROOT, entry.name, "src", "manifest.ts")),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

function buildExtractorHelper(): string {
  return `
function pickGameModule(ns, engineId) {
  for (const val of Object.values(ns)) {
    if (val && typeof val === "object" && typeof val.mount === "function" && "manifest" in val) {
      return val;
    }
  }
  throw new Error("No GameModule export found in @h5-games/game-" + engineId);
}
function pickManifest(ns, engineId) {
  for (const val of Object.values(ns)) {
    if (val && typeof val === "object" && "engineId" in val && "skinSlots" in val) {
      return val;
    }
  }
  throw new Error("No GameEngineManifest export found in @h5-games/game-" + engineId + "/manifest");
}
`;
}

function autoGameRegistryPlugin(): Plugin {
  return {
    name: "h5-games-auto-registry",
    resolveId(id) {
      if (id === VIRTUAL_PLAYER_ID) {
        return RESOLVED_PLAYER_ID;
      }
      if (id === VIRTUAL_WORKBENCH_ID) {
        return RESOLVED_WORKBENCH_ID;
      }
      return undefined;
    },
    load(id) {
      if (id !== RESOLVED_PLAYER_ID && id !== RESOLVED_WORKBENCH_ID) {
        return undefined;
      }

      const engineIds = discoverEngineIds();

      if (id === RESOLVED_PLAYER_ID) {
        const entries = engineIds.map(
          (engineId) => `  {
    engineId: parseEngineId(${JSON.stringify(engineId)}),
    load: () => import(${JSON.stringify(`@h5-games/game-${engineId}`)}).then((ns) => pickGameModule(ns, ${JSON.stringify(engineId)})),
  }`,
        );
        return [
          `import { parseEngineId } from "@h5-games/contract";`,
          `import { createLazyGameRegistry } from "@h5-games/shell";`,
          buildExtractorHelper(),
          `export const playerEngineRegistry = createLazyGameRegistry([`,
          entries.join(",\n"),
          `]);`,
        ].join("\n");
      }

      const manifestImports = engineIds.map(
        (engineId, idx) =>
          `import * as manifestNs${idx} from ${JSON.stringify(`@h5-games/game-${engineId}/manifest`)};`,
      );
      const entries = engineIds.map(
        (engineId, idx) => `  {
    engineId: parseEngineId(${JSON.stringify(engineId)}),
    manifest: pickManifest(manifestNs${idx}, ${JSON.stringify(engineId)}),
    load: () => import(${JSON.stringify(`@h5-games/game-${engineId}`)}).then((ns) => pickGameModule(ns, ${JSON.stringify(engineId)})),
  }`,
      );

      return [
        `import { parseEngineId } from "@h5-games/contract";`,
        `import { createLazyGameRegistry } from "@h5-games/shell";`,
        ...manifestImports,
        buildExtractorHelper(),
        `export const workbenchEngineRegistry = createLazyGameRegistry([`,
        entries.join(",\n"),
        `]);`,
      ].join("\n");
    },
  };
}

const API_PROXY_TARGET =
  process.env.VITE_API_TARGET?.trim() || "http://127.0.0.1:3100";

const PROXY_CONFIG = {
  "/api": {
    target: API_PROXY_TARGET,
    changeOrigin: true,
  },
  "/health": {
    target: API_PROXY_TARGET,
    changeOrigin: true,
  },
};

export default defineConfig({
  base: process.env.VITE_BASE || "/",
  plugins: [react(), autoGameRegistryPlugin()],
  build: {
    manifest: true,
    rollupOptions: {
      input: {
        player: path.resolve(THIS_DIR, "index.html"),
        workbench: path.resolve(THIS_DIR, "workbench.html"),
      },
    },
  },
  server: {
    port: 5173,
    proxy: PROXY_CONFIG,
  },
  preview: {
    port: 4173,
    proxy: PROXY_CONFIG,
  },
});
