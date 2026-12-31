import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { FlipCardController } from "./controller.js";
import {
  flipCardEngineParamsSchema,
  flipCardManifest,
  resolveFlipCardSkin,
} from "./manifest.js";
import { createFlipCardView } from "./view.js";

export const flipCardModule: GameModule = {
  manifest: flipCardManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = flipCardEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const cardCount = params.cardCount ?? 6;
    let skin = resolveFlipCardSkin(context.snapshot.skin);
    let destroyed = false;
    let viewHandle: ReturnType<typeof createFlipCardView> | null = null;

    const controller = new FlipCardController({
      cardCount,
      flipDurationMs: params.flipDurationMs ?? 950,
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

    viewHandle = createFlipCardView({
      container: context.container,
      cardCount,
      initialSkin: skin,
      initialState: controller.getState(),
      onSelectCard: (cardIndex) => {
        if (!destroyed) {
          controller.selectCard(cardIndex);
        }
      },
    });

    return {
      start(): void {
        if (!destroyed) {
          controller.selectCard();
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
        // Pure visual 3D card motion.
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) {
          return;
        }
        skin = resolveFlipCardSkin(nextSkin);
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
