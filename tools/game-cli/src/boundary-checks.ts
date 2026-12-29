import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";
import { z } from "@h5-games/contract";
import { pathExists, toPosixRelative } from "./fs-utils.js";
import type { LoadedEngineManifest } from "./manifest-loader.js";
import type { ValidationErrorCode, ValidationIssue } from "./types.js";

const FORBIDDEN_GAME_PACKAGES = [
  "@h5-games/shell",
  "@h5-games/host-bridge",
  "@h5-games/api",
] as const;

export const LEGACY_SKIN_KEYS: ReadonlySet<string> = new Set([
  "primaryColor",
  "themeSecondary",
  "buttonLabel",
]);

const LEGACY_SKIN_REPLACEMENT_HINT =
  "Use canonical skin tokens (themePrimary, accentColor, themeBgTop, themeBgBottom) or engine-specific slots.";

const GLOBAL_NETWORK_RECEIVERS: ReadonlySet<string> = new Set([
  "window",
  "globalThis",
  "self",
]);

function isForbiddenGamePackage(specifier: string): boolean {
  return FORBIDDEN_GAME_PACKAGES.some(
    (pkg) => specifier === pkg || specifier.startsWith(`${pkg}/`),
  );
}

async function collectTsFilesRecursive(dirPath: string): Promise<string[]> {
  if (!(await pathExists(dirPath))) {
    return [];
  }
  const results: string[] = [];
  const entries = await readdir(dirPath, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectTsFilesRecursive(fullPath)));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".d.ts")
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

function getLineNumber(sourceFile: ts.SourceFile, node: ts.Node): number {
  const { line } = sourceFile.getLineAndCharacterOfPosition(
    node.getStart(sourceFile),
  );
  return line + 1;
}

function isSkinExpression(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr)) {
    return /skin/i.test(expr.text);
  }
  if (ts.isPropertyAccessExpression(expr)) {
    return /skin/i.test(expr.name.text);
  }
  return false;
}

function inspectGameSourceFile(params: {
  readonly file: string;
  readonly sourceFile: ts.SourceFile;
  readonly errors: ValidationIssue<ValidationErrorCode>[];
}): void {
  const { file, sourceFile, errors } = params;

  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const specifier = node.moduleSpecifier.text;
      if (isForbiddenGamePackage(specifier)) {
        errors.push({
          code: "FORBIDDEN_GAME_IMPORT",
          file,
          path: `L${getLineNumber(sourceFile, node)}`,
          message: `Game packages must not import "${specifier}". Communicate via GameRuntimeContext.emit and ShellCommand from @h5-games/contract.`,
        });
      }
    }

    if (ts.isCallExpression(node)) {
      if (
        node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require")
      ) {
        const firstArg = node.arguments[0];
        if (firstArg !== undefined && ts.isStringLiteral(firstArg)) {
          if (isForbiddenGamePackage(firstArg.text)) {
            errors.push({
              code: "FORBIDDEN_GAME_IMPORT",
              file,
              path: `L${getLineNumber(sourceFile, node)}`,
              message: `Game packages must not import "${firstArg.text}". Communicate via GameRuntimeContext.emit and ShellCommand from @h5-games/contract.`,
            });
          }
        }
      }

      if (ts.isIdentifier(node.expression) && node.expression.text === "fetch") {
        errors.push({
          code: "FORBIDDEN_GAME_NETWORK",
          file,
          path: `L${getLineNumber(sourceFile, node)}`,
          message:
            "Game packages must not call fetch() directly. Emit GameEvent to @h5-games/shell instead.",
        });
      } else if (
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "fetch" &&
        ts.isIdentifier(node.expression.expression) &&
        GLOBAL_NETWORK_RECEIVERS.has(node.expression.expression.text)
      ) {
        errors.push({
          code: "FORBIDDEN_GAME_NETWORK",
          file,
          path: `L${getLineNumber(sourceFile, node)}`,
          message: `Game packages must not call ${node.expression.expression.text}.fetch() directly. Emit GameEvent to @h5-games/shell instead.`,
        });
      }
    }

    if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      (node.expression.text === "XMLHttpRequest" ||
        node.expression.text === "WebSocket")
    ) {
      errors.push({
        code: "FORBIDDEN_GAME_NETWORK",
        file,
        path: `L${getLineNumber(sourceFile, node)}`,
        message: `Game packages must not instantiate ${node.expression.text}. Emit GameEvent to @h5-games/shell instead.`,
      });
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
}

