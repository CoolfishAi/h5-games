import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";
import * as zodModule from "zod";
import * as contractModule from "@h5-games/contract";
import {
  GameEngineManifestSchema,
  type GameEngineManifest,
} from "@h5-games/contract";
import {
  isEnoentError,
  mapWithConcurrency,
  pathExists,
  toPosixRelative,
} from "./fs-utils.js";
import type { ValidationErrorCode, ValidationIssue } from "./types.js";

export const HEX_COLOR_PATTERN =
  /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_PATTERN.test(value.trim());
}

export interface EngineParamsIssueLike {
  readonly path?: readonly (string | number)[];
  readonly message?: string;
}

export interface EngineParamsSafeParseFailure {
  readonly success: false;
  readonly error?: {
    readonly issues?: readonly EngineParamsIssueLike[];
    readonly message?: string;
  };
}

export type EngineParamsSafeParseResult =
  | { readonly success: true; readonly data: unknown }
  | EngineParamsSafeParseFailure;

export interface EngineParamsSchemaLike {
  safeParse(input: unknown): EngineParamsSafeParseResult;
}

export interface LoadedEngineManifest {
  readonly dirName: string;
  readonly manifestPath: string;
  readonly manifest: GameEngineManifest;
  readonly engineParamsSchema?: EngineParamsSchemaLike;
}

export interface ManifestLoadSuccess {
  readonly ok: true;
  readonly loaded: LoadedEngineManifest;
}

export interface ManifestLoadFailure {
  readonly ok: false;
  readonly issues: readonly ValidationIssue<ValidationErrorCode>[];
}

export type ManifestLoadResult = ManifestLoadSuccess | ManifestLoadFailure;

export interface EngineDiscoveryResult {
  readonly manifests: readonly LoadedEngineManifest[];
  readonly errors: readonly ValidationIssue<ValidationErrorCode>[];
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (
    isPlainRecord(error) &&
    typeof error.message === "string" &&
    error.message.length > 0
  ) {
    return error.message;
  }
  return String(error);
}

function extractZodIssues(error: unknown): readonly zodModule.ZodIssue[] | null {
  if (error instanceof zodModule.ZodError) {
    return error.issues;
  }
  if (
    isPlainRecord(error) &&
    error.name === "ZodError" &&
    Array.isArray(error.issues)
  ) {
    const parsed = zodModule
      .array(
        zodModule.object({
          path: zodModule.array(zodModule.union([zodModule.string(), zodModule.number()])),
          message: zodModule.string(),
        }),
      )
      .safeParse(error.issues);
    if (parsed.success) {
      return parsed.data.map((issue) => ({
        code: zodModule.ZodIssueCode.custom,
        path: issue.path,
        message: issue.message,
      }));
    }
  }
  return null;
}

