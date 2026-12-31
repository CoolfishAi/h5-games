import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";
import { z, type GameEngineTier } from "@h5-games/contract";
import {
  mapWithConcurrency,
  pathExists,
  toPosixRelative,
} from "./fs-utils.js";
import type { LoadedEngineManifest } from "./manifest-loader.js";
import type { ValidationErrorCode, ValidationIssue } from "./types.js";

const FORBIDDEN_GAME_PACKAGES = [
  "@h5-games/shell",
  "@h5-games/host-bridge",
  "@h5-games/api",
] as const;

const STANDARD_ALLOWED_GAME_PACKAGES = [
  "@h5-games/contract",
  "@h5-games/canvas-kit",
  "@h5-games/dom-kit",
] as const;

const HEAVY_ONLY_GAME_PACKAGES = [
  "@h5-games/physics-2d",
  "pixi.js",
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

function matchesPackageList(
  specifier: string,
  packages: readonly string[],
): boolean {
  return packages.some(
    (pkg) => specifier === pkg || specifier.startsWith(`${pkg}/`),
  );
}

function isForbiddenGamePackage(specifier: string): boolean {
  return matchesPackageList(specifier, FORBIDDEN_GAME_PACKAGES);
}

function isRelativeImport(specifier: string): boolean {
  return (
    specifier.startsWith("./") ||
    specifier.startsWith("../") ||
    specifier === "." ||
    specifier === ".."
  );
}

const FORBIDDEN_PATH_PREFIXES = [
  "packages/shell/",
  "packages/host-bridge/",
  "apps/api/",
] as const;

function validateRelativeGameImport(params: {
  readonly specifier: string;
  readonly filePath: string;
  readonly gameSrcDir: string;
  readonly root: string;
  readonly file: string;
  readonly line: number;
  readonly errors: ValidationIssue<ValidationErrorCode>[];
}): void {
  const { specifier, filePath, gameSrcDir, root, file, line, errors } = params;
  const resolved = path.resolve(path.dirname(filePath), specifier);
  const relToSrc = path.relative(gameSrcDir, resolved);
  if (!relToSrc.startsWith("..") && !path.isAbsolute(relToSrc)) {
    return;
  }

  const relToRoot = toPosixRelative(root, resolved);
  const pointsToForbidden = FORBIDDEN_PATH_PREFIXES.some(
    (prefix) =>
      relToRoot === prefix.slice(0, -1) || relToRoot.startsWith(prefix),
  );
  if (pointsToForbidden) {
    errors.push({
      code: "FORBIDDEN_GAME_IMPORT",
      file,
      path: `L${line}`,
      message: `Relative import "${specifier}" escapes game src into forbidden layer "${relToRoot}". Communicate via GameRuntimeContext.emit and ShellCommand.`,
    });
    return;
  }
  errors.push({
    code: "UNAUTHORIZED_GAME_DEPENDENCY",
    file,
    path: `L${line}`,
    message: `Relative import "${specifier}" escapes game src directory ("${relToRoot}"). Import allowed workspace packages by package name instead.`,
  });
}

function validateGameImportSpecifier(params: {
  readonly specifier: string;
  readonly tier: GameEngineTier;
  readonly filePath: string;
  readonly gameSrcDir: string;
  readonly root: string;
  readonly file: string;
  readonly line: number;
  readonly errors: ValidationIssue<ValidationErrorCode>[];
}): void {
  const { specifier, tier, filePath, gameSrcDir, root, file, line, errors } =
    params;
  if (isRelativeImport(specifier)) {
    validateRelativeGameImport({
      specifier,
      filePath,
      gameSrcDir,
      root,
      file,
      line,
      errors,
    });
    return;
  }
  if (isForbiddenGamePackage(specifier)) {
    errors.push({
      code: "FORBIDDEN_GAME_IMPORT",
      file,
      path: `L${line}`,
      message: `Game packages must not import "${specifier}". Communicate via GameRuntimeContext.emit and ShellCommand from @h5-games/contract.`,
    });
    return;
  }
  if (matchesPackageList(specifier, STANDARD_ALLOWED_GAME_PACKAGES)) {
    return;
  }
  if (matchesPackageList(specifier, HEAVY_ONLY_GAME_PACKAGES)) {
    if (tier === "heavy") {
      return;
    }
    errors.push({
      code: "UNAUTHORIZED_GAME_DEPENDENCY",
      file,
      path: `L${line}`,
      message: `Dependency "${specifier}" is restricted to L3 heavy engines. Declare tier: "heavy" in src/manifest.ts or remove this import.`,
    });
    return;
  }
  errors.push({
    code: "UNAUTHORIZED_GAME_DEPENDENCY",
    file,
    path: `L${line}`,
    message: `Game packages may only import from ${STANDARD_ALLOWED_GAME_PACKAGES.join(", ")} (plus ${HEAVY_ONLY_GAME_PACKAGES.join(", ")} when tier is "heavy"). Found "${specifier}".`,
  });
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

function isPureResolveSkinCall(expr: ts.Expression): boolean {
  if (!ts.isCallExpression(expr)) {
    return false;
  }
  if (ts.isIdentifier(expr.expression)) {
    return /^resolve.*Skin$/i.test(expr.expression.text);
  }
  return false;
}

const DOM_RENDER_ASSIGN_PROPERTIES: ReadonlySet<string> = new Set([
  "cssText",
  "textContent",
  "innerText",
  "className",
  "src",
  "color",
  "background",
  "backgroundColor",
  "border",
  "borderColor",
  "fillStyle",
  "strokeStyle",
]);

function isDomVisualPropertyWrite(prop: ts.PropertyAccessExpression): boolean {
  if (DOM_RENDER_ASSIGN_PROPERTIES.has(prop.name.text)) {
    return true;
  }
  return (
    ts.isPropertyAccessExpression(prop.expression) &&
    prop.expression.name.text === "style"
  );
}

const NON_VISUAL_RECEIVERS: ReadonlySet<string> = new Set([
  "Object",
  "Array",
  "JSON",
  "Math",
  "Number",
  "String",
  "Boolean",
  "Date",
  "Map",
  "Set",
  "Symbol",
  "Reflect",
  "Promise",
  "console",
]);

const VISUAL_CALL_PATTERN =
  /^(?:render|paint|draw|redraw|sync|refresh|update|apply.*skin|bind.*skin|load(?:skin|sprite|image|asset|foil|koi)|set(?:property|attribute|style|theme|src))/i;

function isVisualRenderCall(call: ts.CallExpression): boolean {
  if (isPureResolveSkinCall(call)) {
    return false;
  }
  if (ts.isIdentifier(call.expression)) {
    return VISUAL_CALL_PATTERN.test(call.expression.text);
  }
  if (ts.isPropertyAccessExpression(call.expression)) {
    if (
      ts.isIdentifier(call.expression.expression) &&
      NON_VISUAL_RECEIVERS.has(call.expression.expression.text)
    ) {
      return false;
    }
    return VISUAL_CALL_PATTERN.test(call.expression.name.text);
  }
  return false;
}

function hasEffectiveSkinEffect(body: ts.ConciseBody): boolean {
  if (ts.isBlock(body) && body.statements.length === 0) {
    return false;
  }

  let hasSideEffect = false;
  const scan = (node: ts.Node): void => {
    if (hasSideEffect) {
      return;
    }
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      isDomVisualPropertyWrite(node.left)
    ) {
      hasSideEffect = true;
      return;
    }
    if (ts.isCallExpression(node) && isVisualRenderCall(node)) {
      hasSideEffect = true;
      return;
    }
    ts.forEachChild(node, scan);
  };
  scan(body);
  return hasSideEffect;
}

function inspectApplySkinBehavior(params: {
  readonly file: string;
  readonly sourceFile: ts.SourceFile;
  readonly errors: ValidationIssue<ValidationErrorCode>[];
}): void {
  const { file, sourceFile, errors } = params;

  const visit = (node: ts.Node): void => {
    if (
      ts.isMethodDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "applySkin" &&
      node.body !== undefined
    ) {
      if (!hasEffectiveSkinEffect(node.body)) {
        errors.push({
          code: "NOOP_APPLY_SKIN",
          file,
          path: `L${getLineNumber(sourceFile, node)}`,
          message:
            "applySkin() must update runtime skin state and re-render DOM/canvas visuals instead of being a no-op.",
        });
      }
    } else if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "applySkin" &&
      (ts.isArrowFunction(node.initializer) ||
        ts.isFunctionExpression(node.initializer))
    ) {
      if (!hasEffectiveSkinEffect(node.initializer.body)) {
        errors.push({
          code: "NOOP_APPLY_SKIN",
          file,
          path: `L${getLineNumber(sourceFile, node)}`,
          message:
            "applySkin() must update runtime skin state and re-render DOM/canvas visuals instead of being a no-op.",
        });
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
}

function inspectGameSourceFile(params: {
  readonly file: string;
  readonly filePath: string;
  readonly gameSrcDir: string;
  readonly root: string;
  readonly tier: GameEngineTier;
  readonly sourceFile: ts.SourceFile;
  readonly errors: ValidationIssue<ValidationErrorCode>[];
}): void {
  const { file, filePath, gameSrcDir, root, tier, sourceFile, errors } = params;

  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      validateGameImportSpecifier({
        specifier: node.moduleSpecifier.text,
        tier,
        filePath,
        gameSrcDir,
        root,
        file,
        line: getLineNumber(sourceFile, node),
        errors,
      });
    }

    if (ts.isCallExpression(node)) {
      if (
        node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require")
      ) {
        const firstArg = node.arguments[0];
        if (
          firstArg !== undefined &&
          (ts.isStringLiteral(firstArg) ||
            ts.isNoSubstitutionTemplateLiteral(firstArg))
        ) {
          validateGameImportSpecifier({
            specifier: firstArg.text,
            tier,
            filePath,
            gameSrcDir,
            root,
            file,
            line: getLineNumber(sourceFile, node),
            errors,
          });
        } else {
          errors.push({
            code: "UNAUTHORIZED_GAME_DEPENDENCY",
            file,
            path: `L${getLineNumber(sourceFile, node)}`,
            message:
              "Dynamic import/require in game packages must use a static string literal from the allowed dependency list.",
          });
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

  const gameFileBatches = await mapWithConcurrency(
    params.manifests,
    16,
    async (loaded) => {
      const tier: GameEngineTier = loaded.manifest.tier ?? "standard";
      const gameSrcDir = path.join(
        params.root,
        "packages",
        "games",
        loaded.dirName,
        "src",
      );
      const tsFiles = await collectTsFilesRecursive(gameSrcDir);
      return { tier, gameSrcDir, tsFiles };
    },
  );

  interface GameSourceTask {
    readonly tier: GameEngineTier;
    readonly gameSrcDir: string;
    readonly filePath: string;
  }

  const gameTasks: GameSourceTask[] = [];
  for (const batch of gameFileBatches) {
    for (const filePath of batch.tsFiles) {
      gameTasks.push({
        tier: batch.tier,
        gameSrcDir: batch.gameSrcDir,
        filePath,
      });
    }
  }

  const loadedGameSources = await mapWithConcurrency(
    gameTasks,
    24,
    async (task) => ({
      ...task,
      sourceText: await readFile(task.filePath, "utf8"),
    }),
  );

  for (const item of loadedGameSources) {
    const sourceFile = ts.createSourceFile(
      item.filePath,
      item.sourceText,
      ts.ScriptTarget.ES2022,
      false,
      item.filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const file = toPosixRelative(params.root, item.filePath);
    inspectGameSourceFile({
      file,
      filePath: item.filePath,
      gameSrcDir: item.gameSrcDir,
      root: params.root,
      tier: item.tier,
      sourceFile,
      errors,
    });
    inspectLegacySkinUsage({ file, sourceFile, errors });
    inspectApplySkinBehavior({ file, sourceFile, errors });
  }

  const extraSkinScanDirs = [
    path.join(params.root, "packages", "shell", "src"),
    path.join(params.root, "apps", "h5-player", "src"),
  ];
  const extraFileBatches = await mapWithConcurrency(
    extraSkinScanDirs,
    extraSkinScanDirs.length,
    (scanDir) => collectTsFilesRecursive(scanDir),
  );
  const extraFiles = extraFileBatches.flat();
  const loadedExtraSources = await mapWithConcurrency(
    extraFiles,
    24,
    async (filePath) => ({
      filePath,
      sourceText: await readFile(filePath, "utf8"),
    }),
  );
  for (const item of loadedExtraSources) {
    const sourceFile = ts.createSourceFile(
      item.filePath,
      item.sourceText,
      ts.ScriptTarget.ES2022,
      false,
      item.filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const file = toPosixRelative(params.root, item.filePath);
    inspectLegacySkinUsage({ file, sourceFile, errors });
  }

  await checkPlayerEngineWiring({
    root: params.root,
    manifests: params.manifests,
    errors,
  });

  return errors;
}
