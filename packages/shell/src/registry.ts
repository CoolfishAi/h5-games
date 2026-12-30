import type {
  EngineId,
  GameEngineManifest,
  GameModule,
} from "@h5-games/contract";

export interface LazyGameEntry {
  readonly engineId: EngineId;
  readonly manifest?: GameEngineManifest;
  readonly load: () => Promise<GameModule>;
}

export interface GameRegistry {
  get(engineId: EngineId): GameModule | undefined;
  getManifest(engineId: EngineId): GameEngineManifest | undefined;
  resolve(engineId: EngineId): Promise<GameModule | undefined>;
  has(engineId: EngineId): boolean;
  list(): readonly GameModule[];
  listManifests(): readonly GameEngineManifest[];
}

export interface MutableGameRegistry extends GameRegistry {
  register(module: GameModule): void;
  registerLazy(entry: LazyGameEntry): void;
}

class MapGameRegistry implements MutableGameRegistry {
  private readonly modules = new Map<EngineId, GameModule>();
  private readonly manifests = new Map<EngineId, GameEngineManifest>();
  private readonly loaders = new Map<EngineId, () => Promise<GameModule>>();
  private readonly inflight = new Map<EngineId, Promise<GameModule>>();

  constructor(
    initialModules: readonly GameModule[] = [],
    initialLazy: readonly LazyGameEntry[] = [],
  ) {
    for (const mod of initialModules) {
      this.register(mod);
    }
    for (const entry of initialLazy) {
      this.registerLazy(entry);
    }
  }

  register(module: GameModule): void {
    const id = module.manifest.engineId;
    this.modules.set(id, module);
    this.manifests.set(id, module.manifest);
  }

  registerLazy(entry: LazyGameEntry): void {
    this.loaders.set(entry.engineId, entry.load);
    if (entry.manifest !== undefined) {
      this.manifests.set(entry.engineId, entry.manifest);
    }
  }

  get(engineId: EngineId): GameModule | undefined {
    return this.modules.get(engineId);
  }

  getManifest(engineId: EngineId): GameEngineManifest | undefined {
    return this.manifests.get(engineId) ?? this.modules.get(engineId)?.manifest;
  }

  async resolve(engineId: EngineId): Promise<GameModule | undefined> {
    const loaded = this.modules.get(engineId);
    if (loaded !== undefined) {
      return loaded;
    }

    const existingPromise = this.inflight.get(engineId);
    if (existingPromise !== undefined) {
      return existingPromise;
    }

    const loader = this.loaders.get(engineId);
    if (loader === undefined) {
      return undefined;
    }

    const pending = loader()
      .then((mod) => {
        this.register(mod);
        return mod;
      })
      .finally(() => {
        this.inflight.delete(engineId);
      });

    this.inflight.set(engineId, pending);
    return pending;
  }

  has(engineId: EngineId): boolean {
    return this.modules.has(engineId) || this.loaders.has(engineId);
  }

  list(): readonly GameModule[] {
    return [...this.modules.values()];
  }

  listManifests(): readonly GameEngineManifest[] {
    return [...this.manifests.values()];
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

export function createLazyGameRegistry(
  entries: readonly LazyGameEntry[],
): GameRegistry {
  return new MapGameRegistry([], entries);
}
