/// <reference types="vite/client" />

declare module "virtual:h5-player-engines" {
  import type { GameRegistry } from "@h5-games/shell";
  export const playerEngineRegistry: GameRegistry;
}

declare module "virtual:h5-workbench-engines" {
  import type { GameRegistry } from "@h5-games/shell";
  export const workbenchEngineRegistry: GameRegistry;
}
