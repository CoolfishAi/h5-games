import { mkdtempSync, rmSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";
import * as contractPkg from "@h5-games/contract";
import type { GameEvent, GameModule } from "@h5-games/contract";
import { ActivitySnapshotSchema } from "@h5-games/contract";
import { runCli } from "../src/cli.js";
import {
  runNewGame,
  runNewTemplate,
  runValidate,
  type ValidationReport,
} from "../src/index.js";

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const MONOREPO_ROOT = path.resolve(THIS_DIR, "../../..");

const tempDirs: string[] = [];

function createTempWorkspace(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "h5-games-cli-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

const SHARED_TYPECHECK_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  strict: true,
  noUncheckedIndexedAccess: true,
  isolatedModules: true,
  skipLibCheck: true,
  noEmit: true,
  baseUrl: MONOREPO_ROOT,
  paths: {
    "@h5-games/contract": ["packages/contract/src/index.ts"],
    "@h5-games/canvas-kit": ["packages/canvas-kit/src/index.ts"],
    "@h5-games/dom-kit": ["packages/dom-kit/src/index.ts"],
    "@h5-games/physics-2d": ["packages/physics-2d/src/index.ts"],
    zod: ["packages/contract/node_modules/zod/index.d.ts"],
  },
};

const sharedSourceFileCache = new Map<string, ts.SourceFile>();

function normalizeComparePath(filePath: string): string {
  const resolved = path.resolve(filePath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function typecheckGeneratedGameFiles(gameDir: string): readonly string[] {
  const entryFiles = [
    path.join(gameDir, "src", "manifest.ts"),
    path.join(gameDir, "src", "index.ts"),
  ];

  const normalizedGameDirPrefix = `${normalizeComparePath(gameDir)}${path.sep}`;
  const baseHost = ts.createCompilerHost(SHARED_TYPECHECK_OPTIONS);
  const originalGetSourceFile = baseHost.getSourceFile.bind(baseHost);
  baseHost.getSourceFile = (
    fileName,
    languageVersionOrOptions,
    onError,
    shouldCreateNewSourceFile,
  ) => {
    const normalized = normalizeComparePath(fileName);
    if (normalized.startsWith(normalizedGameDirPrefix)) {
      return originalGetSourceFile(
        fileName,
        languageVersionOrOptions,
        onError,
        true,
      );
    }
    const cached = sharedSourceFileCache.get(normalized);
    if (cached !== undefined && shouldCreateNewSourceFile !== true) {
      return cached;
    }
    const parsed = originalGetSourceFile(
      fileName,
      languageVersionOrOptions,
      onError,
      shouldCreateNewSourceFile,
    );
    if (parsed !== undefined) {
      sharedSourceFileCache.set(normalized, parsed);
    }
    return parsed;
  };

  const program = ts.createProgram(
    entryFiles,
    SHARED_TYPECHECK_OPTIONS,
    baseHost,
  );
  const diagnostics = ts
    .getPreEmitDiagnostics(program)
    .filter((diagnostic) => {
      if (!diagnostic.file) {
        return true;
      }
      return normalizeComparePath(diagnostic.file.fileName).startsWith(
        normalizedGameDirPrefix,
      );
    });

  return diagnostics.map((diagnostic) => {
    const message = ts.flattenDiagnosticMessageText(
      diagnostic.messageText,
      "\n",
    );
    if (!diagnostic.file || diagnostic.start === undefined) {
      return message;
    }
    const { line, character } =
      diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
    return `${path.basename(diagnostic.file.fileName)}:${line + 1}:${character + 1} ${message}`;
  });
}

describe("new-game command", () => {
  it("generates a strict-TS DOM lottery package and guards against accidental overwrite without --force", async () => {
    const root = createTempWorkspace();

    const first = await runNewGame({
      id: "lucky-card",
      name: "幸运翻牌",
      mode: "lottery",
      renderer: "dom",
      root,
    });

    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }

    expect(first.packageName).toBe("@h5-games/game-lucky-card");
    expect(first.files).toEqual([
      "packages/games/lucky-card/package.json",
      "packages/games/lucky-card/tsconfig.json",
      "packages/games/lucky-card/src/manifest.ts",
      "packages/games/lucky-card/src/index.ts",
      "packages/games/lucky-card/test/lucky-card.test.ts",
    ]);
    expect(first.nextSteps.some((step) => step.includes("apps/h5-player"))).toBe(
      true,
    );

    const pkgRaw = await readFile(
      path.join(first.targetDir, "package.json"),
      "utf8",
    );
    const pkg = JSON.parse(pkgRaw);
    expect(pkg.name).toBe("@h5-games/game-lucky-card");
    expect(pkg.type).toBe("module");
    expect(pkg.exports["."].default).toBe("./src/index.ts");
    expect(pkg.dependencies["@h5-games/contract"]).toBe("workspace:*");
    expect(pkg.dependencies["@h5-games/dom-kit"]).toBe("workspace:*");
    expect(pkg.dependencies["@h5-games/canvas-kit"]).toBeUndefined();

    const manifestSource = await readFile(
      path.join(first.targetDir, "src", "manifest.ts"),
      "utf8",
    );
    const indexSource = await readFile(
      path.join(first.targetDir, "src", "index.ts"),
      "utf8",
    );
    expect(manifestSource).not.toMatch(/\bas\s+/);
    expect(indexSource).not.toMatch(/\bas\s+/);
    expect(indexSource).not.toMatch(/:\s*any\b/);

    expect(typecheckGeneratedGameFiles(first.targetDir)).toEqual([]);

    // Running twice without --force must fail and NOT overwrite existing files
    const sentinelPath = path.join(first.targetDir, "src", "manifest.ts");
    await writeFile(sentinelPath, `${manifestSource}\n// sentinel\n`, "utf8");

    const duplicate = await runNewGame({
      id: "lucky-card",
      name: "覆盖测试",
      mode: "score",
      renderer: "dom",
      root,
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.code).toBe("TARGET_EXISTS");
    }
    const preserved = await readFile(sentinelPath, "utf8");
    expect(preserved).toContain("// sentinel");

    // Passing --force overwrites cleanly
    const forced = await runNewGame({
      id: "lucky-card",
      name: "翻牌升级版",
      mode: "score",
      renderer: "dom",
      root,
      force: true,
    });
    expect(forced.ok).toBe(true);
    const overwritten = await readFile(sentinelPath, "utf8");
    expect(overwritten).not.toContain("// sentinel");
    expect(overwritten).toContain("翻牌升级版");
    expect(typecheckGeneratedGameFiles(first.targetDir)).toEqual([]);
  }, 60_000);

  it("generates a strict-TS Canvas2D score package wired with @h5-games/canvas-kit", async () => {
    const root = createTempWorkspace();

    const result = await runNewGame({
      id: "meteor-dash",
      name: "流星冲刺",
      mode: "score",
      renderer: "canvas2d",
      root,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const pkgRaw = await readFile(
      path.join(result.targetDir, "package.json"),
      "utf8",
    );
    const pkg = JSON.parse(pkgRaw);
    expect(pkg.dependencies["@h5-games/contract"]).toBe("workspace:*");
    expect(pkg.dependencies["@h5-games/canvas-kit"]).toBe("workspace:*");

    const indexSource = await readFile(
      path.join(result.targetDir, "src", "index.ts"),
      "utf8",
    );
    expect(indexSource).toContain("@h5-games/canvas-kit");
    expect(indexSource).toContain("createCanvasStage");
    expect(indexSource).toContain("drawBackdrop");
    expect(indexSource).toContain("ParticleSystem");
    expect(indexSource).not.toMatch(/\bas\s+/);
    expect(indexSource).not.toMatch(/:\s*any\b/);

    expect(typecheckGeneratedGameFiles(result.targetDir)).toEqual([]);

    // Execute the generated Canvas2D score module to verify pause -> reset -> start loop recovery and score cap delta
    const manifestSrc = await readFile(
      path.join(result.targetDir, "src", "manifest.ts"),
      "utf8",
    );
    const loadCjs = (
      code: string,
      filename: string,
      resolver: (id: string) => unknown,
    ): Record<string, unknown> => {
      const transpiled = ts.transpileModule(code, {
        fileName: filename,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText;
      const mod: { exports: Record<string, unknown> } = { exports: {} };
      vm.runInNewContext(transpiled, {
        module: mod,
        exports: mod.exports,
        require: resolver,
        Math,
        Number,
        Object,
        Array,
        String,
        Boolean,
        Promise,
      });
      return mod.exports;
    };

    const manifestExports = loadCjs(manifestSrc, "manifest.ts", (id) => {
      if (id === "@h5-games/contract") return contractPkg;
      throw new Error(`Unexpected manifest import: ${id}`);
    });

    let loopState: "idle" | "running" | "paused" | "destroyed" = "idle";
    const hooks: {
      update: ((dt: number) => void) | null;
      pointerUp: ((pt: { x: number; y: number }) => void) | null;
    } = { update: null, pointerUp: null };

    const canvasKitStub = {
      AudioController: class {
        unlock() { return Promise.resolve(); }
        play() {}
        setMuted() {}
        dispose() { return Promise.resolve(); }
      },
      ParticleSystem: class {
        update() {}
        burst() {}
        render() {}
        clear() {}
      },
      FixedTimestepLoop: class {
        constructor(opts: { update: (dt: number) => void }) {
          hooks.update = opts.update;
        }
        getState() { return loopState; }
        start() {
          if (loopState === "idle") {
            loopState = "running";
          }
        }
        pause() {
          if (loopState === "running") {
            loopState = "paused";
          }
        }
        resume() {
          if (loopState === "paused") {
            loopState = "running";
          }
        }
        destroy() { loopState = "destroyed"; }
      },
      createCanvasStage(opts: { onPointerUp?: (pt: { x: number; y: number }) => void }) {
        hooks.pointerUp = opts.onPointerUp ?? null;
        return { ctx: null, applyTransform() {}, destroy() {} };
      },
      drawBackdrop() {},
      drawRoundedRectPath() {},
    };

    const indexExports = loadCjs(indexSource, "index.ts", (id) => {
      if (id === "@h5-games/canvas-kit") return canvasKitStub;
      if (id === "@h5-games/contract") return contractPkg;
      if (id === "./manifest.js") return manifestExports;
      throw new Error(`Unexpected index import: ${id}`);
    });

    const generatedModule = indexExports["meteorDashModule"] as GameModule;
    const events: GameEvent[] = [];
    const snapshot = contractPkg.ActivitySnapshotSchema.parse({
      activityId: "act-meteor-dash",
      engineId: "meteor-dash",
      title: "流星冲刺",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {},
      rules: { maxPlaysPerDay: 5, minScoreToDraw: 50, gameDurationSec: 30, rulesText: ["规则"] },
      share: { title: "流星冲刺", description: "测试", imageUrl: "/assets/test.jpg" },
      prizes: [{ prizeId: "p1", kind: "none", name: "谢谢参与", imageUrl: "/assets/p.jpg", weight: 100 }],
      engineParams: {},
    });

    const runtime = await generatedModule.mount({
      container: {} as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    runtime.start();
    expect(loopState).toBe("running");

    runtime.pause();
    expect(loopState).toBe("paused");
    const countBeforePausedTap = events.length;
    hooks.pointerUp?.({ x: 100, y: 100 });
    expect(events.length).toBe(countBeforePausedTap);

    // pause -> reset -> start must resume the paused loop AND accept gameplay input again
    runtime.reset();
    expect(loopState).toBe("paused");
    runtime.start();
    expect(loopState).toBe("running");

    hooks.update?.(0.25);
    expect(
      events.some((e) => e.kind === "progress" && e.elapsedMs >= 250),
    ).toBe(true);

    // Tap 201 times to prove score cap emits delta=10 on 200th tap and delta=0 on 201st tap
    for (let i = 0; i < 201; i += 1) {
      hooks.pointerUp?.({ x: 100, y: 100 });
    }
    const scoreEvents = events.filter(
      (e): e is Extract<GameEvent, { kind: "score" }> => e.kind === "score",
    );
    expect(scoreEvents[199]).toEqual({ kind: "score", score: 2000, delta: 10, combo: 200 });
    expect(scoreEvents[200]).toEqual({ kind: "score", score: 2000, delta: 0, combo: 201 });

    runtime.destroy();
    expect(loopState).toBe("destroyed");
  }, 60_000);

  it("rejects non-kebab-case engine ids", async () => {
    const root = createTempWorkspace();

    const invalid = await runNewGame({
      id: "Invalid_Engine",
      name: "非法引擎",
      mode: "lottery",
      root,
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.code).toBe("INVALID_ENGINE_ID");
    }
  });
});

describe("new-template command", () => {
  it("generates a schema-valid template matching a generated engine's skinSlots and fails on unknown engineId", async () => {
    const root = createTempWorkspace();

    const game = await runNewGame({
      id: "ocean-drop",
      name: "深海寻宝",
      mode: "score",
      renderer: "canvas2d",
      root,
    });
    expect(game.ok).toBe(true);

    const template = await runNewTemplate({
      activityId: "act-ocean-summer",
      engineId: "ocean-drop",
      title: "夏日深海寻宝",
      subtitle: "15秒收集珍珠赢清凉好礼",
      theme: "ocean",
      root,
    });

    expect(template.ok).toBe(true);
    if (!template.ok) {
      return;
    }

    expect(template.outputPath).toBe("templates/act-ocean-summer.json");
    expect(template.snapshot.skin.themePrimary).toBe("#0284C7");
    expect(template.snapshot.skin.themeBgTop).toBe("#0C4A6E");
    expect(template.snapshot.rules.minScoreToDraw).toBeGreaterThan(0);

    const diskContent = JSON.parse(
      await readFile(path.join(root, template.outputPath), "utf8"),
    );
    expect(ActivitySnapshotSchema.safeParse(diskContent).success).toBe(true);

    const missingEngine = await runNewTemplate({
      activityId: "act-orphan",
      engineId: "does-not-exist",
      title: "缺失引擎",
      root,
    });
    expect(missingEngine.ok).toBe(false);
    if (!missingEngine.ok) {
      expect(missingEngine.code).toBe("ENGINE_NOT_FOUND");
      expect(missingEngine.message).toContain("does-not-exist");
    }
  });
});

describe("validate command", () => {
  it("passes on a valid generated workspace and reports exact error codes & paths for broken templates", async () => {
    const root = createTempWorkspace();

    const domGame = await runNewGame({
      id: "lucky-box",
      name: "幸运盲盒",
      mode: "lottery",
      renderer: "dom",
      root,
    });
    expect(domGame.ok).toBe(true);

    const generated = await runNewTemplate({
      activityId: "act-valid-box",
      engineId: "lucky-box",
      title: "盲盒盛典",
      theme: "spring",
      root,
    });
    expect(generated.ok).toBe(true);
    if (!generated.ok) {
      return;
    }

    const cleanReport = await runValidate({ root });
    expect(cleanReport.ok).toBe(true);
    expect(cleanReport.enginesChecked).toBe(1);
    expect(cleanReport.templatesChecked).toBe(1);
    expect(cleanReport.errors).toEqual([]);
    expect(cleanReport.warnings).toEqual([]);

    // Inject a required skin slot into lucky-box manifest to test MISSING_REQUIRED_SKIN_SLOT
    const manifestPath = path.join(
      root,
      "packages",
      "games",
      "lucky-box",
      "src",
      "manifest.ts",
    );
    const originalManifest = await readFile(manifestPath, "utf8");
    const manifestWithRequiredSlot = originalManifest.replace(
      "skinSlots: [",
      `skinSlots: [
      {
        key: "brandBadge",
        label: "品牌角标",
        type: "image",
        required: true,
        defaultValue: "",
      },`,
    );
    await writeFile(manifestPath, manifestWithRequiredSlot, "utf8");

    const baseTemplate = JSON.parse(
      await readFile(
        path.join(root, "templates", "act-valid-box.json"),
        "utf8",
      ),
    );

    // Fix act-valid-box with valid required brandBadge so only our broken fixture templates trigger specific errors
    baseTemplate.skin.brandBadge = "https://cdn.example.com/badge.png";
    await writeFile(
      path.join(root, "templates", "act-valid-box.json"),
      JSON.stringify(baseTemplate, null, 2),
      "utf8",
    );

    // 1. Invalid hex color in a template skin slot
    const badColor = structuredClone(baseTemplate);
    badColor.activityId = "act-bad-color";
    badColor.skin.themePrimary = "not-a-hex-color";
    await writeFile(
      path.join(root, "templates", "act-bad-color.json"),
      JSON.stringify(badColor, null, 2),
      "utf8",
    );

    // 2. Missing required skin slot
    const missingSlot = structuredClone(baseTemplate);
    missingSlot.activityId = "act-missing-slot";
    delete missingSlot.skin.brandBadge;
    await writeFile(
      path.join(root, "templates", "act-missing-slot.json"),
      JSON.stringify(missingSlot, null, 2),
      "utf8",
    );

    // 3. Unknown engineId
    const unknownEngine = structuredClone(baseTemplate);
    unknownEngine.activityId = "act-unknown-engine";
    unknownEngine.engineId = "ghost-engine";
    await writeFile(
      path.join(root, "templates", "act-unknown-engine.json"),
      JSON.stringify(unknownEngine, null, 2),
      "utf8",
    );

    // 4. endsAt <= startsAt
    const badTimeRange = structuredClone(baseTemplate);
    badTimeRange.activityId = "act-bad-time";
    badTimeRange.startsAt = "2027-06-01T00:00:00+08:00";
    badTimeRange.endsAt = "2027-06-01T00:00:00+08:00";
    await writeFile(
      path.join(root, "templates", "act-bad-time.json"),
      JSON.stringify(badTimeRange, null, 2),
      "utf8",
    );

    // 5. Zero total prize weight + unknown skin key warning
    const zeroWeight = structuredClone(baseTemplate);
    zeroWeight.activityId = "act-zero-weight";
    zeroWeight.prizes = zeroWeight.prizes.map(
      (prize: Record<string, unknown>) => ({ ...prize, weight: 0 }),
    );
    zeroWeight.skin.unlistedExtraKey = "hello";
    await writeFile(
      path.join(root, "templates", "act-zero-weight.json"),
      JSON.stringify(zeroWeight, null, 2),
      "utf8",
    );

    const brokenReport = await runValidate({ root });
    expect(brokenReport.ok).toBe(false);
    expect(brokenReport.templatesChecked).toBe(6);

    expect(brokenReport.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "INVALID_SKIN_COLOR",
          file: "templates/act-bad-color.json",
          path: "skin.themePrimary",
        }),
        expect.objectContaining({
          code: "MISSING_REQUIRED_SKIN_SLOT",
          file: "templates/act-missing-slot.json",
          path: "skin.brandBadge",
        }),
        expect.objectContaining({
          code: "UNKNOWN_ENGINE_ID",
          file: "templates/act-unknown-engine.json",
          path: "engineId",
        }),
        expect.objectContaining({
          code: "INVALID_ACTIVITY_TIME_RANGE",
          file: "templates/act-bad-time.json",
          path: "endsAt",
        }),
        expect.objectContaining({
          code: "ZERO_TOTAL_PRIZE_WEIGHT",
          file: "templates/act-zero-weight.json",
          path: "prizes",
        }),
      ]),
    );

    expect(brokenReport.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "UNKNOWN_SKIN_KEY",
          file: "templates/act-zero-weight.json",
          path: "skin.unlistedExtraKey",
        }),
      ]),
    );
  });

  it("checks JS gzip bundle budget when --check-budget is enabled", async () => {
    const root = createTempWorkspace();
    const assetsDir = path.join(root, "apps", "h5-player", "dist", "assets");
    await mkdir(assetsDir, { recursive: true });

    // Create ~12 KB of incompressible pseudo-random JS data so gzip size > 5 KB
    let payload = "";
    let state = 1337;
    for (let i = 0; i < 16000; i += 1) {
      state = (state * 1664525 + 1013904223) >>> 0;
      payload += String.fromCharCode(65 + (state % 26));
    }
    await writeFile(
      path.join(assetsDir, "index-bundle.js"),
      `export const data = "${payload}";\n`,
      "utf8",
    );

    const passReport = await runValidate({
      root,
      checkBudget: true,
      maxJsGzipKb: 100,
    });
    expect(passReport.ok).toBe(true);
    expect(passReport.budget?.withinBudget).toBe(true);
    expect(passReport.budget?.totalGzipKb).toBeGreaterThan(5);

    const failReport = await runValidate({
      root,
      checkBudget: true,
      maxJsGzipKb: 2,
    });
    expect(failReport.ok).toBe(false);
    expect(failReport.budget?.withinBudget).toBe(false);
    expect(failReport.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "BUNDLE_BUDGET_EXCEEDED" }),
      ]),
    );
  });

  it("rejects unknown or mistyped engineParams against each engine's strict engineParamsSchema", async () => {
    const root = createTempWorkspace();

    const game = await runNewGame({
      id: "lucky-wheel-copy",
      name: "转盘拷贝",
      mode: "lottery",
      renderer: "dom",
      root,
    });
    expect(game.ok).toBe(true);

    const template = await runNewTemplate({
      activityId: "act-clean-params",
      engineId: "lucky-wheel-copy",
      title: "合规参数模板",
      root,
    });
    expect(template.ok).toBe(true);
    if (!template.ok) {
      return;
    }
    expect(template.snapshot.engineParams).toEqual({});

    const cleanReport = await runValidate({ root });
    expect(cleanReport.ok).toBe(true);

    const brokenTemplate = structuredClone(template.snapshot);
    brokenTemplate.engineParams = { spawnIntervalMs: 360 };
    await writeFile(
      path.join(root, "templates", "act-clean-params.json"),
      JSON.stringify(brokenTemplate, null, 2),
      "utf8",
    );

    const brokenReport = await runValidate({ root });
    expect(brokenReport.ok).toBe(false);
    expect(brokenReport.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "INVALID_ENGINE_PARAMS",
          file: "templates/act-clean-params.json",
          path: "engineParams",
        }),
      ]),
    );
  });

  it("reads Vite .vite/manifest.json to isolate C-end initial JS+CSS from workbench and lazy engine chunks", async () => {
    const root = createTempWorkspace();
    const distDir = path.join(root, "apps", "h5-player", "dist");
    const assetsDir = path.join(distDir, "assets");
    const viteDir = path.join(distDir, ".vite");
    await mkdir(assetsDir, { recursive: true });
    await mkdir(viteDir, { recursive: true });

    const makeIncompressible = (len: number, seed: number): string => {
      let out = "";
      let state = seed;
      for (let i = 0; i < len; i += 1) {
        state = (state * 1664525 + 1013904223) >>> 0;
        out += String.fromCharCode(65 + (state % 26));
      }
      return out;
    };

    // Small C-end entry (~2 KB gzip) + huge workbench (~10 KB gzip) + huge lazy engine (~10 KB gzip)
    await writeFile(
      path.join(assetsDir, "player.js"),
      `export const p = "${makeIncompressible(2000, 11)}";\n`,
      "utf8",
    );
    await writeFile(
      path.join(assetsDir, "shared.js"),
      `export const s = "${makeIncompressible(2000, 22)}";\n`,
      "utf8",
    );
    await writeFile(
      path.join(assetsDir, "player.css"),
      `.player { color: red; }\n`,
      "utf8",
    );
    await writeFile(
      path.join(assetsDir, "workbench.js"),
      `export const wb = "${makeIncompressible(16000, 33)}";\n`,
      "utf8",
    );
    await writeFile(
      path.join(assetsDir, "wheel-engine.js"),
      `export const eng = "${makeIncompressible(16000, 44)}";\n`,
      "utf8",
    );

    await writeFile(
      path.join(viteDir, "manifest.json"),
      JSON.stringify({
        "index.html": {
          file: "assets/player.js",
          src: "index.html",
          isEntry: true,
          imports: ["_shared.js"],
          dynamicImports: ["../../packages/games/wheel-lottery/src/index.ts"],
          css: ["assets/player.css"],
        },
        "workbench.html": {
          file: "assets/workbench.js",
          src: "workbench.html",
          isEntry: true,
          imports: ["_shared.js"],
        },
        "_shared.js": {
          file: "assets/shared.js",
        },
        "../../packages/games/wheel-lottery/src/index.ts": {
          file: "assets/wheel-engine.js",
          src: "../../packages/games/wheel-lottery/src/index.ts",
          isDynamicEntry: true,
          imports: ["_shared.js"],
        },
      }),
      "utf8",
    );

    const passReport = await runValidate({
      root,
      checkBudget: true,
      maxJsGzipKb: 6,
    });
    expect(passReport.ok).toBe(true);
    expect(passReport.budget?.mode).toBe("vite-manifest");
    expect(passReport.budget?.totalGzipKb).toBeLessThan(6);
    expect(passReport.budget?.entryCssGzipKb).toBeGreaterThan(0);
    expect(passReport.budget?.workbenchJsGzipKb).toBeGreaterThan(8);
    expect(passReport.budget?.lazyEngines).toHaveLength(1);
    expect(passReport.budget?.lazyEngines[0]?.engineId).toBe("wheel-lottery");
    expect(passReport.budget?.lazyEngines[0]?.gzipKb).toBeGreaterThan(8);

    const failReport = await runValidate({
      root,
      checkBudget: true,
      maxJsGzipKb: 1,
    });
    expect(failReport.ok).toBe(false);
    expect(failReport.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "BUNDLE_BUDGET_EXCEEDED" }),
      ]),
    );
  });

  it("supports CLI --json output and pnpm leading '--' separator", async () => {
    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];

    const exitCode = await runCli(
      ["--", "validate", "--root", MONOREPO_ROOT, "--json"],
      {
        writeStdout: (text) => stdoutChunks.push(text),
        writeStderr: (text) => stderrChunks.push(text),
      },
    );

    expect(exitCode).toBe(0);
    expect(stderrChunks).toEqual([]);

    const report: ValidationReport = JSON.parse(stdoutChunks.join(""));
    expect(report.ok).toBe(true);
    expect(report.enginesChecked).toBeGreaterThanOrEqual(2);
    expect(report.templatesChecked).toBeGreaterThanOrEqual(2);
    expect(report.errors).toEqual([]);
  }, 60_000);

  it("validates the real monorepo cleanly with zero errors and zero warnings", async () => {
    const report = await runValidate({
      root: MONOREPO_ROOT,
      strictWarnings: true,
    });

    expect(report.ok).toBe(true);
    expect(report.enginesChecked).toBeGreaterThanOrEqual(2);
    expect(report.templatesChecked).toBeGreaterThanOrEqual(2);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  }, 60_000);

  it("enforces architecture boundaries and fails on forbidden game imports, direct network calls, legacy skin keys, and unwired engines", async () => {
    const root = createTempWorkspace();

    const game = await runNewGame({
      id: "rogue-game",
      name: "越界测试引擎",
      mode: "lottery",
      renderer: "dom",
      root,
    });
    expect(game.ok).toBe(true);

    const template = await runNewTemplate({
      activityId: "act-rogue",
      engineId: "rogue-game",
      title: "越界测试活动",
      root,
    });
    expect(template.ok).toBe(true);

    // 1. Inject forbidden import, direct fetch, XMLHttpRequest, and legacy skin alias into game src
    const indexPath = path.join(
      root,
      "packages",
      "games",
      "rogue-game",
      "src",
      "index.ts",
    );
    const originalIndex = await readFile(indexPath, "utf8");
    await writeFile(
      indexPath,
      [
        `import { ActivityShell } from "@h5-games/shell";`,
        `export const _unusedRef = ActivityShell;`,
        `export async function badFetch() { return fetch("/api/draw"); }`,
        `export function badXhr() { return new XMLHttpRequest(); }`,
        `export const SLOT_ALIASES = { primaryColor: "themePrimary" };`,
        originalIndex,
      ].join("\n"),
      "utf8",
    );

    // 2. Inject legacy skin key into template JSON
    const templatePath = path.join(root, "templates", "act-rogue.json");
    const tplJson = JSON.parse(await readFile(templatePath, "utf8"));
    tplJson.skin.themeSecondary = "#FFD166";
    await writeFile(templatePath, JSON.stringify(tplJson, null, 2), "utf8");

    // 3. Create apps/h5-player/package.json missing @h5-games/game-rogue-game
    const playerDir = path.join(root, "apps", "h5-player");
    await mkdir(playerDir, { recursive: true });
    await writeFile(
      path.join(playerDir, "package.json"),
      JSON.stringify({
        name: "@h5-games/h5-player",
        dependencies: {
          "@h5-games/contract": "workspace:*",
        },
      }),
      "utf8",
    );

    const report = await runValidate({ root });
    expect(report.ok).toBe(false);
    expect(report.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "FORBIDDEN_GAME_IMPORT",
          file: "packages/games/rogue-game/src/index.ts",
        }),
        expect.objectContaining({
          code: "FORBIDDEN_GAME_NETWORK",
          file: "packages/games/rogue-game/src/index.ts",
        }),
        expect.objectContaining({
          code: "FORBIDDEN_LEGACY_SKIN_KEY",
          file: "packages/games/rogue-game/src/index.ts",
        }),
        expect.objectContaining({
          code: "FORBIDDEN_LEGACY_SKIN_KEY",
          file: "templates/act-rogue.json",
          path: "skin.themeSecondary",
        }),
        expect.objectContaining({
          code: "ENGINE_NOT_WIRED_IN_PLAYER",
          file: "apps/h5-player/package.json",
          path: "dependencies.@h5-games/game-rogue-game",
        }),
      ]),
    );
  });

  it("enforces dependency allowlist, heavy tier gating, noop applySkin detection, and tiered chunk budgets", async () => {
    const root = createTempWorkspace();
    const game = await runNewGame({
      id: "guard-test",
      name: "护栏验证引擎",
      mode: "score",
      renderer: "dom",
      root,
    });
    expect(game.ok).toBe(true);

    const indexPath = path.join(
      root,
      "packages",
      "games",
      "guard-test",
      "src",
      "index.ts",
    );
    await writeFile(
      indexPath,
      [
        `import { createPhysicsWorld2D } from "@h5-games/physics-2d";`,
        `import Phaser from "phaser";`,
        `import { resolveGuardTestSkin } from "./manifest.js";`,
        `export const refs = [createPhysicsWorld2D, Phaser];`,
        `export const badRuntime = {`,
        `  applySkin: (s: Readonly<Record<string, string>>) => { resolveGuardTestSkin(s); },`,
        `};`,
      ].join("\n"),
      "utf8",
    );

    const failReport = await runValidate({ root });
    expect(failReport.ok).toBe(false);
    expect(failReport.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "UNAUTHORIZED_GAME_DEPENDENCY",
          file: "packages/games/guard-test/src/index.ts",
          message: expect.stringContaining("@h5-games/physics-2d"),
        }),
        expect.objectContaining({
          code: "UNAUTHORIZED_GAME_DEPENDENCY",
          file: "packages/games/guard-test/src/index.ts",
          message: expect.stringContaining("phaser"),
        }),
        expect.objectContaining({
          code: "NOOP_APPLY_SKIN",
          file: "packages/games/guard-test/src/index.ts",
        }),
      ]),
    );

    const manifestPath = path.join(
      root,
      "packages",
      "games",
      "guard-test",
      "src",
      "manifest.ts",
    );
    const manifestSource = await readFile(manifestPath, "utf8");
    await writeFile(
      manifestPath,
      manifestSource.replace(`mode: "score",`, `mode: "score",\n    tier: "heavy",`),
      "utf8",
    );
    await writeFile(
      indexPath,
      [
        `import { createPhysicsWorld2D } from "@h5-games/physics-2d";`,
        `import { resolveGuardTestSkin } from "./manifest.js";`,
        `export const refs = [createPhysicsWorld2D];`,
        `export async function sneak() { return import(\`../../../shell/src/index.js\`); }`,
        `let currentSkin = resolveGuardTestSkin({});`,
        `export const noopVariants = [`,
        `  { applySkin(s: Readonly<Record<string, string>>) { currentSkin = resolveGuardTestSkin(s); } },`,
        `  { skin: currentSkin, applySkin(s: Readonly<Record<string, string>>) { this.skin = resolveGuardTestSkin(s); } },`,
        `  { applySkin(s: Readonly<Record<string, string>>) { console.log(s); } },`,
        `  { applySkin: (s: Readonly<Record<string, string>>) => (currentSkin = resolveGuardTestSkin(s)) },`,
        `  { applySkin: (_s: Readonly<Record<string, string>>) => undefined },`,
        `  { skin: { ...currentSkin }, applySkin(s: Readonly<Record<string, string>>) { Object.assign(this.skin, s); } },`,
        `  { applySkin(s: Readonly<Record<string, string>>) { void Object.keys(s); } },`,
        `  { skin: currentSkin, applySkin(s: Readonly<Record<string, string>>) { this.skin = Object.freeze({ ...currentSkin, ...s }); } },`,
        `];`,
        `export const getSkin = () => currentSkin;`,
      ].join("\n"),
      "utf8",
    );

    const escapeAndNoRenderFail = await runValidate({ root });
    expect(escapeAndNoRenderFail.ok).toBe(false);
    expect(escapeAndNoRenderFail.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "FORBIDDEN_GAME_IMPORT",
          file: "packages/games/guard-test/src/index.ts",
        }),
      ]),
    );
    const noopSkinErrors = escapeAndNoRenderFail.errors.filter(
      (e) => e.code === "NOOP_APPLY_SKIN",
    );
    expect(noopSkinErrors).toHaveLength(8);

    await writeFile(
      indexPath,
      [
        `import { createPhysicsWorld2D } from "@h5-games/physics-2d";`,
        `import { resolveGuardTestSkin } from "./manifest.js";`,
        `export const refs = [createPhysicsWorld2D];`,
        `let currentSkin = resolveGuardTestSkin({});`,
        `const render = (): void => { void currentSkin; };`,
        `export const okRuntime = {`,
        `  applySkin(s: Readonly<Record<string, string>>) { currentSkin = resolveGuardTestSkin(s); render(); },`,
        `};`,
        `export const getSkin = () => currentSkin;`,
      ].join("\n"),
      "utf8",
    );

    const distDir = path.join(root, "apps", "h5-player", "dist");
    const assetsDir = path.join(distDir, "assets");
    const viteDir = path.join(distDir, ".vite");
    await mkdir(assetsDir, { recursive: true });
    await mkdir(viteDir, { recursive: true });

    let state = 19;
    const makeNoise = (len: number): string => {
      let out = "";
      for (let i = 0; i < len; i += 1) {
        state = (state * 1664525 + 1013904223) >>> 0;
        out += String.fromCharCode(65 + (state % 26));
      }
      return out;
    };

    await writeFile(path.join(assetsDir, "player.js"), `export const a=1;\n`, "utf8");
    await writeFile(path.join(assetsDir, "workbench.js"), `export const wb="${makeNoise(12000)}";\n`, "utf8");
    await writeFile(path.join(assetsDir, "guard-heavy.js"), `export const g="${makeNoise(35000)}";\n`, "utf8");
    await writeFile(
      path.join(viteDir, "manifest.json"),
      JSON.stringify({
        "index.html": {
          file: "assets/player.js",
          src: "index.html",
          isEntry: true,
          dynamicImports: ["../../packages/games/guard-test/src/index.ts"],
        },
        "workbench.html": {
          file: "assets/workbench.js",
          src: "workbench.html",
          isEntry: true,
        },
        "../../packages/games/guard-test/src/index.ts": {
          file: "assets/guard-heavy.js",
          src: "../../packages/games/guard-test/src/index.ts",
          isDynamicEntry: true,
        },
      }),
      "utf8",
    );

    const heavyPass = await runValidate({
      root,
      checkBudget: true,
      maxStandardEngineGzipKb: 10,
      maxHeavyEngineGzipKb: 60,
      maxWorkbenchJsGzipKb: 30,
    });
    expect(heavyPass.ok).toBe(true);
    expect(heavyPass.budget?.lazyEngines[0]?.tier).toBe("heavy");

    const wbAndChunkFail = await runValidate({
      root,
      checkBudget: true,
      maxStandardEngineGzipKb: 10,
      maxHeavyEngineGzipKb: 10,
      maxWorkbenchJsGzipKb: 2,
    });
    expect(wbAndChunkFail.ok).toBe(false);
    expect(wbAndChunkFail.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "WORKBENCH_BUDGET_EXCEEDED" }),
        expect.objectContaining({ code: "ENGINE_CHUNK_BUDGET_EXCEEDED" }),
      ]),
    );

    // Nested dynamic boundary must still discover and measure the lazy engine chunk
    await writeFile(path.join(assetsDir, "router.js"), `export const r=1;\n`, "utf8");
    await writeFile(
      path.join(viteDir, "manifest.json"),
      JSON.stringify({
        "index.html": {
          file: "assets/player.js",
          src: "index.html",
          isEntry: true,
          dynamicImports: ["src/router.ts"],
        },
        "src/router.ts": {
          file: "assets/router.js",
          src: "src/router.ts",
          isDynamicEntry: true,
          dynamicImports: ["../../packages/games/guard-test/src/index.ts"],
        },
        "workbench.html": {
          file: "assets/workbench.js",
          src: "workbench.html",
          isEntry: true,
        },
        "../../packages/games/guard-test/src/index.ts": {
          file: "assets/guard-heavy.js",
          src: "../../packages/games/guard-test/src/index.ts",
          isDynamicEntry: true,
        },
      }),
      "utf8",
    );
    const nestedFail = await runValidate({
      root,
      checkBudget: true,
      maxHeavyEngineGzipKb: 10,
      maxWorkbenchJsGzipKb: 30,
    });
    expect(nestedFail.ok).toBe(false);
    expect(nestedFail.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
          path: "lazyEngines.guard-test",
        }),
      ]),
    );

    // Missing engine manifest entry must fail closed instead of reporting 0 KB
    await writeFile(
      path.join(viteDir, "manifest.json"),
      JSON.stringify({
        "index.html": {
          file: "assets/player.js",
          src: "index.html",
          isEntry: true,
          dynamicImports: ["../../packages/games/guard-test/src/index.ts"],
        },
        "workbench.html": {
          file: "assets/workbench.js",
          src: "workbench.html",
          isEntry: true,
        },
      }),
      "utf8",
    );
    const missingEntryFail = await runValidate({
      root,
      checkBudget: true,
      maxHeavyEngineGzipKb: 60,
      maxWorkbenchJsGzipKb: 30,
    });
    expect(missingEntryFail.ok).toBe(false);
    expect(missingEntryFail.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
          path: "lazyEngines.guard-test",
        }),
      ]),
    );

    // Missing index.html entry must NOT fall back to workbench.html as C-end
    await writeFile(
      path.join(viteDir, "manifest.json"),
      JSON.stringify({
        "workbench.html": {
          file: "assets/workbench.js",
          src: "workbench.html",
          isEntry: true,
        },
      }),
      "utf8",
    );
    const missingIndexFail = await runValidate({
      root,
      checkBudget: true,
      maxHeavyEngineGzipKb: 60,
      maxWorkbenchJsGzipKb: 30,
    });
    expect(missingIndexFail.ok).toBe(false);
    expect(missingIndexFail.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "BUDGET_DIST_MISSING", path: "index.html" }),
      ]),
    );

    // Missing shared chunk import in C-end static graph must fail closed
    await writeFile(
      path.join(viteDir, "manifest.json"),
      JSON.stringify({
        "index.html": {
          file: "assets/player.js",
          src: "index.html",
          isEntry: true,
          imports: ["_missing-shared.js"],
          dynamicImports: ["../../packages/games/guard-test/src/index.ts"],
        },
        "workbench.html": {
          file: "assets/workbench.js",
          src: "workbench.html",
          isEntry: true,
        },
        "../../packages/games/guard-test/src/index.ts": {
          file: "assets/guard-heavy.js",
          src: "../../packages/games/guard-test/src/index.ts",
          isDynamicEntry: true,
        },
      }),
      "utf8",
    );
    const missingSharedFail = await runValidate({
      root,
      checkBudget: true,
      maxHeavyEngineGzipKb: 60,
      maxWorkbenchJsGzipKb: 30,
    });
    expect(missingSharedFail.ok).toBe(false);
    expect(missingSharedFail.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "BUDGET_DIST_MISSING" }),
      ]),
    );

    // Engine entry with empty file path must fail closed instead of reporting 0 KB
    await writeFile(
      path.join(viteDir, "manifest.json"),
      JSON.stringify({
        "index.html": {
          file: "assets/player.js",
          src: "index.html",
          isEntry: true,
          dynamicImports: ["../../packages/games/guard-test/src/index.ts"],
        },
        "workbench.html": {
          file: "assets/workbench.js",
          src: "workbench.html",
          isEntry: true,
        },
        "../../packages/games/guard-test/src/index.ts": {
          file: "",
          src: "../../packages/games/guard-test/src/index.ts",
          isDynamicEntry: true,
        },
      }),
      "utf8",
    );
    const emptyEngineFileFail = await runValidate({
      root,
      checkBudget: true,
      maxHeavyEngineGzipKb: 60,
      maxWorkbenchJsGzipKb: 30,
    });
    expect(emptyEngineFileFail.ok).toBe(false);
    expect(emptyEngineFileFail.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
          path: "lazyEngines.guard-test",
        }),
      ]),
    );

    // Engine entry sharing C-end JS file (zero isolated incremental JS) must fail closed
    await writeFile(
      path.join(viteDir, "manifest.json"),
      JSON.stringify({
        "index.html": {
          file: "assets/player.js",
          src: "index.html",
          isEntry: true,
          dynamicImports: ["../../packages/games/guard-test/src/index.ts"],
        },
        "workbench.html": {
          file: "assets/workbench.js",
          src: "workbench.html",
          isEntry: true,
        },
        "../../packages/games/guard-test/src/index.ts": {
          file: "assets/player.js",
          src: "../../packages/games/guard-test/src/index.ts",
          isDynamicEntry: true,
        },
      }),
      "utf8",
    );
    const zeroIsolatedJsFail = await runValidate({
      root,
      checkBudget: true,
      maxHeavyEngineGzipKb: 60,
      maxWorkbenchJsGzipKb: 30,
    });
    expect(zeroIsolatedJsFail.ok).toBe(false);
    expect(zeroIsolatedJsFail.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "ENGINE_CHUNK_BUDGET_EXCEEDED",
          path: "lazyEngines.guard-test",
        }),
      ]),
    );

    // Corrupt manifest when workbench.html exists must fail closed instead of falling back to assets-scan
    await writeFile(
      path.join(root, "apps", "h5-player", "workbench.html"),
      "<!doctype html>",
      "utf8",
    );
    await writeFile(path.join(viteDir, "manifest.json"), "{invalid json", "utf8");
    const corruptManifestFail = await runValidate({
      root,
      checkBudget: true,
      maxWorkbenchJsGzipKb: 30,
    });
    expect(corruptManifestFail.ok).toBe(false);
    expect(corruptManifestFail.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "BUDGET_DIST_MISSING" }),
      ]),
    );
  });
});
