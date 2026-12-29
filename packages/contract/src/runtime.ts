import { z } from "zod";
import type { DrawOutcome } from "./api.js";
import {
  ActivitySnapshotSchema,
  type ActivitySnapshot,
  type GameEngineManifest,
  type HostEnv,
} from "./domain.js";
import { ActivityIdSchema, type PrizeId } from "./ids.js";

export type GameEvent =
  | {
      readonly kind: "progress";
      readonly remainingMs: number;
      readonly elapsedMs: number;
      readonly progress: number;
    }
  | {
      readonly kind: "score";
      readonly score: number;
      readonly delta: number;
      readonly combo?: number;
    }
  | {
      readonly kind: "finish";
      readonly score: number;
      readonly durationMs: number;
      readonly metrics?: Readonly<Record<string, number>>;
    }
  | {
      readonly kind: "draw_request";
      readonly source: "wheel_spin" | "post_game";
    }
  | {
      readonly kind: "reveal_complete";
      readonly prizeId: PrizeId | null;
    }
  | {
      readonly kind: "error";
      readonly code: string;
      readonly message: string;
      readonly recoverable: boolean;
    };

export type ShellCommand = {
  readonly kind: "reveal_draw";
  readonly prizeId: PrizeId | null;
  readonly outcome: DrawOutcome;
};

export interface GameRuntimeContext {
  readonly container: HTMLElement;
  readonly snapshot: ActivitySnapshot;
  readonly hostEnv: HostEnv;
  readonly muted: boolean;
  readonly emit: (event: GameEvent) => void;
}

export interface GameRuntime {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  setMuted(muted: boolean): void;
  applySkin(skin: Readonly<Record<string, string>>): void;
  dispatch(command: ShellCommand): void;
  destroy(): void;
}

export interface GameModule {
  readonly manifest: GameEngineManifest;
  mount(context: GameRuntimeContext): GameRuntime | Promise<GameRuntime>;
}

export const EditorPreviewMessageSchema = z.discriminatedUnion("type", [
  z.object({
    source: z.literal("h5-games-editor"),
    type: z.literal("skin_patch"),
    activityId: ActivityIdSchema.optional(),
    skin: z.record(z.string(), z.string()),
  }),
  z.object({
    source: z.literal("h5-games-editor"),
    type: z.literal("snapshot_replace"),
    snapshot: ActivitySnapshotSchema,
  }),
  z.object({
    source: z.literal("h5-games-editor"),
    type: z.literal("reset_game"),
  }),
]);
export type EditorPreviewMessage = z.infer<typeof EditorPreviewMessageSchema>;
