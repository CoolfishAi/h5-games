import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import {
  ActivitySnapshotSchema,
  AssetUrlSchema,
  z,
  type ActivitySnapshot,
} from "@h5-games/contract";
import {
  LEGACY_SKIN_KEYS,
  runArchitectureBoundaryChecks,
} from "../boundary-checks.js";
import {
  mapWithConcurrency,
  pathExists,
  resolveRepoRoot,
  toPosixRelative,
} from "../fs-utils.js";
import {
  discoverEngineManifests,
  isValidHexColor,
  type LoadedEngineManifest,
} from "../manifest-loader.js";
import type {
  BundleAssetSize,
  EngineChunkBudget,
  ValidateOptions,
  ValidationBudgetReport,
  ValidationErrorCode,
  ValidationIssue,
  ValidationReport,
  ValidationWarningCode,
} from "../types.js";

const DEFAULT_MAX_JS_GZIP_KB = 150;
const DEFAULT_MAX_WORKBENCH_JS_GZIP_KB = 120;
const DEFAULT_MAX_STANDARD_ENGINE_GZIP_KB = 20;
const DEFAULT_MAX_HEAVY_ENGINE_GZIP_KB = 130;

const ViteManifestEntrySchema = z.object({
  file: z.string(),
  src: z.string().optional(),
  isEntry: z.boolean().optional(),
  isDynamicEntry: z.boolean().optional(),
  imports: z.array(z.string()).optional(),
  dynamicImports: z.array(z.string()).optional(),
  css: z.array(z.string()).optional(),
});

type ViteManifestEntry = z.infer<typeof ViteManifestEntrySchema>;
const ViteManifestSchema = z.record(z.string(), ViteManifestEntrySchema);

function roundKb(bytes: number): number {
  return Number((bytes / 1024).toFixed(2));
}

function validateManifestIntegrity(params: {
  readonly root: string;
  readonly manifests: readonly LoadedEngineManifest[];
}): {
  readonly loadedByEngineId: ReadonlyMap<string, LoadedEngineManifest>;
  readonly errors: readonly ValidationIssue<ValidationErrorCode>[];
} {
  const errors: ValidationIssue<ValidationErrorCode>[] = [];
  const loadedByEngineId = new Map<string, LoadedEngineManifest>();

  for (const loaded of params.manifests) {
    const file = toPosixRelative(params.root, loaded.manifestPath);
    const { manifest, dirName } = loaded;

    if (manifest.engineId !== dirName) {
      errors.push({
        code: "ENGINE_ID_DIR_MISMATCH",
        file,
        path: "engineId",
        message: `Manifest engineId "${manifest.engineId}" does not match directory name "${dirName}"`,
      });
    }

    if (loadedByEngineId.has(manifest.engineId)) {
      errors.push({
        code: "DUPLICATE_ENGINE_ID",
        file,
        path: "engineId",
        message: `Duplicate engineId "${manifest.engineId}" across packages/games`,
      });
    } else {
      loadedByEngineId.set(manifest.engineId, loaded);
    }

    const seenSlotKeys = new Set<string>();
    for (let index = 0; index < manifest.skinSlots.length; index += 1) {
      const slot = manifest.skinSlots[index];
      if (!slot) {
        continue;
      }

      if (LEGACY_SKIN_KEYS.has(slot.key)) {
        errors.push({
          code: "FORBIDDEN_LEGACY_SKIN_KEY",
          file,
          path: `skinSlots.${index}.key`,
          message: `Legacy skin slot key "${slot.key}" is forbidden. Use canonical skin tokens (themePrimary, accentColor, themeBgTop, themeBgBottom) or engine-specific slots.`,
        });
      }

      if (seenSlotKeys.has(slot.key)) {
        errors.push({
          code: "DUPLICATE_SKIN_SLOT_KEY",
          file,
          path: `skinSlots.${index}.key`,
          message: `Duplicate skinSlot key "${slot.key}" in engine "${manifest.engineId}"`,
        });
      } else {
        seenSlotKeys.add(slot.key);
      }

      if (slot.type === "color" && !isValidHexColor(slot.defaultValue)) {
        errors.push({
          code: "INVALID_SLOT_DEFAULT_COLOR",
          file,
          path: `skinSlots.${index}.defaultValue`,
          message: `Skin slot "${slot.key}" has invalid hex color defaultValue "${slot.defaultValue}"`,
        });
      }

      if (
        slot.type === "image" &&
        slot.defaultValue.trim().length > 0 &&
        !AssetUrlSchema.safeParse(slot.defaultValue).success
      ) {
        errors.push({
          code: "INVALID_SLOT_DEFAULT_ASSET_URL",
          file,
          path: `skinSlots.${index}.defaultValue`,
          message: `Skin slot "${slot.key}" has invalid asset URL defaultValue "${slot.defaultValue}"`,
        });
      }
    }
  }

  return { loadedByEngineId, errors };
}

