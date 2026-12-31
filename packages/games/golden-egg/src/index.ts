import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { GoldenEggController } from "./controller.js";
import {
  goldenEggEngineParamsSchema,
  goldenEggManifest,
  resolveGoldenEggSkin,
} from "./manifest.js";
import { createGoldenEggView } from "./view.js";

export const goldenEggModule: GameModule = {
  manifest: goldenEggManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = goldenEggEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const eggCount = params.eggCount ?? 3;
    let skin = resolveGoldenEggSkin(context.snapshot.skin);
    let destroyed = false;
    let viewHandle: ReturnType<typeof createGoldenEggView> | null = null;

    const controller = new GoldenEggController({
      eggCount,
      crackDurationMs: params.crackDurationMs ?? 1100,
      onEmit: (event) => {
        if (!destroyed) {
          context.emit(event);
        }
      },
      onStateChange: (nextState) => {
        if (!destroyed) {
          viewHandle?.renderState(nextState);
        }
      },
    });

    viewHandle = createGoldenEggView({
      container: context.container,
      eggCount,
      initialSkin: skin,
      initialState: controller.getState(),
      onSelectEgg: (eggIndex) => {
        if (!destroyed) {
          controller.smashEgg(eggIndex);
        }
      },
    });

    return {
      start(): void {
        if (!destroyed) {
          controller.smashEgg();
        }
      },
      pause(): void {
        if (!destroyed) {
          controller.setPaused(true);
        }
      },
      resume(): void {
        if (!destroyed) {
          controller.setPaused(false);
        }
      },
      reset(): void {
        if (!destroyed) {
          controller.reset();
        }
      },
      setMuted(_muted: boolean): void {
        // Pure visual DOM motion.
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) {
          return;
        }
        skin = resolveGoldenEggSkin(nextSkin);
        viewHandle?.applySkin(skin);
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
        viewHandle?.destroy();
        viewHandle = null;
      },
    };
  },
};

export * from "./manifest.js";
export * from "./controller.js";