function inspectLegacySkinUsage(params: {
  readonly file: string;
  readonly sourceFile: ts.SourceFile;
  readonly errors: ValidationIssue<ValidationErrorCode>[];
}): void {
  const { file, sourceFile, errors } = params;

  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && node.text === "SLOT_ALIASES") {
      errors.push({
        code: "FORBIDDEN_LEGACY_SKIN_KEY",
        file,
        path: `L${getLineNumber(sourceFile, node)}`,
        message: `Legacy alias map SLOT_ALIASES is forbidden. ${LEGACY_SKIN_REPLACEMENT_HINT}`,
      });
    } else if (ts.isStringLiteral(node) && LEGACY_SKIN_KEYS.has(node.text)) {
      errors.push({
        code: "FORBIDDEN_LEGACY_SKIN_KEY",
        file,
        path: `L${getLineNumber(sourceFile, node)}`,
        message: `Legacy skin key "${node.text}" is forbidden. ${LEGACY_SKIN_REPLACEMENT_HINT}`,
      });
    } else if (
      ts.isPropertyAccessExpression(node) &&
      LEGACY_SKIN_KEYS.has(node.name.text) &&
      isSkinExpression(node.expression)
    ) {
      errors.push({
        code: "FORBIDDEN_LEGACY_SKIN_KEY",
        file,
        path: `L${getLineNumber(sourceFile, node)}`,
        message: `Legacy skin property ".${node.name.text}" is forbidden. ${LEGACY_SKIN_REPLACEMENT_HINT}`,
      });
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
}

const PlayerPackageJsonSchema = z.object({
  dependencies: z.record(z.string(), z.string()).optional(),
});

async function checkPlayerEngineWiring(params: {
  readonly root: string;
  readonly manifests: readonly LoadedEngineManifest[];
  readonly errors: ValidationIssue<ValidationErrorCode>[];
}): Promise<void> {
  const playerPkgPath = path.join(
    params.root,
    "apps",
    "h5-player",
    "package.json",
  );
  if (!(await pathExists(playerPkgPath))) {
    return;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(await readFile(playerPkgPath, "utf8"));
  } catch {
    return;
  }

  const parsedPkg = PlayerPackageJsonSchema.safeParse(parsedJson);
  if (!parsedPkg.success) {
    return;
  }

  const deps = parsedPkg.data.dependencies ?? {};
  const file = toPosixRelative(params.root, playerPkgPath);
  for (const loaded of params.manifests) {
    const expectedPkg = `@h5-games/game-${loaded.dirName}`;
    if (deps[expectedPkg] === undefined) {
      params.errors.push({
        code: "ENGINE_NOT_WIRED_IN_PLAYER",
        file,
        path: `dependencies.${expectedPkg}`,
        message: `Engine "${loaded.dirName}" is missing from apps/h5-player/package.json dependencies. Add "${expectedPkg}": "workspace:*" and run pnpm install.`,
      });
    }
  }
}

export async function runArchitectureBoundaryChecks(params: {
  readonly root: string;
  readonly manifests: readonly LoadedEngineManifest[];
}): Promise<readonly ValidationIssue<ValidationErrorCode>[]> {
  const errors: ValidationIssue<ValidationErrorCode>[] = [];

  for (const loaded of params.manifests) {
    const gameSrcDir = path.join(
      params.root,
      "packages",
      "games",
      loaded.dirName,
      "src",
    );
    const tsFiles = await collectTsFilesRecursive(gameSrcDir);
    for (const filePath of tsFiles) {
      const sourceText = await readFile(filePath, "utf8");
      const sourceFile = ts.createSourceFile(
        filePath,
        sourceText,
        ts.ScriptTarget.ES2022,
        false,
        filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
      const file = toPosixRelative(params.root, filePath);
      inspectGameSourceFile({ file, sourceFile, errors });
      inspectLegacySkinUsage({ file, sourceFile, errors });
    }
  }

  const extraSkinScanDirs = [
    path.join(params.root, "packages", "shell", "src"),
    path.join(params.root, "apps", "h5-player", "src"),
  ];
  for (const scanDir of extraSkinScanDirs) {
    const tsFiles = await collectTsFilesRecursive(scanDir);
    for (const filePath of tsFiles) {
      const sourceText = await readFile(filePath, "utf8");
      const sourceFile = ts.createSourceFile(
        filePath,
        sourceText,
        ts.ScriptTarget.ES2022,
        false,
        filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
      const file = toPosixRelative(params.root, filePath);
      inspectLegacySkinUsage({ file, sourceFile, errors });
    }
  }

  await checkPlayerEngineWiring({
    root: params.root,
    manifests: params.manifests,
    errors,
  });

  return errors;
}
