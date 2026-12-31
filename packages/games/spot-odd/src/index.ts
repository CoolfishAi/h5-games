import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  createSpotOddController,
  type SpotOddStatus,
} from "./controller.js";
import {
  resolveSpotOddSkin,
  spotOddEngineParamsSchema,
  spotOddManifest,
} from "./manifest.js";
import { createSpotOddView } from "./view.js";

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export function shouldAcceptSpotOddKey(
  status: SpotOddStatus,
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
    const isGridTile =
      "dataset" in target &&
      typeof target.dataset === "object" &&
      target.dataset !== null &&
      "soIndex" in target.dataset &&
      target.dataset.soIndex !== undefined;
    if (!isGridTile) {
      if (tag === "BUTTON" || tag === "A") return false;
      if (
        "getAttribute" in target &&
        typeof target.getAttribute === "function" &&
        String(target.getAttribute("role") ?? "").toLowerCase() === "button"
      ) {
        return false;
      }
      if (
        "closest" in target &&
        typeof target.closest === "function" &&
        target.closest(
          "button:not([data-so-index]),a,[role='button'],input,textarea,select,[contenteditable]",
        )
      ) {
        return false;
      }
    }
  }
  return true;
}

export const spotOddModule: GameModule = {
  manifest: spotOddManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsed = spotOddEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const roundPoints = parsed.success ? (parsed.data.roundPoints ?? 15) : 15;
    const wrongPenalty = parsed.success ? (parsed.data.wrongPenalty ?? 5) : 5;

    let destroyed = false;
    let paused = false;
    let view: ReturnType<typeof createSpotOddView> | null = null;
    let keyListener: ((ev: KeyboardEvent) => void) | null = null;
    let focusIndex = 0;

    const controller = createSpotOddController({
      durationSec,
      roundPoints,
      wrongPenalty,
      onEvent: (ev) => {
        if (destroyed) return;
        const snap = controller.getSnapshot();
        if (ev.kind !== "tick") {
          view?.render(snap);
        }
        if (ev.kind === "hit") {
          focusIndex = Math.min(focusIndex, snap.cells.length - 1);
          if (ev.delta !== 0) {
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.delta,
              combo: ev.combo,
            });
          }
        } else if (ev.kind === "wrong") {
          if (ev.delta !== 0) {
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.delta,
              combo: 0,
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

    view = createSpotOddView(
      context.container,
      resolveSpotOddSkin(context.snapshot.skin),
      {
        onPick: (index) => {
          if (paused || destroyed) return;
          focusIndex = index;
          controller.pickCell(index);
        },
      },
    );
    view.render(controller.getSnapshot());

    if (typeof window !== "undefined") {
      keyListener = (ev: KeyboardEvent) => {
        if (destroyed) return;
        const snap = controller.getSnapshot();
        if (!shouldAcceptSpotOddKey(snap.status, paused, ev.target)) {
          return;
        }
        const n = snap.gridSize;
        const total = n * n;
        if (ev.key === "ArrowUp") {
          ev.preventDefault();
          focusIndex = (focusIndex - n + total) % total;
          view?.focusIndex(focusIndex);
        } else if (ev.key === "ArrowDown") {
          ev.preventDefault();
          focusIndex = (focusIndex + n) % total;
          view?.focusIndex(focusIndex);
        } else if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          focusIndex = (focusIndex - 1 + total) % total;
          view?.focusIndex(focusIndex);
        } else if (ev.key === "ArrowRight") {
          ev.preventDefault();
          focusIndex = (focusIndex + 1) % total;
          view?.focusIndex(focusIndex);
        }
      };
      window.addEventListener("keydown", keyListener);
    }

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        focusIndex = 0;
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
        focusIndex = 0;
        controller.reset();
      },
      setMuted(_muted: boolean): void {
        // DOM visual feedback only
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) view?.applySkin(resolveSpotOddSkin(nextSkin));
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
  createSpotOddController,
  gridSizeForRound,
  type SpotOddController,
  type SpotOddEvent,
  type SpotOddSnapshot,
  type SpotOddStatus,
} from "./controller.js";
export {
  DEFAULT_SPOT_ODD_SKIN,
  engineParamsSchema,
  resolveSpotOddSkin,
  spotOddEngineParamsSchema,
  spotOddManifest,
  type SpotOddEngineParams,
  type SpotOddSkin,
} from "./manifest.js";