function resolveRelativeTsPath(baseDir: string, specifier: string): string | null {
  const rawTarget = path.resolve(baseDir, specifier);
  const candidates: string[] = [];

  if (rawTarget.endsWith(".js") || rawTarget.endsWith(".mjs")) {
    const stem = rawTarget.replace(/\.(?:m?js)$/, "");
    candidates.push(`${stem}.ts`, `${stem}.tsx`, rawTarget);
  } else if (rawTarget.endsWith(".ts") || rawTarget.endsWith(".tsx")) {
    candidates.push(rawTarget);
  } else {
    candidates.push(
      `${rawTarget}.ts`,
      `${rawTarget}.tsx`,
      `${rawTarget}.js`,
      path.join(rawTarget, "index.ts"),
      path.join(rawTarget, "index.js"),
    );
  }

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

interface ModuleEvalResult {
  readonly ok: true;
  readonly exports: Record<string, unknown>;
}

interface ModuleEvalFailure {
  readonly ok: false;
  readonly code: "MANIFEST_SYNTAX_ERROR" | "MANIFEST_LOAD_ERROR" | "MANIFEST_SCHEMA_INVALID";
  readonly issues: readonly { readonly path?: string; readonly message: string }[];
}

function evaluateTypeScriptFileSync(
  filePath: string,
  sourceText: string,
  cache: Map<string, Record<string, unknown>>,
): ModuleEvalResult | ModuleEvalFailure {
  const normalizedPath = path.resolve(filePath);
  const cached = cache.get(normalizedPath);
  if (cached !== undefined) {
    return { ok: true, exports: cached };
  }

  const transpiled = ts.transpileModule(sourceText, {
    fileName: normalizedPath,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      isolatedModules: true,
    },
  });

  const syntaxErrors = (transpiled.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  );
  if (syntaxErrors.length > 0) {
    return {
      ok: false,
      code: "MANIFEST_SYNTAX_ERROR",
      issues: syntaxErrors.map((diagnostic) => ({
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
      })),
    };
  }

  const moduleBox: { exports: Record<string, unknown> } = { exports: {} };
  cache.set(normalizedPath, moduleBox.exports);

  const nodeRequire = createRequire(normalizedPath);
  const localDir = path.dirname(normalizedPath);

  const localRequire = (specifier: string): unknown => {
    if (specifier === "@h5-games/contract") {
      return contractModule;
    }
    if (specifier === "zod") {
      return zodModule;
    }
    if (specifier.startsWith(".")) {
      const resolved = resolveRelativeTsPath(localDir, specifier);
      if (resolved === null) {
        throw new Error(`Cannot resolve relative module "${specifier}" from ${normalizedPath}`);
      }
      if (resolved.endsWith(".ts") || resolved.endsWith(".tsx")) {
        const nestedSource = ts.sys.readFile(resolved);
        if (nestedSource === undefined) {
          throw new Error(`Unable to read module file "${resolved}"`);
        }
        const nestedResult = evaluateTypeScriptFileSync(
          resolved,
          nestedSource,
          cache,
        );
        if (!nestedResult.ok) {
          const first = nestedResult.issues[0];
          throw new Error(first ? first.message : `Failed to load "${resolved}"`);
        }
        return nestedResult.exports;
      }
      return nodeRequire(resolved);
    }
    return nodeRequire(specifier);
  };

  try {
    const script = new vm.Script(transpiled.outputText, {
      filename: normalizedPath,
    });
    script.runInNewContext({
      module: moduleBox,
      exports: moduleBox.exports,
      require: localRequire,
      __filename: normalizedPath,
      __dirname: localDir,
      Buffer,
      URL,
      URLSearchParams,
      TextEncoder,
      TextDecoder,
      encodeURIComponent,
      decodeURIComponent,
    });
  } catch (error) {
    cache.delete(normalizedPath);
    const zodIssues = extractZodIssues(error);
    if (zodIssues !== null) {
      return {
        ok: false,
        code: "MANIFEST_SCHEMA_INVALID",
        issues: zodIssues.map((issue) => ({
          path: issue.path.length > 0 ? issue.path.join(".") : undefined,
          message: issue.message,
        })),
      };
    }
    return {
      ok: false,
      code: "MANIFEST_LOAD_ERROR",
      issues: [{ message: extractErrorMessage(error) }],
    };
  }

  const finalExports = isPlainRecord(moduleBox.exports) ? moduleBox.exports : {};
  cache.set(normalizedPath, finalExports);
  return { ok: true, exports: finalExports };
}

function isEngineParamsSchema(value: unknown): value is EngineParamsSchemaLike {
  return isPlainRecord(value) && typeof value.safeParse === "function";
}

function findEngineParamsSchema(
  moduleExports: Record<string, unknown>,
): EngineParamsSchemaLike | undefined {
  if (isEngineParamsSchema(moduleExports.engineParamsSchema)) {
    return moduleExports.engineParamsSchema;
  }
  for (const [key, value] of Object.entries(moduleExports)) {
    if (/engineParamsSchema$/i.test(key) && isEngineParamsSchema(value)) {
      return value;
    }
  }
  return undefined;
}

