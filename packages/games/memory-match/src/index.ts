import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { createMemoryMatchController } from "./controller.js";
import {
  memoryMatchEngineParamsSchema,
  memoryMatchManifest,
  resolveMemoryMatchSkin,
} from "./manifest.js";
import { createMemoryMatchView } from "./view.js";

export const memoryMatchModule: GameModule = {
  manifest: memoryMatchManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const durationSec = context.snapshot.rules.gameDurationSec ?? 40;
    const parsed = memoryMatchEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsed.success ? parsed.data : {};

    let destroyed = false;
    let view: ReturnType<typeof createMemoryMatchView> | null = null;

    const controller = createMemoryMatchController({
      durationSec,
      ...(params.pairPoints !== undefined ? { pairPoints: params.pairPoints } : {}),
      ...(params.clearBonus !== undefined ? { clearBonus: params.clearBonus } : {}),
      ...(params.peekMs !== undefined ? { peekMs: params.peekMs } : {}),
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (snap) => {
        if (!destroyed) view?.renderState(snap);
      },
    });

    view = createMemoryMatchView({
      container: context.container,
      initialSkin: resolveMemoryMatchSkin(context.snapshot.skin),
      initialState: controller.getSnapshot(),
      onFlip: (index) => {
        controller.flipCard(index);
      },
    });

    return {
      start(): void {
        if (!destroyed) controller.start();
      },
      pause(): void {
        controller.pause();
      },
      resume(): void {
        controller.resume();
      },
      reset(): void {
        controller.reset();
      },
      setMuted(_muted: boolean): void {
        // DOM visual feedback only
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) view?.applySkin(resolveMemoryMatchSkin(nextSkin));
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        controller.destroy();
        view?.destroy();
        view = null;
      },
    };
  },
};

export {
  createMemoryMatchController,
  type MemoryCard,
  type MemoryMatchController,
  type MemoryMatchControllerOptions,
  type MemoryMatchSnapshot,
  type MemoryMatchStatus,
} from "./controller.js";
export {
  DEFAULT_MEMORY_MATCH_SKIN,
  engineParamsSchema,
  memoryMatchEngineParamsSchema,
  memoryMatchManifest,
  resolveMemoryMatchSkin,
  type MemoryMatchEngineParams,
  type MemoryMatchSkinConfig,
} from "./manifest.js";