function cachedPathExists(
  targetPath: string,
  cache: Map<string, Promise<boolean>>,
): Promise<boolean> {
  const existing = cache.get(targetPath);
  if (existing !== undefined) {
    return existing;
  }
  const pending = pathExists(targetPath);
  cache.set(targetPath, pending);
  return pending;
}

async function checkLocalAssetPath(params: {
  readonly root: string;
  readonly templateFilePath: string;
  readonly rawUrl: string;
  readonly assetExistsCache: Map<string, Promise<boolean>>;
}): Promise<boolean> {
  const trimmed = params.rawUrl.trim();
  if (trimmed.startsWith("/assets/")) {
    const publicCandidate = path.join(
      params.root,
      "apps",
      "h5-player",
      "public",
      trimmed.slice(1),
    );
    const rootCandidate = path.join(params.root, trimmed.slice(1));
    return (
      (await cachedPathExists(publicCandidate, params.assetExistsCache)) ||
      (await cachedPathExists(rootCandidate, params.assetExistsCache))
    );
  }

  if (trimmed.startsWith("./")) {
    const relativeCandidate = path.resolve(
      path.dirname(params.templateFilePath),
      trimmed,
    );
    return cachedPathExists(relativeCandidate, params.assetExistsCache);
  }

  return true;
}

