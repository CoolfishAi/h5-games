import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { ActivitySnapshot } from "@h5-games/contract";
import type { GamePageMeta, GamePageProps } from "./types.js";

export type GamePageLoader = () => Promise<{
  readonly default: ComponentType<GamePageProps>;
}>;

export interface RegisteredGamePage {
  readonly meta: GamePageMeta;
  readonly load: GamePageLoader;
}

export interface ResolvePageInput {
  readonly activityId: string;
  readonly activity?: ActivitySnapshot | null;
  readonly engineId?: string;
}

export function resolvePageEntry(
  entries: readonly RegisteredGamePage[],
  input: ResolvePageInput,
): RegisteredGamePage | null {
  const exactByActivity = entries.find((entry) =>
    entry.meta.activityIds.includes(input.activityId),
  );
  if (exactByActivity) {
    return exactByActivity;
  }

  if (input.activity) {
    const predicateMatch = entries.find(
      (entry) => entry.meta.match?.(input.activity!) === true,
    );
    if (predicateMatch) {
      return predicateMatch;
    }
  }

  const resolvedEngineId = input.activity?.engineId ?? input.engineId;
  if (resolvedEngineId) {
    const byEngine = entries.find((entry) =>
      entry.meta.engineIds.includes(resolvedEngineId),
    );
    if (byEngine) {
      return byEngine;
    }
  }

  return null;
}

function extractDirSlug(globKey: string): string | null {
  const match = /^\.\/([^/]+)\//.exec(globKey);
  return match?.[1] ?? null;
}

const metaModules = import.meta.glob<{ readonly pageMeta: GamePageMeta }>(
  "./*/meta.ts",
  { eager: true },
);
const pageLoaders = import.meta.glob<{
  readonly default: ComponentType<GamePageProps>;
}>("./*/index.tsx");

const discoveredEntries: RegisteredGamePage[] = [];
for (const [metaPath, mod] of Object.entries(metaModules)) {
  const slug = extractDirSlug(metaPath);
  if (!slug || !mod?.pageMeta) {
    continue;
  }
  const loader = pageLoaders[`./${slug}/index.tsx`];
  if (!loader) {
    continue;
  }
  discoveredEntries.push({
    meta: mod.pageMeta,
    load: loader,
  });
}

discoveredEntries.sort((a, b) => a.meta.pageId.localeCompare(b.meta.pageId));

export const REGISTERED_GAME_PAGES: readonly RegisteredGamePage[] =
  discoveredEntries;

const lazyPageCache = new Map<
  string,
  LazyExoticComponent<ComponentType<GamePageProps>>
>();

export function getLazyGamePage(
  entry: RegisteredGamePage,
): LazyExoticComponent<ComponentType<GamePageProps>> {
  let cached = lazyPageCache.get(entry.meta.pageId);
  if (!cached) {
    cached = lazy(entry.load);
    lazyPageCache.set(entry.meta.pageId, cached);
  }
  return cached;
}
