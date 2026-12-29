import type { EngineId, GameModule } from "@h5-games/contract";

export interface GameRegistry {
  get(engineId: EngineId): GameModule | undefined;
  has(engineId: EngineId): boolean;
  list(): readonly GameModule[];
}

export interface MutableGameRegistry extends GameRegistry {
  register(module: GameModule): void;
}

class MapGameRegistry implements MutableGameRegistry {
  private readonly modules = new Map<EngineId, GameModule>();

  constructor(initialModules: readonly GameModule[] = []) {
    for (const mod of initialModules) {
      this.register(mod);
    }
  }

  register(module: GameModule): void {
    this.modules.set(module.manifest.engineId, module);
  }

  get(engineId: EngineId): GameModule | undefined {
    return this.modules.get(engineId);
  }

  has(engineId: EngineId): boolean {
    return this.modules.has(engineId);
  }

  list(): readonly GameModule[] {
    return [...this.modules.values()];
  }
}

export const ENGINE_REGISTRY: MutableGameRegistry = new MapGameRegistry();

export function registerGameModule(
  module: GameModule,
  registry: MutableGameRegistry = ENGINE_REGISTRY,
): void {
  registry.register(module);
}

export function createGameRegistry(
  modules: readonly GameModule[],
): GameRegistry {
  return new MapGameRegistry(modules);
}
