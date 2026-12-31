import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { GashaponController } from "./controller.js";
import {
  gashaponEngineParamsSchema,
  gashaponManifest,
  resolveGashaponSkin,
} from "./manifest.js";
import { createGashaponView } from "./view.js";

export const gashaponModule: GameModule = {
  manifest: gashaponManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = gashaponEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    let skin = resolveGashaponSkin(context.snapshot.skin);
    let destroyed = false;
    let viewHandle: ReturnType<typeof createGashaponView> | null = null;

    const controller = new GashaponController({
      shakeDurationMs: params.shakeDurationMs ?? 1400,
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

    viewHandle = createGashaponView({
      container: context.container,
      initialSkin: skin,
      initialState: controller.getState(),
      onTurnCrank: () => {
        if (!destroyed) {
          controller.turnCrank();
        }
      },
    });

    return {
      start(): void {
        if (!destroyed) {
          controller.turnCrank();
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
        // Pure visual capsule motion.
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) {
          return;
        }
        skin = resolveGashaponSkin(nextSkin);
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
