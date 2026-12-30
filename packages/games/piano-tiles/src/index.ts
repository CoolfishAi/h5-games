import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { PianoTilesController } from "./controller.js";
import {
  pianoTilesEngineParamsSchema,
  pianoTilesManifest,
  resolvePianoTilesSkin,
} from "./manifest.js";
import { createPianoTilesView } from "./view.js";

export const pianoTilesModule: GameModule = {
  manifest: pianoTilesManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = pianoTilesEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 20;

    let destroyed = false;
    let view: ReturnType<typeof createPianoTilesView> | null = null;

    const controller = new PianoTilesController({
      durationSec,
      ...(params.pointsPerTile !== undefined
        ? { pointsPerTile: params.pointsPerTile }
        : {}),
      ...(params.wrongTilePenalty !== undefined
        ? { wrongTilePenalty: params.wrongTilePenalty }
        : {}),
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

    view = createPianoTilesView({
      container: context.container,
      initialSkin: resolvePianoTilesSkin(context.snapshot.skin),
      initialState: controller.getState(),
      isActive: () => controller.isActive(),
      onTapLane: (lane) => {
        controller.tapLane(lane);
      },
    });

    return {
      start(): void {
        controller.start();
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
        // Handled by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolvePianoTilesSkin(nextSkin));
        }
      },
      dispatch(_command: ShellCommand): void {
        // Score mode handled by shell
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
  PianoTilesController,
  type PianoTilesControllerOptions,
  type PianoTilesState,
} from "./controller.js";
export {
  DEFAULT_PIANO_TILES_SKIN,
  engineParamsSchema,
  pianoTilesEngineParamsSchema,
  pianoTilesManifest,
  resolvePianoTilesSkin,
  type PianoTilesEngineParams,
  type PianoTilesSkinConfig,
} from "./manifest.js";
