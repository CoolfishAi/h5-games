import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  createSlidingPuzzleController,
  type SlideDirection,
  type SlidingPuzzleStatus,
} from "./controller.js";
import {
  resolveSlidingPuzzleSkin,
  slidingPuzzleEngineParamsSchema,
  slidingPuzzleManifest,
} from "./manifest.js";
import { createSlidingPuzzleView } from "./view.js";

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export function shouldAcceptSlidingPuzzleKey(
  status: SlidingPuzzleStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (paused || status !== "running") return false;
  if (target && typeof target === "object") {
    if ("isContentEditable" in target && target.isContentEditable === true) {
      return false;
    }
    const tag =
      "tagName" in target && typeof target.tagName === "string"
        ? target.tagName.toUpperCase()
        : "";
    if (EDITABLE_TAGS.has(tag)) return false;
  }
  return true;
}

const KEY_TO_DIR: Record<string, SlideDirection> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

export const slidingPuzzleModule: GameModule = {
  manifest: slidingPuzzleManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const durationSec = context.snapshot.rules.gameDurationSec ?? 45;
    const parsed = slidingPuzzleEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const clearPoints = parsed.success ? (parsed.data.clearPoints ?? 80) : 80;
    const shuffleSteps = parsed.success ? (parsed.data.shuffleSteps ?? 16) : 16;

    let destroyed = false;
    let paused = false;
    let view: ReturnType<typeof createSlidingPuzzleView> | null = null;
    let keyListener: ((ev: KeyboardEvent) => void) | null = null;

    const controller = createSlidingPuzzleController({
      durationSec,
      clearPoints,
      shuffleSteps,
      onEvent: (ev) => {
        if (destroyed) return;
        const snap = controller.getSnapshot();
        if (ev.kind !== "tick") {
          view?.render(snap);
        }
        if (ev.kind === "slide") {
          if (ev.delta !== 0) {
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.delta,
              combo: snap.clears,
            });
          }
        } else if (ev.kind === "clear") {
          if (ev.delta !== 0) {
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.delta,
              combo: ev.clears,
            });
          }
        } else if (ev.kind === "tick") {
          const elapsedMs = snap.durationMs - ev.remainingMs;
          context.emit({
            kind: "progress",
            remainingMs: ev.remainingMs,
            elapsedMs,
            progress: Math.min(1, elapsedMs / Math.max(1, snap.durationMs)),
          });
        } else if (ev.kind === "finish") {
          context.emit({
            kind: "finish",
            score: ev.score,
            durationMs: ev.durationMs,
            metrics: ev.metrics,
          });
        }
      },
    });

    view = createSlidingPuzzleView(
      context.container,
      resolveSlidingPuzzleSkin(context.snapshot.skin),
      {
        onSlide: (index) => {
          if (!paused && !destroyed) controller.slideTile(index);
        },
        onTogglePeek: () => {
          if (destroyed) return;
          controller.setPeek(!controller.getSnapshot().peeking);
        },
      },
    );
    view.render(controller.getSnapshot());

    if (typeof window !== "undefined") {
      keyListener = (ev: KeyboardEvent) => {
        if (destroyed) return;
        const snap = controller.getSnapshot();
        if (!shouldAcceptSlidingPuzzleKey(snap.status, paused, ev.target)) {
          return;
        }
        const dir = KEY_TO_DIR[ev.key];
        if (dir) {
          ev.preventDefault();
          controller.slideDirection(dir);
        }
      };
      window.addEventListener("keydown", keyListener);
    }

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        controller.start();
        const snap = controller.getSnapshot();
        context.emit({
          kind: "progress",
          remainingMs: snap.remainingMs,
          elapsedMs: 0,
          progress: 0,
        });
      },
      pause(): void {
        paused = true;
        controller.pause();
      },
      resume(): void {
        paused = false;
        controller.resume();
      },
      reset(): void {
        paused = false;
        controller.reset();
      },
      setMuted(_muted: boolean): void {
        // DOM visual feedback only
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) view?.applySkin(resolveSlidingPuzzleSkin(nextSkin));
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        if (keyListener && typeof window !== "undefined") {
          window.removeEventListener("keydown", keyListener);
          keyListener = null;
        }
        controller.destroy();
        view?.destroy();
        view = null;
      },
    };
  },
};

export {
  createShuffledBoard,
  createSlidingPuzzleController,
  isSolvable3x3,
  isSolved3x3,
  type SlideDirection,
  type SlidingPuzzleController,
  type SlidingPuzzleEvent,
  type SlidingPuzzleSnapshot,
  type SlidingPuzzleStatus,
} from "./controller.js";
export {
  DEFAULT_SLIDING_PUZZLE_SKIN,
  engineParamsSchema,
  resolveSlidingPuzzleSkin,
  slidingPuzzleEngineParamsSchema,
  slidingPuzzleManifest,
  type SlidingPuzzleEngineParams,
  type SlidingPuzzleSkin,
} from "./manifest.js";
