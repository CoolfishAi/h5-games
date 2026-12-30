import type {
  EngineId,
  GameEngineManifest,
  GameModule,
} from "@h5-games/contract";

export interface LazyGameEntry {
  readonly engineId: EngineId;
  readonly manifest?: GameEngineManifest;
  readonly loadManifest?: () => Promise<GameEngineManifest>;
  readonly load: () => Promise<GameModule>;
}

export interface GameRegistry {
  get(engineId: EngineId): GameModule | undefined;
  getManifest(engineId: EngineId): GameEngineManifest | undefined;
  resolveManifest(engineId: EngineId): Promise<GameEngineManifest | undefined>;
  resolve(engineId: EngineId): Promise<GameModule | undefined>;
  has(engineId: EngineId): boolean;
  list(): readonly GameModule[];
  listEngineIds(): readonly EngineId[];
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
  private readonly manifestLoaders = new Map<
    EngineId,
    () => Promise<GameEngineManifest>
  >();
  private readonly inflight = new Map<EngineId, Promise<GameModule>>();
  private readonly manifestInflight = new Map<
    EngineId,
    Promise<GameEngineManifest | undefined>
  >();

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
    if (entry.loadManifest !== undefined) {
      this.manifestLoaders.set(entry.engineId, entry.loadManifest);
    }
  }

  get(engineId: EngineId): GameModule | undefined {
    return this.modules.get(engineId);
  }

  getManifest(engineId: EngineId): GameEngineManifest | undefined {
    return this.manifests.get(engineId) ?? this.modules.get(engineId)?.manifest;
  }

  async resolveManifest(
    engineId: EngineId,
  ): Promise<GameEngineManifest | undefined> {
    const cached = this.getManifest(engineId);
    if (cached !== undefined) {
      return cached;
    }

    const existingPromise = this.manifestInflight.get(engineId);
    if (existingPromise !== undefined) {
      return existingPromise;
    }

    const manifestLoader = this.manifestLoaders.get(engineId);
    const pending: Promise<GameEngineManifest | undefined> =
      manifestLoader !== undefined
        ? manifestLoader()
            .then((manifest) => {
              this.manifests.set(engineId, manifest);
              return manifest;
            })
            .finally(() => {
              this.manifestInflight.delete(engineId);
            })
        : this.resolve(engineId)
            .then((mod) => mod?.manifest)
            .finally(() => {
              this.manifestInflight.delete(engineId);
            });

    this.manifestInflight.set(engineId, pending);
    return pending;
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

  listEngineIds(): readonly EngineId[] {
    const ids = new Set<EngineId>();
    for (const id of this.modules.keys()) ids.add(id);
    for (const id of this.manifests.keys()) ids.add(id);
    for (const id of this.loaders.keys()) ids.add(id);
    for (const id of this.manifestLoaders.keys()) ids.add(id);
    return [...ids];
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
