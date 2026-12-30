import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { WishTreeController } from "./controller.js";
import {
  resolveWishTreeSkin,
  wishTreeEngineParamsSchema,
  wishTreeManifest,
} from "./manifest.js";
import { createWishTreeView } from "./view.js";

export const wishTreeModule: GameModule = {
  manifest: wishTreeManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsed = wishTreeEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const unfurlDurationMs = parsed.success
      ? (parsed.data.unfurlDurationMs ?? 1200)
      : 1200;

    let destroyed = false;
    let view: ReturnType<typeof createWishTreeView> | null = null;

    const controller = new WishTreeController({
      prizes: context.snapshot.prizes,
      unfurlDurationMs,
      onEmit: (event) => {
        if (!destroyed) {
          context.emit(event);
        }
      },
      onStateChange: (nextState) => {
        if (!destroyed) {
          view?.renderState(nextState);
        }
      },
    });

    view = createWishTreeView({
      container: context.container,
      unfurlDurationMs,
      initialSkin: resolveWishTreeSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onWish: (ribbonIndex) => {
        controller.requestWish(ribbonIndex);
      },
    });

    return {
      start(): void {
        controller.requestWish();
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
      setMuted(_muted: boolean): void {
        // DOM lottery visual feedback only
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveWishTreeSkin(nextSkin));
        }
      },
      dispatch(command: ShellCommand): void {
        if (!destroyed) {
          controller.dispatch(command);
        }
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
  WISH_RIBBON_COUNT,
  WishTreeController,
  resolveWishPrizeDisplay,
  resolveWishRibbonIndex,
  type WishTreeControllerOptions,
  type WishTreeState,
} from "./controller.js";
export {
  DEFAULT_WISH_TREE_SKIN,
  engineParamsSchema,
  resolveWishTreeSkin,
  wishTreeEngineParamsSchema,
  wishTreeManifest,
  type WishTreeEngineParams,
  type WishTreeSkinConfig,
} from "./manifest.js";
