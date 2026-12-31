import type {
  ActivityId,
  ActivitySnapshot,
  HostEnv,
  IdempotencyKey,
  ParticipantId,
  PlayToken,
  SessionId,
} from "@h5-games/contract";
import { fail, ok, type StoreResult } from "./errors.js";

interface BasePlaySession {
  readonly sessionId: SessionId;
  readonly activityId: ActivityId;
  readonly participantId: ParticipantId;
  readonly displayName: string;
  readonly hostEnv: HostEnv;
  readonly playToken: PlayToken;
  readonly issuedAtMs: number;
  readonly expiresAtMs: number;
}

export interface ActivePlaySession extends BasePlaySession {
  readonly state: "active";
}

export interface FinishedPlaySession extends BasePlaySession {
  readonly state: "finished";
  readonly acceptedScore: number;
  readonly durationMs: number;
  readonly eligibleForDraw: boolean;
  readonly finishedAtMs: number;
}

export interface DrawnPlaySession extends BasePlaySession {
  readonly state: "drawn";
  readonly drawId: string;
  readonly idempotencyKey: IdempotencyKey;
  readonly drawnAtMs: number;
  readonly acceptedScore?: number;
  readonly durationMs?: number;
  readonly eligibleForDraw?: boolean;
  readonly finishedAtMs?: number;
}

export type PlaySession =
  | ActivePlaySession
  | FinishedPlaySession
  | DrawnPlaySession;

export const MIN_SCORING_DURATION_MS = 1500;
export const MAX_PLAUSIBLE_SCORE = 2000;
export const MAX_PLAUSIBLE_DURATION_MS = 3_600_000;
export const MAX_CLIENT_DURATION_DRIFT_MS = 5000;

export function validateScoreSubmission(input: {
  readonly score: number;
  readonly durationMs: number;
  readonly serverElapsedMs: number;
}): StoreResult<{ readonly acceptedScore: number }> {
  if (input.score > MAX_PLAUSIBLE_SCORE) {
    return fail({
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Submitted score exceeds maximum plausible threshold",
      details: {
        score: input.score,
        maxScore: MAX_PLAUSIBLE_SCORE,
      },
    });
  }

  if (input.score > 0 && input.durationMs < MIN_SCORING_DURATION_MS) {
    return fail({
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Score/duration ratio failed anti-cheat verification",
      details: {
        score: input.score,
        durationMs: input.durationMs,
        minDurationMs: MIN_SCORING_DURATION_MS,
      },
    });
  }

  if (input.score > 0 && input.serverElapsedMs < MIN_SCORING_DURATION_MS) {
    return fail({
      statusCode: 400,
      code: "BAD_REQUEST",
      message:
        "Session finished too quickly for submitted score (server elapsed check)",
      details: {
        score: input.score,
        serverElapsedMs: input.serverElapsedMs,
        minDurationMs: MIN_SCORING_DURATION_MS,
      },
    });
  }

  if (
    input.score > 0 &&
    input.durationMs > input.serverElapsedMs + MAX_CLIENT_DURATION_DRIFT_MS
  ) {
    return fail({
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Reported duration exceeds server-measured elapsed time",
      details: {
        durationMs: input.durationMs,
        serverElapsedMs: input.serverElapsedMs,
        maxDriftMs: MAX_CLIENT_DURATION_DRIFT_MS,
      },
    });
  }

  if (input.durationMs > MAX_PLAUSIBLE_DURATION_MS) {
    return fail({
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Session duration exceeds maximum plausible limit",
      details: {
        durationMs: input.durationMs,
        maxDurationMs: MAX_PLAUSIBLE_DURATION_MS,
      },
    });
  }

  return ok({ acceptedScore: input.score });
}

export function isScoreEligibleForDraw(
  activity: ActivitySnapshot,
  acceptedScore: number,
): boolean {
  const minScore = activity.rules.minScoreToDraw ?? 0;
  return acceptedScore >= minScore;
}

export function finishActiveSession(input: {
  readonly session: ActivePlaySession;
  readonly activity: ActivitySnapshot;
  readonly acceptedScore: number;
  readonly durationMs: number;
  readonly nowMs: number;
}): FinishedPlaySession {
  return {
    sessionId: input.session.sessionId,
    activityId: input.session.activityId,
    participantId: input.session.participantId,
    displayName: input.session.displayName,
    hostEnv: input.session.hostEnv,
    playToken: input.session.playToken,
    issuedAtMs: input.session.issuedAtMs,
    expiresAtMs: input.session.expiresAtMs,
    state: "finished",
    acceptedScore: input.acceptedScore,
    durationMs: input.durationMs,
    eligibleForDraw: isScoreEligibleForDraw(input.activity, input.acceptedScore),
    finishedAtMs: input.nowMs,
  };
}

export function markSessionDrawn(input: {
  readonly session: ActivePlaySession | FinishedPlaySession;
  readonly drawId: string;
  readonly idempotencyKey: IdempotencyKey;
  readonly nowMs: number;
}): DrawnPlaySession {
  const finishedFields =
    input.session.state === "finished"
      ? {
          acceptedScore: input.session.acceptedScore,
          durationMs: input.session.durationMs,
          eligibleForDraw: input.session.eligibleForDraw,
          finishedAtMs: input.session.finishedAtMs,
        }
      : {};
  return {
    sessionId: input.session.sessionId,
    activityId: input.session.activityId,
    participantId: input.session.participantId,
    displayName: input.session.displayName,
    hostEnv: input.session.hostEnv,
    playToken: input.session.playToken,
    issuedAtMs: input.session.issuedAtMs,
    expiresAtMs: input.session.expiresAtMs,
    state: "drawn",
    drawId: input.drawId,
    idempotencyKey: input.idempotencyKey,
    drawnAtMs: input.nowMs,
    ...finishedFields,
  };
}