async function validateSingleTemplate(params: {
  readonly root: string;
  readonly templateFilePath: string;
  readonly loadedByEngineId: ReadonlyMap<string, LoadedEngineManifest>;
  readonly assetExistsCache: Map<string, Promise<boolean>>;
}): Promise<{
  readonly errors: readonly ValidationIssue<ValidationErrorCode>[];
  readonly warnings: readonly ValidationIssue<ValidationWarningCode>[];
}> {
  const errors: ValidationIssue<ValidationErrorCode>[] = [];
  const warnings: ValidationIssue<ValidationWarningCode>[] = [];
  const file = toPosixRelative(params.root, params.templateFilePath);

  let parsedJson: unknown;
  try {
    const rawText = await readFile(params.templateFilePath, "utf8");
    parsedJson = JSON.parse(rawText);
  } catch (error) {
    errors.push({
      code: "TEMPLATE_JSON_INVALID",
      file,
      message: `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
    });
    return { errors, warnings };
  }

  const parsedSnapshot = ActivitySnapshotSchema.safeParse(parsedJson);
  if (!parsedSnapshot.success) {
    for (const issue of parsedSnapshot.error.issues) {
      errors.push({
        code: "TEMPLATE_SCHEMA_INVALID",
        file,
        path: issue.path.length > 0 ? issue.path.join(".") : undefined,
        message: issue.message,
      });
    }
    return { errors, warnings };
  }

  const snapshot: ActivitySnapshot = parsedSnapshot.data;

  if (Date.parse(snapshot.endsAt) <= Date.parse(snapshot.startsAt)) {
    errors.push({
      code: "INVALID_ACTIVITY_TIME_RANGE",
      file,
      path: "endsAt",
      message: `endsAt (${snapshot.endsAt}) must be strictly greater than startsAt (${snapshot.startsAt})`,
    });
  }

  const seenPrizeIds = new Set<string>();
  let totalWeight = 0;
  for (let index = 0; index < snapshot.prizes.length; index += 1) {
    const prize = snapshot.prizes[index];
    if (!prize) {
      continue;
    }
    totalWeight += prize.weight;
    if (seenPrizeIds.has(prize.prizeId)) {
      errors.push({
        code: "DUPLICATE_PRIZE_ID",
        file,
        path: `prizes.${index}.prizeId`,
        message: `Duplicate prizeId "${prize.prizeId}"`,
      });
    } else {
      seenPrizeIds.add(prize.prizeId);
    }
  }

  if (totalWeight <= 0) {
    errors.push({
      code: "ZERO_TOTAL_PRIZE_WEIGHT",
      file,
      path: "prizes",
      message: "Sum of prizes[].weight must be greater than 0",
    });
  }

  const loadedEngine = params.loadedByEngineId.get(snapshot.engineId);
  if (loadedEngine === undefined) {
    errors.push({
      code: "UNKNOWN_ENGINE_ID",
      file,
      path: "engineId",
      message: `Unknown engineId "${snapshot.engineId}": no matching manifest found in packages/games/`,
    });
    return { errors, warnings };
  }
  const { manifest, engineParamsSchema } = loadedEngine;

  if (engineParamsSchema !== undefined) {
    const parsedParams = engineParamsSchema.safeParse(snapshot.engineParams);
    if (!parsedParams.success) {
      const issues = parsedParams.error?.issues;
      if (issues && issues.length > 0) {
        for (const issue of issues) {
          const suffix =
            issue.path && issue.path.length > 0
              ? `.${issue.path.join(".")}`
              : "";
          errors.push({
            code: "INVALID_ENGINE_PARAMS",
            file,
            path: `engineParams${suffix}`,
            message:
              issue.message ??
              `Invalid engineParams for engine "${manifest.engineId}"`,
          });
        }
      } else {
        errors.push({
          code: "INVALID_ENGINE_PARAMS",
          file,
          path: "engineParams",
          message:
            parsedParams.error?.message ??
            `Invalid engineParams for engine "${manifest.engineId}"`,
        });
      }
    }
  }

  const slotByKey = new Map(manifest.skinSlots.map((slot) => [slot.key, slot]));

  for (const slot of manifest.skinSlots) {
    const rawValue = snapshot.skin[slot.key];
    const trimmed = rawValue !== undefined ? rawValue.trim() : "";

    if (slot.required && trimmed.length === 0) {
      errors.push({
        code: "MISSING_REQUIRED_SKIN_SLOT",
        file,
        path: `skin.${slot.key}`,
        message: `Required skin slot "${slot.key}" for engine "${manifest.engineId}" is missing or empty`,
      });
      continue;
    }

    if (trimmed.length === 0) {
      continue;
    }

    if (slot.type === "color" && !isValidHexColor(trimmed)) {
      errors.push({
        code: "INVALID_SKIN_COLOR",
        file,
        path: `skin.${slot.key}`,
        message: `Skin slot "${slot.key}" value "${trimmed}" is not a valid hex color`,
      });
    }

    if (slot.type === "image") {
      if (!AssetUrlSchema.safeParse(trimmed).success) {
        errors.push({
          code: "INVALID_SKIN_ASSET_URL",
          file,
          path: `skin.${slot.key}`,
          message: `Skin slot "${slot.key}" value "${trimmed}" is not a valid asset URL`,
        });
      } else if (trimmed.startsWith("/assets/") || trimmed.startsWith("./")) {
        const exists = await checkLocalAssetPath({
          root: params.root,
          templateFilePath: params.templateFilePath,
          rawUrl: trimmed,
          assetExistsCache: params.assetExistsCache,
        });
        if (!exists) {
          warnings.push({
            code: "LOCAL_ASSET_NOT_FOUND",
            file,
            path: `skin.${slot.key}`,
            message: `Local asset referenced by skin slot "${slot.key}" was not found on disk: "${trimmed}"`,
          });
        }
      }
    }
  }

  for (const key of Object.keys(snapshot.skin)) {
    if (LEGACY_SKIN_KEYS.has(key)) {
      errors.push({
        code: "FORBIDDEN_LEGACY_SKIN_KEY",
        file,
        path: `skin.${key}`,
        message: `Legacy skin key "${key}" is forbidden in templates. Use canonical skin tokens (themePrimary, accentColor, themeBgTop, themeBgBottom).`,
      });
    } else if (!slotByKey.has(key)) {
      warnings.push({
        code: "UNKNOWN_SKIN_KEY",
        file,
        path: `skin.${key}`,
        message: `Skin key "${key}" is not declared in engine "${manifest.engineId}" manifest.skinSlots`,
      });
    }
  }

  return { errors, warnings };
}

function collectStaticAssetGraph(
  manifest: Readonly<Record<string, ViteManifestEntry>>,
  entryKey: string,
): {
  readonly jsFiles: ReadonlySet<string>;
  readonly cssFiles: ReadonlySet<string>;
  readonly dynamicImports: ReadonlySet<string>;
  readonly missingNodes: readonly string[];
  readonly emptyFileNodes: readonly string[];
} {
  const jsFiles = new Set<string>();
  const cssFiles = new Set<string>();
  const dynamicImports = new Set<string>();
  const missingNodes: string[] = [];
  const emptyFileNodes: string[] = [];
  const visited = new Set<string>();
  const queue: string[] = [entryKey];

  while (queue.length > 0) {
    const key = queue.shift();
    if (key === undefined || visited.has(key)) {
      continue;
    }
    visited.add(key);
    const entry = manifest[key];
    if (entry === undefined) {
      missingNodes.push(key);
      continue;
    }
    const trimmedFile = entry.file.trim();
    if (trimmedFile.length === 0) {
      emptyFileNodes.push(key);
    } else if (trimmedFile.endsWith(".js")) {
      jsFiles.add(trimmedFile);
    } else if (trimmedFile.endsWith(".css")) {
      cssFiles.add(trimmedFile);
    }
    for (const css of entry.css ?? []) {
      cssFiles.add(css);
    }
    for (const dyn of entry.dynamicImports ?? []) {
      dynamicImports.add(dyn);
    }
    for (const imp of entry.imports ?? []) {
      if (!visited.has(imp)) {
        queue.push(imp);
      }
    }
  }

  return { jsFiles, cssFiles, dynamicImports, missingNodes, emptyFileNodes };
}

function collectReachableEngineDynamicKeys(
  manifest: Readonly<Record<string, ViteManifestEntry>>,
  entryKey: string,
): ReadonlySet<string> {
  const engineKeys = new Set<string>();
  const visited = new Set<string>();
  const queue: string[] = [entryKey];

  while (queue.length > 0) {
    const key = queue.shift();
    if (key === undefined || visited.has(key)) {
      continue;
    }
    visited.add(key);
    const entry = manifest[key];
    if (entry === undefined) {
      continue;
    }
    for (const imp of entry.imports ?? []) {
      if (!visited.has(imp)) {
        queue.push(imp);
      }
    }
    for (const dyn of entry.dynamicImports ?? []) {
      const sourcePath = manifest[dyn]?.src ?? dyn;
      if (/packages\/games\/([^/]+)\//.test(sourcePath)) {
        engineKeys.add(dyn);
      }
      if (!visited.has(dyn)) {
        queue.push(dyn);
      }
    }
  }

  return engineKeys;
}

async function measureAssetSizes(params: {
  readonly root: string;
  readonly distDir: string;
  readonly relativePaths: readonly string[];
}): Promise<{
  readonly files: readonly BundleAssetSize[];
  readonly totalGzipBytes: number;
}> {
  const sorted = [...new Set(params.relativePaths)].sort((a, b) =>
    a.localeCompare(b),
  );
  const files: BundleAssetSize[] = [];
  let totalGzipBytes = 0;

  for (const rel of sorted) {
    const fullPath = path.join(params.distDir, rel);
    const buffer = await readFile(fullPath);
    const gzipBytes = gzipSync(buffer).byteLength;
    totalGzipBytes += gzipBytes;
    files.push({
      file: toPosixRelative(params.root, fullPath),
      rawBytes: buffer.byteLength,
      gzipBytes,
      gzipKb: roundKb(gzipBytes),
    });
  }

  return { files, totalGzipBytes };
}

async function measureMaxTemplateJsonKb(root: string): Promise<number | null> {
  const templatesDir = path.join(root, "templates");
  if (!(await pathExists(templatesDir))) {
    return null;
  }
  const entries = await readdir(templatesDir, { withFileTypes: true });
  let maxBytes = 0;
  let found = false;
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) {
      continue;
    }
    found = true;
    const buffer = await readFile(path.join(templatesDir, entry.name));
    if (buffer.byteLength > maxBytes) {
      maxBytes = buffer.byteLength;
    }
  }
  return found ? roundKb(maxBytes) : null;
}

function extractEngineIdFromManifestKey(
  key: string,
  entry: ViteManifestEntry | undefined,
): string {
  const source = entry?.src ?? key;
  const match = source.match(/packages\/games\/([^/]+)\//);
  return match?.[1] ?? key;
}

async function checkBundleBudget(params: {
  readonly root: string;
  readonly maxJsGzipKb: number;
  readonly maxWorkbenchJsGzipKb: number;
  readonly maxStandardEngineGzipKb: number;
  readonly maxHeavyEngineGzipKb: number;
  readonly loadedByEngineId: ReadonlyMap<string, LoadedEngineManifest>;
}): Promise<{
  readonly budget: ValidationBudgetReport;
  readonly errors: readonly ValidationIssue<ValidationErrorCode>[];
}> {
  const distDir = path.join(params.root, "apps", "h5-player", "dist");
  const distAssetsDir = path.join(distDir, "assets");
  const viteManifestPath = path.join(distDir, ".vite", "manifest.json");
  const displayDir = toPosixRelative(params.root, distAssetsDir);
  const maxTemplateJsonKb = await measureMaxTemplateJsonKb(params.root);

  if (!(await pathExists(distAssetsDir))) {
    return {
      budget: {
        checked: true,
        mode: "assets-scan",
        distAssetsDir: displayDir,
        maxJsGzipKb: params.maxJsGzipKb,
        totalGzipBytes: 0,
        totalGzipKb: 0,
        entryCssGzipBytes: 0,
        entryCssGzipKb: 0,
        entryTotalGzipKb: 0,
        workbenchJsGzipKb: null,
        maxEngineChunkGzipKb: null,
        lazyEngines: [],
        maxTemplateJsonKb,
        withinBudget: false,
        files: [],
        cssFiles: [],
      },
      errors: [
        {
          code: "BUDGET_DIST_MISSING",
          file: displayDir,
          message: `Bundle dist directory not found at "${displayDir}". Run \`pnpm --filter @h5-games/h5-player build\` before --check-budget.`,
        },
      ],
    };
  }

  const workbenchHtmlPath = path.join(
    params.root,
    "apps",
    "h5-player",
    "workbench.html",
  );
  const hasWorkbenchSource = await pathExists(workbenchHtmlPath);

  if (await pathExists(viteManifestPath)) {
    let rawManifest: unknown;
    try {
      rawManifest = JSON.parse(await readFile(viteManifestPath, "utf8"));
    } catch {
      rawManifest = null;
    }
    const parsedManifest = ViteManifestSchema.safeParse(rawManifest);
    if (parsedManifest.success) {
      const manifest = parsedManifest.data;
      const entryKey =
        manifest["index.html"] !== undefined
          ? "index.html"
          : Object.entries(manifest).find(
              ([key, entry]) => entry.isEntry && key !== "workbench.html",
            )?.[0];

      if (entryKey === undefined) {
        return {
          budget: {
            checked: true,
            mode: "vite-manifest",
            distAssetsDir: displayDir,
            maxJsGzipKb: params.maxJsGzipKb,
            totalGzipBytes: 0,
            totalGzipKb: 0,
            entryCssGzipBytes: 0,
            entryCssGzipKb: 0,
            entryTotalGzipKb: 0,
            workbenchJsGzipKb: null,
            maxEngineChunkGzipKb: null,
            lazyEngines: [],
            maxTemplateJsonKb,
            withinBudget: false,
            files: [],
            cssFiles: [],
          },
          errors: [
            {
              code: "BUDGET_DIST_MISSING",
              file: toPosixRelative(params.root, viteManifestPath),
              path: "index.html",
              message:
                'C-end entry "index.html" is missing from Vite manifest.',
            },
          ],
        };
      }

      if (entryKey !== undefined) {
        const cEndGraph = collectStaticAssetGraph(manifest, entryKey);
        const manifestGraphErrors: ValidationIssue<ValidationErrorCode>[] = [];
        for (const missing of cEndGraph.missingNodes) {
          manifestGraphErrors.push({
            code: "BUDGET_DIST_MISSING",
            file: toPosixRelative(params.root, viteManifestPath),
            path: `index.html.imports.${missing}`,
            message: `C-end static graph references missing manifest entry "${missing}".`,
          });
        }
        for (const emptyNode of cEndGraph.emptyFileNodes) {
          manifestGraphErrors.push({
            code: "BUDGET_DIST_MISSING",
            file: toPosixRelative(params.root, viteManifestPath),
            path: `index.html.file.${emptyNode}`,
            message: `C-end static graph entry "${emptyNode}" has an empty file path.`,
          });
        }
        const jsMeasured = await measureAssetSizes({
          root: params.root,
          distDir,
          relativePaths: [...cEndGraph.jsFiles],
        });
        const cssMeasured = await measureAssetSizes({
          root: params.root,
          distDir,
          relativePaths: [...cEndGraph.cssFiles],
        });

        const lazyEngines: EngineChunkBudget[] = [];
        const engineChunkErrors: ValidationIssue<ValidationErrorCode>[] = [];
        const measuredEngineIds = new Set<string>();
        const reachableEngineKeys = collectReachableEngineDynamicKeys(
          manifest,
          entryKey,
        );

        for (const dynKey of reachableEngineKeys) {
          const entryRecord = manifest[dynKey];
          const engineId = extractEngineIdFromManifestKey(dynKey, entryRecord);
          if (entryRecord === undefined) {
            engineChunkErrors.push({
              code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
              file: toPosixRelative(params.root, viteManifestPath),
              path: `lazyEngines.${engineId}`,
              message: `Lazy engine chunk entry "${dynKey}" is referenced by the bundle graph but missing from Vite manifest.`,
            });
            continue;
          }
          if (!entryRecord.file.trim().endsWith(".js")) {
            engineChunkErrors.push({
              code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
              file: toPosixRelative(params.root, viteManifestPath),
              path: `lazyEngines.${engineId}`,
              message: `Lazy engine "${engineId}" manifest entry "${dynKey}" has invalid JS file "${entryRecord.file}".`,
            });
            continue;
          }
          const dynGraph = collectStaticAssetGraph(manifest, dynKey);
          if (
            dynGraph.missingNodes.length > 0 ||
            dynGraph.emptyFileNodes.length > 0
          ) {
            engineChunkErrors.push({
              code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
              file: toPosixRelative(params.root, viteManifestPath),
              path: `lazyEngines.${engineId}`,
              message: `Lazy engine "${engineId}" chunk graph has missing or empty manifest nodes (${[...dynGraph.missingNodes, ...dynGraph.emptyFileNodes].join(", ")}).`,
            });
            continue;
          }
          const incrementalJs = [...dynGraph.jsFiles].filter(
            (rel) => !cEndGraph.jsFiles.has(rel),
          );
          if (incrementalJs.length === 0) {
            engineChunkErrors.push({
              code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
              file: toPosixRelative(params.root, viteManifestPath),
              path: `lazyEngines.${engineId}`,
              message: `Lazy engine "${engineId}" has no isolated incremental JS chunk outside the C-end entry.`,
            });
            continue;
          }
          const measured = await measureAssetSizes({
            root: params.root,
            distDir,
            relativePaths: incrementalJs,
          });
          measuredEngineIds.add(engineId);
          const loadedManifest = params.loadedByEngineId.get(engineId);
          const tier = loadedManifest?.manifest.tier ?? "standard";
          const maxGzipKb =
            tier === "heavy"
              ? params.maxHeavyEngineGzipKb
              : params.maxStandardEngineGzipKb;
          const gzipKb = roundKb(measured.totalGzipBytes);
          const engineWithinBudget = gzipKb <= maxGzipKb;
          lazyEngines.push({
            engineId,
            tier,
            maxGzipKb,
            withinBudget: engineWithinBudget,
            gzipBytes: measured.totalGzipBytes,
            gzipKb,
            files: measured.files,
          });
          if (!engineWithinBudget) {
            engineChunkErrors.push({
              code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
              file: toPosixRelative(params.root, viteManifestPath),
              path: `lazyEngines.${engineId}`,
              message: `Lazy engine "${engineId}" (${tier} tier) incremental JS gzip size ${gzipKb} KB exceeds budget of ${maxGzipKb} KB`,
            });
          }
        }
        for (const engineId of params.loadedByEngineId.keys()) {
          if (!measuredEngineIds.has(engineId)) {
            engineChunkErrors.push({
              code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
              file: toPosixRelative(params.root, viteManifestPath),
              path: `lazyEngines.${engineId}`,
              message: `Engine "${engineId}" was not found in the C-end Vite manifest lazy chunk graph.`,
            });
          }
        }
        lazyEngines.sort((a, b) => a.engineId.localeCompare(b.engineId));

        let workbenchJsGzipKb: number | null = null;
        const workbenchErrors: ValidationIssue<ValidationErrorCode>[] = [];
        if (manifest["workbench.html"] !== undefined) {
          const wbGraph = collectStaticAssetGraph(manifest, "workbench.html");
          for (const missing of wbGraph.missingNodes) {
            manifestGraphErrors.push({
              code: "BUDGET_DIST_MISSING",
              file: toPosixRelative(params.root, viteManifestPath),
              path: `workbench.html.imports.${missing}`,
              message: `Workbench static graph references missing manifest entry "${missing}".`,
            });
          }
          for (const emptyNode of wbGraph.emptyFileNodes) {
            manifestGraphErrors.push({
              code: "BUDGET_DIST_MISSING",
              file: toPosixRelative(params.root, viteManifestPath),
              path: `workbench.html.file.${emptyNode}`,
              message: `Workbench static graph entry "${emptyNode}" has an empty file path.`,
            });
          }
          const wbMeasured = await measureAssetSizes({
            root: params.root,
            distDir,
            relativePaths: [...wbGraph.jsFiles],
          });
          workbenchJsGzipKb = roundKb(wbMeasured.totalGzipBytes);
          if (workbenchJsGzipKb > params.maxWorkbenchJsGzipKb) {
            workbenchErrors.push({
              code: "WORKBENCH_BUDGET_EXCEEDED",
              file: toPosixRelative(params.root, viteManifestPath),
              path: "workbench.html",
              message: `Workbench initial JS gzip size ${workbenchJsGzipKb} KB exceeds budget of ${params.maxWorkbenchJsGzipKb} KB`,
            });
          }
        } else if (hasWorkbenchSource) {
          workbenchErrors.push({
            code: "WORKBENCH_BUDGET_EXCEEDED",
            file: toPosixRelative(params.root, viteManifestPath),
            path: "workbench.html",
            message:
              'Workbench entry "workbench.html" is missing from Vite manifest.',
          });
        }

        const totalGzipKb = roundKb(jsMeasured.totalGzipBytes);
        const entryCssGzipKb = roundKb(cssMeasured.totalGzipBytes);
        const entryTotalGzipKb = roundKb(
          jsMeasured.totalGzipBytes + cssMeasured.totalGzipBytes,
        );
        const maxEngineChunkGzipKb =
          lazyEngines.length > 0
            ? Math.max(...lazyEngines.map((engine) => engine.gzipKb))
            : null;
        const cEndWithinBudget = totalGzipKb <= params.maxJsGzipKb;
        const errors: ValidationIssue<ValidationErrorCode>[] = [
          ...manifestGraphErrors,
          ...(cEndWithinBudget
            ? []
            : [
                {
                  code: "BUNDLE_BUDGET_EXCEEDED" as const,
                  file: toPosixRelative(params.root, viteManifestPath),
                  message: `C-end initial JS gzip size ${totalGzipKb} KB exceeds budget of ${params.maxJsGzipKb} KB`,
                },
              ]),
          ...workbenchErrors,
          ...engineChunkErrors,
        ];
        const withinBudget = errors.length === 0;

        return {
          budget: {
            checked: true,
            mode: "vite-manifest",
            distAssetsDir: displayDir,
            maxJsGzipKb: params.maxJsGzipKb,
            totalGzipBytes: jsMeasured.totalGzipBytes,
            totalGzipKb,
            entryCssGzipBytes: cssMeasured.totalGzipBytes,
            entryCssGzipKb,
            entryTotalGzipKb,
            workbenchJsGzipKb,
            maxEngineChunkGzipKb,
            lazyEngines,
            maxTemplateJsonKb,
            withinBudget,
            files: jsMeasured.files,
            cssFiles: cssMeasured.files,
          },
          errors,
        };
      }
    }
  }

  if (hasWorkbenchSource) {
    return {
      budget: {
        checked: true,
        mode: "assets-scan",
        distAssetsDir: displayDir,
        maxJsGzipKb: params.maxJsGzipKb,
        totalGzipBytes: 0,
        totalGzipKb: 0,
        entryCssGzipBytes: 0,
        entryCssGzipKb: 0,
        entryTotalGzipKb: 0,
        workbenchJsGzipKb: null,
        maxEngineChunkGzipKb: null,
        lazyEngines: [],
        maxTemplateJsonKb,
        withinBudget: false,
        files: [],
        cssFiles: [],
      },
      errors: [
        {
          code: "BUDGET_DIST_MISSING",
          file: toPosixRelative(params.root, viteManifestPath),
          message:
            'Valid Vite manifest ".vite/manifest.json" is required when apps/h5-player/workbench.html exists. Run `pnpm --filter @h5-games/h5-player build`.',
        },
      ],
    };
  }

  const entries = await readdir(distAssetsDir, { withFileTypes: true });
  const jsFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
    .map((entry) => `assets/${entry.name}`)
    .sort((a, b) => a.localeCompare(b));

  if (jsFiles.length === 0) {
    return {
      budget: {
        checked: true,
        mode: "assets-scan",
        distAssetsDir: displayDir,
        maxJsGzipKb: params.maxJsGzipKb,
        totalGzipBytes: 0,
        totalGzipKb: 0,
        entryCssGzipBytes: 0,
        entryCssGzipKb: 0,
        entryTotalGzipKb: 0,
        workbenchJsGzipKb: null,
        maxEngineChunkGzipKb: null,
        lazyEngines: [],
        maxTemplateJsonKb,
        withinBudget: false,
        files: [],
        cssFiles: [],
      },
      errors: [
        {
          code: "BUDGET_DIST_MISSING",
          file: displayDir,
          message: `No .js assets found in "${displayDir}". Run \`pnpm --filter @h5-games/h5-player build\` before --check-budget.`,
        },
      ],
    };
  }

  const measured = await measureAssetSizes({
    root: params.root,
    distDir,
    relativePaths: jsFiles,
  });

  const totalGzipKb = roundKb(measured.totalGzipBytes);
  const withinBudget = totalGzipKb <= params.maxJsGzipKb;
  const errors: ValidationIssue<ValidationErrorCode>[] = withinBudget
    ? []
    : [
        {
          code: "BUNDLE_BUDGET_EXCEEDED",
          file: displayDir,
          message: `Total JS gzip size ${totalGzipKb} KB exceeds budget of ${params.maxJsGzipKb} KB`,
        },
      ];

  return {
    budget: {
      checked: true,
      mode: "assets-scan",
      distAssetsDir: displayDir,
      maxJsGzipKb: params.maxJsGzipKb,
      totalGzipBytes: measured.totalGzipBytes,
      totalGzipKb,
      entryCssGzipBytes: 0,
      entryCssGzipKb: 0,
      entryTotalGzipKb: totalGzipKb,
      workbenchJsGzipKb: null,
      maxEngineChunkGzipKb: null,
      lazyEngines: [],
      maxTemplateJsonKb,
      withinBudget,
      files: measured.files,
      cssFiles: [],
    },
    errors,
  };
}

