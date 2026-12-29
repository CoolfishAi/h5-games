import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import {
  ActivitySnapshotSchema,
  AssetUrlSchema,
  type ActivitySnapshot,
  type GameEngineManifest,
} from "@h5-games/contract";
import { pathExists, resolveRepoRoot, toPosixRelative } from "../fs-utils.js";
import {
  discoverEngineManifests,
  isValidHexColor,
  type LoadedEngineManifest,
} from "../manifest-loader.js";
import type {
  BundleAssetSize,
  ValidateOptions,
  ValidationBudgetReport,
  ValidationErrorCode,
  ValidationIssue,
  ValidationReport,
  ValidationWarningCode,
} from "../types.js";

const DEFAULT_MAX_JS_GZIP_KB = 150;

function validateManifestIntegrity(params: {
  readonly root: string;
  readonly manifests: readonly LoadedEngineManifest[];
}): {
  readonly manifestByEngineId: ReadonlyMap<string, GameEngineManifest>;
  readonly errors: readonly ValidationIssue<ValidationErrorCode>[];
} {
  const errors: ValidationIssue<ValidationErrorCode>[] = [];
  const manifestByEngineId = new Map<string, GameEngineManifest>();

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

    if (manifestByEngineId.has(manifest.engineId)) {
      errors.push({
        code: "DUPLICATE_ENGINE_ID",
        file,
        path: "engineId",
        message: `Duplicate engineId "${manifest.engineId}" across packages/games`,
      });
    } else {
      manifestByEngineId.set(manifest.engineId, manifest);
    }

    const seenSlotKeys = new Set<string>();
    for (let index = 0; index < manifest.skinSlots.length; index += 1) {
      const slot = manifest.skinSlots[index];
      if (!slot) {
        continue;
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

  return { manifestByEngineId, errors };
}

async function checkLocalAssetPath(params: {
  readonly root: string;
  readonly templateFilePath: string;
  readonly rawUrl: string;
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
      (await pathExists(publicCandidate)) || (await pathExists(rootCandidate))
    );
  }

  if (trimmed.startsWith("./")) {
    const relativeCandidate = path.resolve(
      path.dirname(params.templateFilePath),
      trimmed,
    );
    return pathExists(relativeCandidate);
  }

  return true;
}

async function validateSingleTemplate(params: {
  readonly root: string;
  readonly templateFilePath: string;
  readonly manifestByEngineId: ReadonlyMap<string, GameEngineManifest>;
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

  const manifest = params.manifestByEngineId.get(snapshot.engineId);
  if (manifest === undefined) {
    errors.push({
      code: "UNKNOWN_ENGINE_ID",
      file,
      path: "engineId",
      message: `Unknown engineId "${snapshot.engineId}": no matching manifest found in packages/games/`,
    });
    return { errors, warnings };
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
    if (!slotByKey.has(key)) {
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

async function checkBundleBudget(params: {
  readonly root: string;
  readonly maxJsGzipKb: number;
}): Promise<{
  readonly budget: ValidationBudgetReport;
  readonly errors: readonly ValidationIssue<ValidationErrorCode>[];
}> {
  const distAssetsDir = path.join(
    params.root,
    "apps",
    "h5-player",
    "dist",
    "assets",
  );
  const displayDir = toPosixRelative(params.root, distAssetsDir);

  if (!(await pathExists(distAssetsDir))) {
    return {
      budget: {
        checked: true,
        distAssetsDir: displayDir,
        maxJsGzipKb: params.maxJsGzipKb,
        totalGzipBytes: 0,
        totalGzipKb: 0,
        withinBudget: false,
        files: [],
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

  const entries = await readdir(distAssetsDir, { withFileTypes: true });
  const jsFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  if (jsFiles.length === 0) {
    return {
      budget: {
        checked: true,
        distAssetsDir: displayDir,
        maxJsGzipKb: params.maxJsGzipKb,
        totalGzipBytes: 0,
        totalGzipKb: 0,
        withinBudget: false,
        files: [],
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

  const files: BundleAssetSize[] = [];
  let totalGzipBytes = 0;

  for (const fileName of jsFiles) {
    const fullPath = path.join(distAssetsDir, fileName);
    const buffer = await readFile(fullPath);
    const gzipBytes = gzipSync(buffer).byteLength;
    totalGzipBytes += gzipBytes;
    files.push({
      file: toPosixRelative(params.root, fullPath),
      rawBytes: buffer.byteLength,
      gzipBytes,
      gzipKb: Number((gzipBytes / 1024).toFixed(2)),
    });
  }

  const totalGzipKb = Number((totalGzipBytes / 1024).toFixed(2));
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
      distAssetsDir: displayDir,
      maxJsGzipKb: params.maxJsGzipKb,
      totalGzipBytes,
      totalGzipKb,
      withinBudget,
      files,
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

  const templatesDir = path.join(root, "templates");
  let templatesChecked = 0;

  if (await pathExists(templatesDir)) {
    const entries = await readdir(templatesDir, { withFileTypes: true });
    const templateFiles = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => path.join(templatesDir, entry.name))
      .sort((a, b) => a.localeCompare(b));

    for (const templateFilePath of templateFiles) {
      templatesChecked += 1;
      const templateResult = await validateSingleTemplate({
        root,
        templateFilePath,
        manifestByEngineId: integrity.manifestByEngineId,
      });
      errors.push(...templateResult.errors);
      warnings.push(...templateResult.warnings);
    }
  }

  let budget: ValidationBudgetReport | null = null;
  if (options.checkBudget === true) {
    const maxJsGzipKb = options.maxJsGzipKb ?? DEFAULT_MAX_JS_GZIP_KB;
    const budgetResult = await checkBundleBudget({ root, maxJsGzipKb });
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