function findManifestCandidate(
  moduleExports: Record<string, unknown>,
): { readonly found: true; readonly value: unknown } | { readonly found: false } {
  const entries = Object.entries(moduleExports);

  for (const [, value] of entries) {
    if (isPlainRecord(value) && "engineId" in value && "skinSlots" in value) {
      return { found: true, value };
    }
  }

  for (const [key, value] of entries) {
    if (
      (key === "default" || /manifest$/i.test(key)) &&
      isPlainRecord(value)
    ) {
      return { found: true, value };
    }
  }

  return { found: false };
}

export async function loadManifestFromFile(params: {
  readonly root: string;
  readonly dirName: string;
  readonly manifestPath: string;
}): Promise<ManifestLoadResult> {
  const displayFile = toPosixRelative(params.root, params.manifestPath);

  let sourceText: string;
  try {
    sourceText = await readFile(params.manifestPath, "utf8");
  } catch (error) {
    if (isEnoentError(error)) {
      return {
        ok: false,
        issues: [
          {
            code: "MANIFEST_MISSING",
            file: displayFile,
            message: `Engine directory "${params.dirName}" is missing src/manifest.ts`,
          },
        ],
      };
    }
    return {
      ok: false,
      issues: [
        {
          code: "MANIFEST_LOAD_ERROR",
          file: displayFile,
          message: `Unable to read manifest file: ${extractErrorMessage(error)}`,
        },
      ],
    };
  }

  const evaluated = evaluateTypeScriptFileSync(
    params.manifestPath,
    sourceText,
    new Map(),
  );
  if (!evaluated.ok) {
    return {
      ok: false,
      issues: evaluated.issues.map((issue) => ({
        code: evaluated.code,
        file: displayFile,
        path: issue.path,
        message: issue.message,
      })),
    };
  }

  const candidate = findManifestCandidate(evaluated.exports);
  if (!candidate.found) {
    return {
      ok: false,
      issues: [
        {
          code: "MANIFEST_EXPORT_MISSING",
          file: displayFile,
          message:
            "No exported GameEngineManifest object found (expected an export with engineId and skinSlots)",
        },
      ],
    };
  }

  const parsed = GameEngineManifestSchema.safeParse(candidate.value);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        code: "MANIFEST_SCHEMA_INVALID",
        file: displayFile,
        path: issue.path.length > 0 ? issue.path.join(".") : undefined,
        message: issue.message,
      })),
    };
  }

  const engineParamsSchema = findEngineParamsSchema(evaluated.exports);

  return {
    ok: true,
    loaded: {
      dirName: params.dirName,
      manifestPath: params.manifestPath,
      manifest: parsed.data,
      ...(engineParamsSchema !== undefined ? { engineParamsSchema } : {}),
    },
  };
}

export async function loadEngineManifestById(params: {
  readonly root: string;
  readonly engineId: string;
}): Promise<ManifestLoadResult> {
  const manifestPath = path.join(
    params.root,
    "packages",
    "games",
    params.engineId,
    "src",
    "manifest.ts",
  );
  return loadManifestFromFile({
    root: params.root,
    dirName: params.engineId,
    manifestPath,
  });
}

export async function discoverEngineManifests(
  root: string,
): Promise<EngineDiscoveryResult> {
  const gamesDir = path.join(root, "packages", "games");
  if (!(await pathExists(gamesDir))) {
    return { manifests: [], errors: [] };
  }

  const entries = await readdir(gamesDir, { withFileTypes: true });
  const gameDirs = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const loadedResults = await mapWithConcurrency(
    gameDirs,
    16,
    (dirName) =>
      loadManifestFromFile({
        root,
        dirName,
        manifestPath: path.join(gamesDir, dirName, "src", "manifest.ts"),
      }),
  );

  const manifests: LoadedEngineManifest[] = [];
  const errors: ValidationIssue<ValidationErrorCode>[] = [];

  for (const result of loadedResults) {
    if (result.ok) {
      manifests.push(result.loaded);
    } else {
      errors.push(...result.issues);
    }
  }

  return { manifests, errors };
}