export async function runValidate(
  options: ValidateOptions = {},
): Promise<ValidationReport> {
  const root = resolveRepoRoot(options.root);
  const errors: ValidationIssue<ValidationErrorCode>[] = [];
  const warnings: ValidationIssue<ValidationWarningCode>[] = [];

  const discovery = await discoverEngineManifests(root);
  errors.push(...discovery.errors);

  const integrity = validateManifestIntegrity({
    root,
    manifests: discovery.manifests,
  });
  errors.push(...integrity.errors);

  const boundaryErrors = await runArchitectureBoundaryChecks({
    root,
    manifests: discovery.manifests,
  });
  errors.push(...boundaryErrors);

  const templatesDir = path.join(root, "templates");
  let templatesChecked = 0;

  if (await pathExists(templatesDir)) {
    const entries = await readdir(templatesDir, { withFileTypes: true });
    const templateFiles = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => path.join(templatesDir, entry.name))
      .sort((a, b) => a.localeCompare(b));

    const assetExistsCache = new Map<string, Promise<boolean>>();
    const templateResults = await mapWithConcurrency(
      templateFiles,
      16,
      (templateFilePath) =>
        validateSingleTemplate({
          root,
          templateFilePath,
          loadedByEngineId: integrity.loadedByEngineId,
          assetExistsCache,
        }),
    );
    templatesChecked = templateFiles.length;
    for (const templateResult of templateResults) {
      errors.push(...templateResult.errors);
      warnings.push(...templateResult.warnings);
    }
  }

  let budget: ValidationBudgetReport | null = null;
  if (options.checkBudget === true) {
    const maxJsGzipKb = options.maxJsGzipKb ?? DEFAULT_MAX_JS_GZIP_KB;
    const maxWorkbenchJsGzipKb =
      options.maxWorkbenchJsGzipKb ?? DEFAULT_MAX_WORKBENCH_JS_GZIP_KB;
    const maxStandardEngineGzipKb =
      options.maxStandardEngineGzipKb ?? DEFAULT_MAX_STANDARD_ENGINE_GZIP_KB;
    const maxHeavyEngineGzipKb =
      options.maxHeavyEngineGzipKb ?? DEFAULT_MAX_HEAVY_ENGINE_GZIP_KB;
    const budgetResult = await checkBundleBudget({
      root,
      maxJsGzipKb,
      maxWorkbenchJsGzipKb,
      maxStandardEngineGzipKb,
      maxHeavyEngineGzipKb,
      loadedByEngineId: integrity.loadedByEngineId,
    });
    budget = budgetResult.budget;
    errors.push(...budgetResult.errors);
  }

  const strictWarnings = options.strictWarnings === true;
  const ok = errors.length === 0 && (!strictWarnings || warnings.length === 0);

  return {
    ok,
    root,
    enginesChecked: discovery.manifests.length,
    templatesChecked,
    errors,
    warnings,
    budget,
  };
}
