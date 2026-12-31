import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  createLinkMatchController,
  type LinkMatchStatus,
} from "./controller.js";
import {
  linkMatchEngineParamsSchema,
  linkMatchManifest,
  resolveLinkMatchSkin,
} from "./manifest.js";
import { createLinkMatchView } from "./view.js";

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export function shouldAcceptLinkMatchKey(
  status: LinkMatchStatus,
  paused: boolean,
  target?:
    | EventTarget
    | {
        tagName?: string;
        isContentEditable?: boolean;
        dataset?: Record<string, string | undefined>;
        getAttribute?: (name: string) => string | null;
        closest?: (selector: string) => unknown;
      }
    | null,
): boolean {
  if (paused || status !== "running") return false;
  if (target && typeof target === "object") {
    if ("isContentEditable" in target && Boolean(target.isContentEditable)) {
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
      "lmR" in target.dataset &&
      target.dataset.lmR !== undefined;
    if (!isGridTile) {
      if (tag === "BUTTON" || tag === "A") return false;
      if (
        "getAttribute" in target &&
        typeof target.getAttribute === "function" &&
        target.getAttribute("role")?.toLowerCase() === "button"
      ) {
        return false;
      }
      if (
        "closest" in target &&
        typeof target.closest === "function" &&
        target.closest(
          "button:not([data-lm-r]),a,[role='button'],input,textarea,select,[contenteditable]",
        )
      ) {
        return false;
      }
    }
  }
  return true;
}

export const linkMatchModule: GameModule = {
  manifest: linkMatchManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const durationSec = context.snapshot.rules.gameDurationSec ?? 45;
    const parsed = linkMatchEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const matchPoints = parsed.success ? (parsed.data.matchPoints ?? 15) : 15;
    const clearBonus = parsed.success ? (parsed.data.clearBonus ?? 60) : 60;

    let destroyed = false;
    let paused = false;
    let view: ReturnType<typeof createLinkMatchView> | null = null;
    let keyListener: ((ev: KeyboardEvent) => void) | null = null;
    let focusR = 0;
    let focusC = 0;

    const controller = createLinkMatchController({
      durationSec,
      matchPoints,
      clearBonus,
      onEvent: (ev) => {
        if (destroyed) return;
        const snap = controller.getSnapshot();
        if (ev.kind !== "tick") {
          view?.render(snap);
        }
        if (ev.kind === "match") {
          if (ev.delta !== 0) {
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.delta,
              combo: ev.combo,
            });
          }
        } else if (ev.kind === "miss") {
          context.emit({
            kind: "score",
            score: snap.score,
            delta: 0,
            combo: snap.combo,
          });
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

    view = createLinkMatchView(
      context.container,
      resolveLinkMatchSkin(context.snapshot.skin),
      {
        onSelect: (r, c) => {
          if (paused || destroyed) return;
          focusR = r;
          focusC = c;
          controller.selectCell(r, c);
        },
      },
    );
    view.render(controller.getSnapshot());

    if (typeof window !== "undefined") {
      keyListener = (ev: KeyboardEvent) => {
        if (destroyed) return;
        const snap = controller.getSnapshot();
        if (
          !shouldAcceptLinkMatchKey(snap.status, paused, ev.target)
        ) {
          return;
        }
        if (ev.key === "ArrowUp") {
          ev.preventDefault();
          focusR = (focusR + 5) % 6;
          view?.focusCell(focusR, focusC);
        } else if (ev.key === "ArrowDown") {
          ev.preventDefault();
          focusR = (focusR + 1) % 6;
          view?.focusCell(focusR, focusC);
        } else if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          focusC = (focusC + 5) % 6;
          view?.focusCell(focusR, focusC);
        } else if (ev.key === "ArrowRight") {
          ev.preventDefault();
          focusC = (focusC + 1) % 6;
          view?.focusCell(focusR, focusC);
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
        if (destroyed) return;
        paused = true;
        controller.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        controller.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        controller.reset();
      },
      setMuted(_muted: boolean): void {
        // DOM visual feedback only
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) view?.applySkin(resolveLinkMatchSkin(nextSkin));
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
  createLinkMatchController,
  findLinkPath,
  hasAnyValidLink,
  type CellPos,
  type LinkMatchController,
  type LinkMatchEvent,
  type LinkMatchSnapshot,
  type LinkMatchStatus,
} from "./controller.js";
export {
  DEFAULT_LINK_MATCH_SKIN,
  engineParamsSchema,
  linkMatchEngineParamsSchema,
  linkMatchManifest,
  resolveLinkMatchSkin,
  type LinkMatchEngineParams,
  type LinkMatchSkin,
} from "./manifest.js";
