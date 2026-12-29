import {
  parseIdempotencyKey,
  type ActivityId,
  type ActivityInitResponse,
  type ActivityQuota,
  type ActivitySnapshot,
  type ApiErrorCode,
  type CreateSessionResponse,
  type DrawResponse,
  type FinishSessionResponse,
  type IdempotencyKey,
  type LeadSubmittedPrizeRecord,
  type PrizeId,
  type PrizeInventoryItem,
} from "@h5-games/contract";

export interface ShellBaseData {
  readonly init: ActivityInitResponse;
  readonly activity: ActivitySnapshot;
  readonly quota: ActivityQuota;
  readonly prizeInventory: readonly PrizeInventoryItem[];
  readonly muted: boolean;
  readonly score: number;
  readonly combo: number;
  readonly remainingMs: number;
}

export type ShellState =
  | {
      readonly kind: "loading";
      readonly activityId: ActivityId;
      readonly muted: boolean;
    }
  | {
      readonly kind: "ready";
      readonly data: ShellBaseData;
    }
  | {
      readonly kind: "playing";
      readonly data: ShellBaseData;
      readonly session: CreateSessionResponse;
    }
  | {
      readonly kind: "settling";
      readonly data: ShellBaseData;
      readonly session: CreateSessionResponse;
      readonly finalScore: number;
      readonly durationMs: number;
    }
  | {
      readonly kind: "settled";
      readonly data: ShellBaseData;
      readonly session: CreateSessionResponse;
      readonly result: FinishSessionResponse;
    }
  | {
      readonly kind: "drawing";
      readonly data: ShellBaseData;
      readonly session: CreateSessionResponse;
      readonly idempotencyKey: IdempotencyKey;
      readonly pendingOutcome: DrawResponse | null;
    }
  | {
      readonly kind: "prize_result";
      readonly data: ShellBaseData;
      readonly draw: DrawResponse;
    }
  | {
      readonly kind: "error";
      readonly activityId: ActivityId;
      readonly message: string;
      readonly code?: ApiErrorCode;
      readonly recoverable: boolean;
      readonly previousData: ShellBaseData | null;
      readonly muted: boolean;
    };

export type ShellAction =
  | {
      readonly type: "init_start";
      readonly activityId: ActivityId;
    }
  | {
      readonly type: "init_success";
      readonly init: ActivityInitResponse;
    }
  | {
      readonly type: "init_error";
      readonly activityId: ActivityId;
      readonly message: string;
      readonly code?: ApiErrorCode;
    }
  | {
      readonly type: "session_started";
      readonly session: CreateSessionResponse;
    }
  | {
      readonly type: "game_score";
      readonly score: number;
      readonly combo: number;
    }
  | {
      readonly type: "game_progress";
      readonly remainingMs: number;
    }
  | {
      readonly type: "game_finished";
      readonly score: number;
      readonly durationMs: number;
    }
  | {
      readonly type: "settle_success";
      readonly result: FinishSessionResponse;
    }
  | {
      readonly type: "draw_started";
      readonly session: CreateSessionResponse;
      readonly idempotencyKey: IdempotencyKey;
    }
  | {
      readonly type: "draw_resolved";
      readonly draw: DrawResponse;
      readonly awaitReveal: boolean;
    }
  | {
      readonly type: "reveal_completed";
    }
  | {
      readonly type: "lead_submitted";
      readonly record: LeadSubmittedPrizeRecord;
    }
  | {
      readonly type: "back_to_ready";
    }
  | {
      readonly type: "operation_failed";
      readonly message: string;
      readonly code?: ApiErrorCode;
      readonly recoverable: boolean;
    }
  | {
      readonly type: "toggle_mute";
    }
  | {
      readonly type: "set_muted";
      readonly muted: boolean;
    }
  | {
      readonly type: "apply_skin_patch";
      readonly skin: Readonly<Record<string, string>>;
    }
  | {
      readonly type: "replace_snapshot";
      readonly snapshot: ActivitySnapshot;
    };

export function createInitialShellState(
  activityId: ActivityId,
  muted = false,
): ShellState {
  return {
    kind: "loading",
    activityId,
    muted,
  };
}

