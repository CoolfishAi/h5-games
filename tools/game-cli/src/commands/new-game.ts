import path from "node:path";
import { EngineIdSchema, type EngineId } from "@h5-games/contract";
import {
  pathExists,
  resolveRepoRoot,
  toPosixRelative,
  writeFileAtomic,
} from "../fs-utils.js";
import type {
  GameMode,
  GameRenderer,
  NewGameOptions,
  NewGameResult,
} from "../types.js";

export const KEBAB_ENGINE_ID_PATTERN = /^[a-z][a-z0-9-]{1,47}$/;

interface IdentifierNames {
  readonly kebab: string;
  readonly camel: string;
  readonly pascal: string;
  readonly upperSnake: string;
}

export function deriveIdentifierNames(kebabId: string): IdentifierNames {
  const parts = kebabId.split("-").filter((part) => part.length > 0);
  const pascal = parts
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join("");
  const camel = `${pascal.slice(0, 1).toLowerCase()}${pascal.slice(1)}`;
  const upperSnake = parts.map((part) => part.toUpperCase()).join("_");

  return {
    kebab: kebabId,
    camel,
    pascal,
    upperSnake,
  };
}

function buildPackageJson(params: {
  readonly engineId: EngineId;
  readonly renderer: GameRenderer;
}): string {
  const dependencies: Record<string, string> =
    params.renderer === "canvas2d"
      ? {
          "@h5-games/canvas-kit": "workspace:*",
          "@h5-games/contract": "workspace:*",
        }
      : {
          "@h5-games/contract": "workspace:*",
          "@h5-games/dom-kit": "workspace:*",
        };

  const pkg = {
    name: `@h5-games/game-${params.engineId}`,
    version: "0.1.0",
    private: true,
    type: "module",
    main: "./src/index.ts",
    types: "./src/index.ts",
    exports: {
      ".": {
        types: "./src/index.ts",
        default: "./src/index.ts",
      },
      "./manifest": {
        types: "./src/manifest.ts",
        default: "./src/manifest.ts",
      },
    },
    scripts: {
      typecheck: "tsc --noEmit",
      test: "vitest run",
      build: "tsc --noEmit",
    },
    dependencies,
    devDependencies: {
      typescript: "^5.8.2",
      vitest: "^3.0.9",
    },
  };

  return `${JSON.stringify(pkg, null, 2)}\n`;
}