export function getShellData(state: ShellState): ShellBaseData | null {
  switch (state.kind) {
    case "loading":
      return null;
    case "error":
      return state.previousData;
    case "ready":
    case "playing":
    case "settling":
    case "settled":
    case "drawing":
    case "prize_result":
      return state.data;
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}

export function getShellMuted(state: ShellState): boolean {
  switch (state.kind) {
    case "loading":
    case "error":
      return state.muted;
    case "ready":
    case "playing":
    case "settling":
    case "settled":
    case "drawing":
    case "prize_result":
      return state.data.muted;
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}

function getDefaultDurationMs(activity: ActivitySnapshot): number {
  return (activity.rules.gameDurationSec ?? 25) * 1000;
}

function decrementPrizeInventory(
  inventory: readonly PrizeInventoryItem[],
  prizeId: PrizeId,
): readonly PrizeInventoryItem[] {
  return inventory.map((item) => {
    if (item.prizeId !== prizeId || item.remainingStock === null) {
      return item;
    }
    return {
      ...item,
      remainingStock: Math.max(0, item.remainingStock - 1),
    };
  });
}

function mapStateData(
  state: ShellState,
  updater: (data: ShellBaseData) => ShellBaseData,
): ShellState {
  switch (state.kind) {
    case "loading":
      return state;
    case "error":
      return state.previousData
        ? { ...state, previousData: updater(state.previousData) }
        : state;
    case "ready":
    case "playing":
    case "settling":
    case "settled":
    case "drawing":
    case "prize_result":
      return {
        ...state,
        data: updater(state.data),
      };
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}

export function createFreshIdempotencyKey(prefix = "draw"): IdempotencyKey {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return parseIdempotencyKey(`${prefix}-${rand}`);
}

export function shellReducer(
  state: ShellState,
  action: ShellAction,
): ShellState {
  switch (action.type) {
    case "init_start": {
      return {
        kind: "loading",
        activityId: action.activityId,
        muted: getShellMuted(state),
      };
    }

    case "init_success": {
      const muted = getShellMuted(state);
      return {
        kind: "ready",
        data: {
          init: action.init,
          activity: action.init.activity,
          quota: action.init.quota,
          prizeInventory: action.init.prizeInventory,
          muted,
          score: 0,
          combo: 0,
          remainingMs: getDefaultDurationMs(action.init.activity),
        },
      };
    }

    case "init_error": {
      return {
        kind: "error",
        activityId: action.activityId,
        message: action.message,
        code: action.code,
        recoverable: true,
        previousData: null,
        muted: getShellMuted(state),
      };
    }

    case "session_started": {
      if (state.kind !== "ready" && state.kind !== "settled") {
        return state;
      }
      const nextData: ShellBaseData = {
        ...state.data,
        quota: {
          ...state.data.quota,
          remainingPlaysToday: action.session.remainingPlaysToday,
          totalPlaysUsed: state.data.quota.totalPlaysUsed + 1,
        },
        score: 0,
        combo: 0,
        remainingMs: getDefaultDurationMs(state.data.activity),
      };
      return {
        kind: "playing",
        data: nextData,
        session: action.session,
      };
    }

    case "game_score": {
      if (state.kind !== "playing") {
        return state;
      }
      return {
        ...state,
        data: {
          ...state.data,
          score: action.score,
          combo: action.combo,
        },
      };
    }

    case "game_progress": {
      if (state.kind !== "playing") {
        return state;
      }
      return {
        ...state,
        data: {
          ...state.data,
          remainingMs: Math.max(0, action.remainingMs),
        },
      };
    }

    case "game_finished": {
      if (state.kind !== "playing") {
        return state;
      }
      return {
        kind: "settling",
        data: {
          ...state.data,
          score: action.score,
          remainingMs: 0,
        },
        session: state.session,
        finalScore: action.score,
        durationMs: action.durationMs,
      };
    }

    case "settle_success": {
      if (state.kind !== "settling") {
        return state;
      }
      return {
        kind: "settled",
        data: {
          ...state.data,
          score: action.result.acceptedScore,
        },
        session: state.session,
        result: action.result,
      };
    }

    case "draw_started": {
      if (
        state.kind !== "ready" &&
        state.kind !== "settled" &&
        state.kind !== "playing"
      ) {
        return state;
      }
      const incrementUsed = state.kind === "ready" ? 1 : 0;
      const nextData: ShellBaseData = {
        ...state.data,
        quota: {
          ...state.data.quota,
          remainingPlaysToday: action.session.remainingPlaysToday,
          totalPlaysUsed: state.data.quota.totalPlaysUsed + incrementUsed,
        },
      };
      return {
        kind: "drawing",
        data: nextData,
        session: action.session,
        idempotencyKey: action.idempotencyKey,
        pendingOutcome: null,
      };
    }

    case "draw_resolved": {
      if (state.kind !== "drawing") {
        return state;
      }
      const nextInventory =
        action.draw.outcome.kind === "win" && !action.draw.replayed
          ? decrementPrizeInventory(
              state.data.prizeInventory,
              action.draw.outcome.record.prizeId,
            )
          : state.data.prizeInventory;

      const nextData: ShellBaseData = {
        ...state.data,
        quota: {
          ...state.data.quota,
          remainingPlaysToday: action.draw.remainingPlaysToday,
        },
        prizeInventory: nextInventory,
      };

      if (action.awaitReveal) {
        return {
          ...state,
          data: nextData,
          pendingOutcome: action.draw,
        };
      }

      return {
        kind: "prize_result",
        data: nextData,
        draw: action.draw,
      };
    }

    case "reveal_completed": {
      if (state.kind !== "drawing" || state.pendingOutcome === null) {
        return state;
      }
      return {
        kind: "prize_result",
        data: state.data,
        draw: state.pendingOutcome,
      };
    }

    case "lead_submitted": {
      if (
        state.kind !== "prize_result" ||
        state.draw.outcome.kind !== "win" ||
        state.draw.outcome.record.recordId !== action.record.recordId
      ) {
        return state;
      }
      return {
        ...state,
        draw: {
          ...state.draw,
          outcome: {
            kind: "win",
            record: action.record,
          },
        },
      };
    }

    case "back_to_ready": {
      const data = getShellData(state);
      if (!data) {
        return state;
      }
      return {
        kind: "ready",
        data: {
          ...data,
          score: 0,
          combo: 0,
          remainingMs: getDefaultDurationMs(data.activity),
        },
      };
    }

    case "operation_failed": {
      const previousData = getShellData(state);
      const activityId =
        state.kind === "loading" || state.kind === "error"
          ? state.activityId
          : state.data.activity.activityId;
      return {
        kind: "error",
        activityId,
        message: action.message,
        code: action.code,
        recoverable: action.recoverable,
        previousData,
        muted: getShellMuted(state),
      };
    }

    case "toggle_mute": {
      const nextMuted = !getShellMuted(state);
      if (state.kind === "loading" || state.kind === "error") {
        return {
          ...state,
          muted: nextMuted,
          ...(state.kind === "error" && state.previousData
            ? { previousData: { ...state.previousData, muted: nextMuted } }
            : {}),
        };
      }
      return mapStateData(state, (data) => ({ ...data, muted: nextMuted }));
    }

    case "set_muted": {
      if (state.kind === "loading" || state.kind === "error") {
        return {
          ...state,
          muted: action.muted,
          ...(state.kind === "error" && state.previousData
            ? { previousData: { ...state.previousData, muted: action.muted } }
            : {}),
        };
      }
      return mapStateData(state, (data) => ({ ...data, muted: action.muted }));
    }

    case "apply_skin_patch": {
      return mapStateData(state, (data) => ({
        ...data,
        activity: {
          ...data.activity,
          skin: {
            ...data.activity.skin,
            ...action.skin,
          },
        },
      }));
    }

    case "replace_snapshot": {
      return mapStateData(state, (data) => ({
        ...data,
        activity: action.snapshot,
        remainingMs: getDefaultDurationMs(action.snapshot),
      }));
    }

    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}