function buildTsConfigJson(): string {
  const config = {
    extends: "../../../tsconfig.base.json",
    include: ["src", "test"],
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}

function buildManifestTs(params: {
  readonly names: IdentifierNames;
  readonly engineId: EngineId;
  readonly displayName: string;
  readonly mode: GameMode;
  readonly renderer: GameRenderer;
}): string {
  const { names, engineId, displayName, mode, renderer } = params;
  const logicalWidth = 750;
  const logicalHeight = mode === "lottery" ? 750 : 1120;
  const defaultActionText = mode === "lottery" ? "立即抽奖" : "开始挑战";
  const description =
    mode === "lottery"
      ? `${displayName}（${renderer.toUpperCase()} 抽奖互动引擎）`
      : `${displayName}（${renderer.toUpperCase()} 计分互动引擎）`;

  return `import {
  GameEngineManifestSchema,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const ${names.camel}EngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = ${names.camel}EngineParamsSchema;

export interface ${names.pascal}SkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly actionButtonText: string;
  readonly bannerText: string;
}

export const DEFAULT_${names.upperSnake}_SKIN: ${names.pascal}SkinConfig = {
  themePrimary: "#E63946",
  accentColor: "#FFD166",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#1F0A0A",
  actionButtonText: ${JSON.stringify(defaultActionText)},
  bannerText: ${JSON.stringify(displayName)},
};

export const ${names.camel}Manifest: GameEngineManifest =
  GameEngineManifestSchema.parse({
    engineId: ${JSON.stringify(engineId)},
    name: ${JSON.stringify(displayName)},
    version: "1.0.0",
    description: ${JSON.stringify(description)},
    mode: ${JSON.stringify(mode)},
    logicalWidth: ${logicalWidth},
    logicalHeight: ${logicalHeight},
    display: {
      badgeLabel: ${JSON.stringify(displayName)},
      icon: ${JSON.stringify(mode === "lottery" ? "🎁" : "🎮")},
      accent: "linear-gradient(135deg, #DC2626 0%, #F59E0B 100%)",
    },
    skinSlots: [
      {
        key: "themePrimary",
        label: "主视觉色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_${names.upperSnake}_SKIN.themePrimary,
        description: "主按钮与核心交互高亮颜色",
      },
      {
        key: "accentColor",
        label: "点缀高亮色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_${names.upperSnake}_SKIN.accentColor,
        description: "装饰描边与重点文案高亮颜色",
      },
      {
        key: "themeBgTop",
        label: "背景顶部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_${names.upperSnake}_SKIN.themeBgTop,
        description: "舞台顶部背景渐变色",
      },
      {
        key: "themeBgBottom",
        label: "背景底部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_${names.upperSnake}_SKIN.themeBgBottom,
        description: "舞台底部背景渐变色",
      },
      {
        key: "actionButtonText",
        label: "主按钮文案",
        type: "text",
        required: false,
        defaultValue: DEFAULT_${names.upperSnake}_SKIN.actionButtonText,
        description: "核心交互按钮展示文字",
      },
      {
        key: "bannerText",
        label: "舞台主标题",
        type: "text",
        required: false,
        defaultValue: DEFAULT_${names.upperSnake}_SKIN.bannerText,
        description: "游戏舞台顶部展示标题",
      },
    ],
  });

function pickNonEmpty(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolve${names.pascal}Skin(
  skin: Readonly<Record<string, string>>,
): ${names.pascal}SkinConfig {
  return {
    themePrimary: pickNonEmpty(
      skin,
      "themePrimary",
      DEFAULT_${names.upperSnake}_SKIN.themePrimary,
    ),
    accentColor: pickNonEmpty(
      skin,
      "accentColor",
      DEFAULT_${names.upperSnake}_SKIN.accentColor,
    ),
    themeBgTop: pickNonEmpty(
      skin,
      "themeBgTop",
      DEFAULT_${names.upperSnake}_SKIN.themeBgTop,
    ),
    themeBgBottom: pickNonEmpty(
      skin,
      "themeBgBottom",
      DEFAULT_${names.upperSnake}_SKIN.themeBgBottom,
    ),
    actionButtonText: pickNonEmpty(
      skin,
      "actionButtonText",
      DEFAULT_${names.upperSnake}_SKIN.actionButtonText,
    ),
    bannerText: pickNonEmpty(
      skin,
      "bannerText",
      DEFAULT_${names.upperSnake}_SKIN.bannerText,
    ),
  };
}
`;
}

function buildDomIndexTs(params: {
  readonly names: IdentifierNames;
  readonly mode: GameMode;
}): string {
  const { names, mode } = params;

  if (mode === "lottery") {
    return `import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  bindSkinCssVars,
  createLotteryController,
  type DomLotteryState,
} from "@h5-games/dom-kit";
import {
  DEFAULT_${names.upperSnake}_SKIN,
  ${names.camel}Manifest,
  resolve${names.pascal}Skin,
  type ${names.pascal}SkinConfig,
} from "./manifest.js";

export const ${names.camel}Module: GameModule = {
  manifest: ${names.camel}Manifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    let skin: ${names.pascal}SkinConfig = resolve${names.pascal}Skin(
      context.snapshot.skin,
    );
    let muted = context.muted;
    let destroyed = false;

    const stage = doc.createElement("div");
    stage.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;box-sizing:border-box;border-radius:16px;color:#FFFFFF;text-align:center;";

    const titleEl = doc.createElement("h2");
    titleEl.style.cssText = "margin:0;font-size:24px;font-weight:700;";

    const statusEl = doc.createElement("p");
    statusEl.style.cssText = "margin:0;font-size:14px;opacity:0.9;";

    const actionButton = doc.createElement("button");
    actionButton.type = "button";
    actionButton.style.cssText =
      "border:2px solid transparent;border-radius:999px;padding:12px 28px;font-size:16px;font-weight:700;color:#FFFFFF;cursor:pointer;";

    stage.appendChild(titleEl);
    stage.appendChild(statusEl);
    stage.appendChild(actionButton);
    context.container.textContent = "";
    context.container.appendChild(stage);

    const syncView = (state: DomLotteryState): void => {
      bindSkinCssVars(stage, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      stage.style.background = \`linear-gradient(180deg, \${skin.themeBgTop} 0%, \${skin.themeBgBottom} 100%)\`;
      titleEl.textContent = skin.bannerText;
      titleEl.style.color = skin.accentColor;
      actionButton.style.backgroundColor = skin.themePrimary;
      actionButton.style.borderColor = skin.accentColor;
      actionButton.textContent = skin.actionButtonText;
      actionButton.disabled =
        state.kind === "requesting" || state.kind === "animating";

      if (state.kind === "requesting") {
        statusEl.textContent = "抽奖结果请求中...";
      } else if (state.kind === "animating") {
        statusEl.textContent = "开奖动画进行中...";
      } else if (state.kind === "revealed") {
        const label =
          state.outcome.kind === "win"
            ? state.outcome.record.prizeName
            : state.outcome.prizeName;
        statusEl.textContent = \`揭晓结果：\${label}\`;
      } else {
        statusEl.textContent = muted ? "已静音 · 点击按钮开始" : "点击按钮开始体验";
      }
    };

    const controller = createLotteryController({
      durationMs: 1100,
      onEmit: (event) => {
        if (!destroyed) {
          context.emit(event);
        }
      },
      onStateChange: (next) => {
        if (!destroyed) {
          syncView(next);
        }
      },
    });

    const handleButtonClick = (): void => {
      controller.requestDraw();
    };

    actionButton.addEventListener("click", handleButtonClick);
    syncView(controller.getState());

    return {
      start(): void {
        controller.requestDraw();
      },
      pause(): void {
        controller.setPaused(true);
      },
      resume(): void {
        controller.setPaused(false);
      },
      reset(): void {
        controller.reset();
      },
      setMuted(nextMuted: boolean): void {
        muted = nextMuted;
        syncView(controller.getState());
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolve${names.pascal}Skin(nextSkin);
        syncView(controller.getState());
      },
      dispatch(command: ShellCommand): void {
        if (!destroyed) {
          controller.dispatch(command);
        }
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        controller.destroy();
        actionButton.removeEventListener("click", handleButtonClick);
        if (stage.parentElement === context.container) {
          context.container.removeChild(stage);
        }
      },
    };
  },
};

export {
  DEFAULT_${names.upperSnake}_SKIN,
  ${names.camel}Manifest,
  resolve${names.pascal}Skin,
  type ${names.pascal}SkinConfig,
};
`;
  }

  return `import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  bindSkinCssVars,
  createScoreTimer,
  type ScoreTimerSnapshot,
} from "@h5-games/dom-kit";
import {
  DEFAULT_${names.upperSnake}_SKIN,
  ${names.camel}Manifest,
  resolve${names.pascal}Skin,
  type ${names.pascal}SkinConfig,
} from "./manifest.js";

export const ${names.camel}Module: GameModule = {
  manifest: ${names.camel}Manifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    let skin: ${names.pascal}SkinConfig = resolve${names.pascal}Skin(
      context.snapshot.skin,
    );
    let muted = context.muted;
    let destroyed = false;

    const stage = doc.createElement("div");
    stage.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;box-sizing:border-box;border-radius:16px;color:#FFFFFF;text-align:center;";

    const titleEl = doc.createElement("h2");
    titleEl.style.cssText = "margin:0;font-size:24px;font-weight:700;";

    const statusEl = doc.createElement("p");
    statusEl.style.cssText = "margin:0;font-size:14px;opacity:0.9;";

    const actionButton = doc.createElement("button");
    actionButton.type = "button";
    actionButton.style.cssText =
      "border:2px solid transparent;border-radius:999px;padding:12px 28px;font-size:16px;font-weight:700;color:#FFFFFF;cursor:pointer;";

    stage.appendChild(titleEl);
    stage.appendChild(statusEl);
    stage.appendChild(actionButton);
    context.container.textContent = "";
    context.container.appendChild(stage);

    const syncView = (snap: ScoreTimerSnapshot): void => {
      bindSkinCssVars(stage, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      stage.style.background = \`linear-gradient(180deg, \${skin.themeBgTop} 0%, \${skin.themeBgBottom} 100%)\`;
      titleEl.textContent = skin.bannerText;
      titleEl.style.color = skin.accentColor;
      actionButton.style.backgroundColor = skin.themePrimary;
      actionButton.style.borderColor = skin.accentColor;

      if (snap.phase === "playing") {
        actionButton.disabled = false;
        actionButton.textContent = "点击加分 +10";
        statusEl.textContent = \`得分 \${snap.score} · 剩余 \${(snap.remainingMs / 1000).toFixed(1)}s\`;
      } else if (snap.phase === "ended") {
        actionButton.disabled = true;
        actionButton.textContent = skin.actionButtonText;
        statusEl.textContent = \`本局结束，最终得分 \${snap.score}\`;
      } else {
        actionButton.disabled = false;
        actionButton.textContent = skin.actionButtonText;
        statusEl.textContent = muted ? "已静音 · 点击开始挑战" : "点击按钮开始计分挑战";
      }
    };

    const timer = createScoreTimer({
      durationSec: context.snapshot.rules.gameDurationSec ?? 15,
      onEmit: (event) => {
        if (!destroyed) {
          context.emit(event);
        }
      },
      onTick: (snap) => {
        if (!destroyed) {
          syncView(snap);
        }
      },
    });

    const handleButtonClick = (): void => {
      const snap = timer.getSnapshot();
      if (snap.phase === "paused") {
        return;
      }
      if (snap.phase !== "playing") {
        timer.start();
        return;
      }
      timer.addScore(10, snap.combo + 1);
      syncView(timer.getSnapshot());
    };

    actionButton.addEventListener("click", handleButtonClick);
    syncView(timer.getSnapshot());

    return {
      start(): void {
        timer.start();
      },
      pause(): void {
        timer.pause();
      },
      resume(): void {
        timer.resume();
      },
      reset(): void {
        timer.reset();
      },
      setMuted(nextMuted: boolean): void {
        muted = nextMuted;
        syncView(timer.getSnapshot());
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolve${names.pascal}Skin(nextSkin);
        syncView(timer.getSnapshot());
      },
      dispatch(command: ShellCommand): void {
        if (destroyed || command.kind !== "reveal_draw") {
          return;
        }
        const label =
          command.outcome.kind === "win"
            ? command.outcome.record.prizeName
            : command.outcome.prizeName;
        statusEl.textContent = \`抽奖结果：\${label}\`;
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        timer.destroy();
        actionButton.removeEventListener("click", handleButtonClick);
        if (stage.parentElement === context.container) {
          context.container.removeChild(stage);
        }
      },
    };
  },
};

export {
  DEFAULT_${names.upperSnake}_SKIN,
  ${names.camel}Manifest,
  resolve${names.pascal}Skin,
  type ${names.pascal}SkinConfig,
};
`;
}

function buildCanvas2dIndexTs(params: {
  readonly names: IdentifierNames;
  readonly mode: GameMode;
}): string {
  const { names, mode } = params;
  const durationLine =
    mode === "score"
      ? `    const durationSec = context.snapshot.rules.gameDurationSec ?? 15;\n`
      : "";
  const updateBody =
    mode === "lottery"
      ? `        clockSec += dt;
        particles.update(dt);`
      : `        clockSec += dt;
        particles.update(dt);
        if (phase === "running") {
          elapsedSec = Math.min(durationSec, elapsedSec + dt);
          const remainingMs = Math.max(
            0,
            Math.round((durationSec - elapsedSec) * 1000),
          );
          const elapsedMs = Math.round(elapsedSec * 1000);
          if (elapsedSec - lastProgressSec >= 0.2 || remainingMs === 0) {
            lastProgressSec = elapsedSec;
            context.emit({
              kind: "progress",
              remainingMs,
              elapsedMs,
              progress: durationSec > 0 ? Math.min(1, elapsedSec / durationSec) : 1,
            });
          }
          if (elapsedSec >= durationSec) {
            phase = "finished";
            statusText = \`本局结束 · 得分 \${score}\`;
            context.emit({
              kind: "finish",
              score,
              durationMs: Math.round(durationSec * 1000),
              metrics: { taps },
            });
          }
        }`;

  const triggerActionBody =
    mode === "lottery"
      ? `    const triggerAction = (x: number, y: number): void => {
      if (destroyed || paused || phase === "awaiting_draw") {
        return;
      }
      void audio.unlock();
      audio.play("tick");
      particles.burst({ x, y, count: 18, colors: [skin.accentColor, skin.themePrimary, "#FFFFFF"] });
      phase = "awaiting_draw";
      statusText = "正在揭晓结果...";
      context.emit({ kind: "draw_request", source: "wheel_spin" });
      renderFrame();
    };`
      : `    const startRound = (): void => {
      if (destroyed) {
        return;
      }
      paused = false;
      void audio.unlock();
      phase = "running";
      score = 0;
      taps = 0;
      elapsedSec = 0;
      lastProgressSec = 0;
      statusText = "点击画布累计积分";
      audio.play("catch");
      context.emit({
        kind: "progress",
        remainingMs: Math.round(durationSec * 1000),
        elapsedMs: 0,
        progress: 0,
      });
      renderFrame();
    };

    const triggerAction = (x: number, y: number): void => {
      if (destroyed || paused) {
        return;
      }
      if (phase !== "running") {
        startRound();
        return;
      }
      void audio.unlock();
      taps += 1;
      const nextScore = Math.min(2000, score + 10);
      const delta = nextScore - score;
      score = nextScore;
      audio.play("catch");
      particles.burst({ x, y, count: 14, colors: [skin.accentColor, skin.themePrimary, "#FFFFFF"] });
      statusText = \`当前得分 \${score}\`;
      context.emit({ kind: "score", score, delta, combo: taps });
      renderFrame();
    };`;

  const canvasStartCall =
    mode === "lottery"
      ? `triggerAction(${names.camel}Manifest.logicalWidth / 2, ${names.camel}Manifest.logicalHeight * 0.56);`
      : "startRound();";

  const dispatchBody =
    mode === "lottery"
      ? `        if (destroyed) {
          return;
        }
        if (command.kind === "reveal_draw") {
          phase = "idle";
          const label =
            command.outcome.kind === "win"
              ? command.outcome.record.prizeName
              : command.outcome.prizeName;
          audio.play(command.outcome.kind === "win" ? "win" : "lose");
          particles.burst({
            x: ${names.camel}Manifest.logicalWidth / 2,
            y: ${names.camel}Manifest.logicalHeight * 0.45,
            count: 26,
            colors: [skin.accentColor, skin.themePrimary, "#FFFFFF"],
            shapes: ["star", "circle"],
          });
          statusText = \`揭晓结果：\${label}\`;
          context.emit({ kind: "reveal_complete", prizeId: command.prizeId });
          renderFrame();
        }`
      : `        if (destroyed) {
          return;
        }
        if (command.kind === "reveal_draw") {
          const label =
            command.outcome.kind === "win"
              ? command.outcome.record.prizeName
              : command.outcome.prizeName;
          statusText = \`抽奖结果：\${label}\`;
          renderFrame();
        }`;

  const extraVars =
    mode === "score"
      ? `    let score = 0;
    let taps = 0;
    let elapsedSec = 0;
    let lastProgressSec = 0;\n`
      : "";
  const resetExtra =
    mode === "score"
      ? `        score = 0;
        taps = 0;
        elapsedSec = 0;
        lastProgressSec = 0;\n`
      : "";

  return `import {
  AudioController,
  FixedTimestepLoop,
  ParticleSystem,
  createCanvasStage,
  drawBackdrop,
  drawRoundedRectPath,
} from "@h5-games/canvas-kit";
import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  DEFAULT_${names.upperSnake}_SKIN,
  ${names.camel}Manifest,
  resolve${names.pascal}Skin,
  type ${names.pascal}SkinConfig,
} from "./manifest.js";

type CanvasPhase = "idle" | "running" | "awaiting_draw" | "finished";

export const ${names.camel}Module: GameModule = {
  manifest: ${names.camel}Manifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 90 });

${durationLine}    let skin: ${names.pascal}SkinConfig = resolve${names.pascal}Skin(
      context.snapshot.skin,
    );
    let phase: CanvasPhase = "idle";
    let statusText = "点击画布开始互动";
    let clockSec = 0;
${extraVars}    let paused = false;
    let destroyed = false;

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: ${names.camel}Manifest.logicalWidth,
      logicalHeight: ${names.camel}Manifest.logicalHeight,
      fit: "contain",
      ariaLabel: ${names.camel}Manifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerUp: (point) => {
        triggerAction(point.x, point.y);
      },
    });

    const renderFrame = (): void => {
      const ctx = stage.ctx;
      if (!ctx || destroyed) {
        return;
      }
      stage.applyTransform();
      const width = ${names.camel}Manifest.logicalWidth;
      const height = ${names.camel}Manifest.logicalHeight;

      drawBackdrop(ctx, {
        width,
        height,
        topColor: skin.themeBgTop,
        bottomColor: skin.themeBgBottom,
      });

      const pulse = 1 + Math.sin(clockSec * 3) * 0.03;
      const btnWidth = 280 * pulse;
      const btnHeight = 84 * pulse;
      const btnX = (width - btnWidth) / 2;
      const btnY = height * 0.56 - btnHeight / 2;

      ctx.fillStyle = skin.accentColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 44px sans-serif";
      ctx.fillText(skin.bannerText, width / 2, height * 0.28);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "500 28px sans-serif";
      ctx.fillText(statusText, width / 2, height * 0.4);

      drawRoundedRectPath(ctx, btnX, btnY, btnWidth, btnHeight, 42);
      ctx.fillStyle = skin.themePrimary;
      ctx.fill();
      ctx.strokeStyle = skin.accentColor;
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 30px sans-serif";
      ctx.fillText(skin.actionButtonText, width / 2, btnY + btnHeight / 2);

      particles.render(ctx);
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
${updateBody}
      },
      render: () => {
        renderFrame();
      },
    });

${triggerActionBody}

    renderFrame();
    loop.start();

    return {
      start(): void {
        paused = false;
        if (loop.getState() === "idle") {
          loop.start();
        } else {
          loop.resume();
        }
        ${canvasStartCall}
      },
      pause(): void {
        paused = true;
        loop.pause();
      },
      resume(): void {
        paused = false;
        loop.resume();
      },
      reset(): void {
        paused = false;
        phase = "idle";
        statusText = "点击画布开始互动";
        particles.clear();
${resetExtra}        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolve${names.pascal}Skin(nextSkin);
        renderFrame();
      },
      dispatch(command: ShellCommand): void {
${dispatchBody}
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        loop.destroy();
        particles.clear();
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_${names.upperSnake}_SKIN,
  ${names.camel}Manifest,
  resolve${names.pascal}Skin,
  type ${names.pascal}SkinConfig,
};
`;
}

function buildTestTs(params: {
  readonly names: IdentifierNames;
  readonly engineId: EngineId;
  readonly mode: GameMode;
}): string {
  const { names, engineId, mode } = params;
  return `import { describe, expect, it } from "vitest";
import { GameEngineManifestSchema } from "@h5-games/contract";
import {
  DEFAULT_${names.upperSnake}_SKIN,
  ${names.camel}Manifest,
  resolve${names.pascal}Skin,
} from "../src/index.js";

describe(${JSON.stringify(`${engineId} manifest and skin resolution`)}, () => {
  it("conforms to GameEngineManifestSchema with expected metadata", () => {
    const parsed = GameEngineManifestSchema.safeParse(${names.camel}Manifest);
    expect(parsed.success).toBe(true);
    expect(${names.camel}Manifest.engineId).toBe(${JSON.stringify(engineId)});
    expect(${names.camel}Manifest.mode).toBe(${JSON.stringify(mode)});
    expect(${names.camel}Manifest.skinSlots.length).toBeGreaterThan(0);
  });

  it("applies non-empty skin overrides and falls back to defaults", () => {
    const resolved = resolve${names.pascal}Skin({
      themePrimary: "#0284C7",
      actionButtonText: "立即体验",
      bannerText: "   ",
    });

    expect(resolved.themePrimary).toBe("#0284C7");
    expect(resolved.actionButtonText).toBe("立即体验");
    expect(resolved.bannerText).toBe(DEFAULT_${names.upperSnake}_SKIN.bannerText);
    expect(resolved.accentColor).toBe(DEFAULT_${names.upperSnake}_SKIN.accentColor);
  });
});
`;
}

export async function runNewGame(
  options: NewGameOptions,
): Promise<NewGameResult> {
  const rawId = options.id.trim();
  if (!KEBAB_ENGINE_ID_PATTERN.test(rawId)) {
    return {
      ok: false,
      code: "INVALID_ENGINE_ID",
      message: `Invalid --id "${options.id}": must match /^[a-z][a-z0-9-]{1,47}$/ (kebab-case)`,
    };
  }

  const parsedEngineId = EngineIdSchema.safeParse(rawId);
  if (!parsedEngineId.success) {
    return {
      ok: false,
      code: "INVALID_ENGINE_ID",
      message: `Invalid --id "${options.id}": ${parsedEngineId.error.issues[0]?.message ?? "invalid engine id"}`,
    };
  }

  const displayName = options.name.trim();
  if (displayName.length === 0 || displayName.length > 64) {
    return {
      ok: false,
      code: "INVALID_ENGINE_NAME",
      message: "Invalid --name: must be between 1 and 64 non-empty characters",
    };
  }

  const engineId = parsedEngineId.data;
  const renderer: GameRenderer = options.renderer ?? "dom";
  const force = options.force ?? false;
  const root = resolveRepoRoot(options.root);
  const targetDir = path.join(root, "packages", "games", engineId);

  if ((await pathExists(targetDir)) && !force) {
    return {
      ok: false,
      code: "TARGET_EXISTS",
      message: `Target engine directory already exists: ${toPosixRelative(root, targetDir)} (pass --force to overwrite)`,
    };
  }

  const names = deriveIdentifierNames(engineId);
  const packageName = `@h5-games/game-${engineId}`;

  const fileSpecs: readonly { readonly filePath: string; readonly content: string }[] =
    [
      {
        filePath: path.join(targetDir, "package.json"),
        content: buildPackageJson({ engineId, renderer }),
      },
      {
        filePath: path.join(targetDir, "tsconfig.json"),
        content: buildTsConfigJson(),
      },
      {
        filePath: path.join(targetDir, "src", "manifest.ts"),
        content: buildManifestTs({
          names,
          engineId,
          displayName,
          mode: options.mode,
          renderer,
        }),
      },
      {
        filePath: path.join(targetDir, "src", "index.ts"),
        content:
          renderer === "canvas2d"
            ? buildCanvas2dIndexTs({ names, mode: options.mode })
            : buildDomIndexTs({ names, mode: options.mode }),
      },
      {
        filePath: path.join(targetDir, "test", `${engineId}.test.ts`),
        content: buildTestTs({ names, engineId, mode: options.mode }),
      },
    ];

  try {
    for (const spec of fileSpecs) {
      await writeFileAtomic(spec.filePath, spec.content);
    }
  } catch (error) {
    return {
      ok: false,
      code: "WRITE_FAILED",
      message: `Failed to write game package files: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  const nextSteps = [
    `Add "${packageName}": "workspace:*" to apps/h5-player/package.json dependencies.`,
    `Run \`pnpm install\` at the repository root to link ${packageName} (Vite auto-discovers packages/games/* into both C-end player and workbench).`,
    `Generate a starter activity template: \`pnpm game-cli new-template --activity-id act-${engineId}-demo --engine-id ${engineId} --title ${JSON.stringify(displayName)}\``,
    `Validate manifests, templates & boundaries: \`pnpm game-cli validate --strict-warnings\``,
  ];

  return {
    ok: true,
    engineId,
    packageName,
    targetDir,
    files: fileSpecs.map((spec) => toPosixRelative(root, spec.filePath)),
    nextSteps,
  };
}
