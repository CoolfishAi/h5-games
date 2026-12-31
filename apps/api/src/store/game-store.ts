import { randomBytes, randomInt } from "node:crypto";
import {
  ActivitySnapshotSchema,
  IsoDateTimeSchema,
  normalizeRedeemCode,
  parsePlayToken,
  parsePrizeRecordId,
  parseSessionId,
  validateRequiredLeadFields,
  type ActivityAnalyticsFunnelResponse,
  type ActivityId,
  type ActivityInitResponse,
  type ActivityListResponse,
  type ActivitySnapshot,
  type ActivitySummary,
  type AdminActivityResponse,
  type AdminGetActivityResponse,
  type AnalyticsFunnelStep,
  type AnalyticsFunnelStepKey,
  type AnalyticsPrizeBreakdown,
  type CreateSessionResponse,
  type DrawOutcome,
  type DrawResponse,
  type FinishSessionResponse,
  type IdempotencyKey,
  type IssuedPrizeRecord,
  type IsoDateTime,
  type LeadInfo,
  type LeadSubmittedPrizeRecord,
  type LeaderboardEntry,
  type LeaderboardResponse,
  type MyPrizesResponse,
  type NonePrizeConfig,
  type ParticipantId,
  type ParticipantProfile,
  type PendingLeadPrizeRecord,
  type PlayToken,
  type PrizeConfig,
  type PrizeId,
  type PrizeInventoryItem,
  type PrizeRecord,
  type PrizeRecordId,
  type RedeemCode,
  type RedeemedPrizeRecord,
  type SessionId,
  type SubmitLeadResponse,
  type VerifyRedeemResponse,
} from "@h5-games/contract";
import {
  createSeedLeaderboard,
  loadTemplateActivities,
  type SeedLeaderboardRecord,
} from "../data/seed-activities.js";
import { fail, ok, type StoreResult } from "../domain/errors.js";
import {
  finishActiveSession,
  markSessionDrawn,
  validateScoreSubmission,
  type PlaySession,
} from "../domain/session.js";

export type StoreDriver = "memory" | "postgres-redis";

export type MaybePromise<T> = T | Promise<T>;

export interface IdGenerator {
  nextSessionId(): SessionId;
  nextPlayToken(): PlayToken;
  nextDrawId(): string;
  nextPrizeRecordId(): PrizeRecordId;
  nextRedeemCode(): RedeemCode;
}

export interface GameStore {
  readonly driver?: StoreDriver;
  listActivities(): MaybePromise<StoreResult<ActivityListResponse>>;
  getActivityInit(input: {
    readonly activityId: ActivityId;
    readonly participant: ParticipantProfile;
  }): MaybePromise<StoreResult<ActivityInitResponse>>;
  createSession(input: {
    readonly activityId: ActivityId;
    readonly participant: ParticipantProfile;
  }): MaybePromise<StoreResult<CreateSessionResponse>>;
  finishSession(input: {
    readonly sessionId: SessionId;
    readonly participantId: ParticipantId;
    readonly playToken: PlayToken;
    readonly score: number;
    readonly durationMs: number;
    readonly metrics?: Readonly<Record<string, number>>;
  }): MaybePromise<StoreResult<FinishSessionResponse>>;
  draw(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId;
    readonly sessionId: SessionId;
    readonly playToken: PlayToken;
    readonly idempotencyKey: IdempotencyKey;
  }): MaybePromise<StoreResult<DrawResponse>>;
  getLeaderboard(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId | null;
    readonly limit: number;
  }): MaybePromise<StoreResult<LeaderboardResponse>>;
  listMyPrizes(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId;
  }): MaybePromise<StoreResult<MyPrizesResponse>>;
  submitLead(input: {
    readonly recordId: PrizeRecordId;
    readonly participantId: ParticipantId;
    readonly lead: LeadInfo;
  }): MaybePromise<StoreResult<SubmitLeadResponse>>;
  verifyRedeemCode(input: {
    readonly code: RedeemCode;
    readonly operatorId: string;
  }): MaybePromise<StoreResult<VerifyRedeemResponse>>;
  getActivityForAdmin(input: {
    readonly activityId: ActivityId;
  }): MaybePromise<StoreResult<AdminGetActivityResponse>>;
  upsertActivity(input: {
    readonly activity: ActivitySnapshot;
    readonly mode: "create" | "update";
  }): MaybePromise<StoreResult<AdminActivityResponse>>;
  getAnalyticsFunnel(input: {
    readonly activityId: ActivityId | null;
  }): MaybePromise<StoreResult<ActivityAnalyticsFunnelResponse>>;
  close?(): Promise<void>;
}

export interface InMemoryGameStoreOptions {
  readonly activities?: readonly ActivitySnapshot[];
  readonly seedLeaderboard?: readonly SeedLeaderboardRecord[];
  readonly now?: () => number;
  readonly rng?: () => number;
  readonly idGenerator?: IdGenerator;
  readonly sessionTtlMs?: number;
}

export const DEFAULT_SESSION_TTL_MS = 15 * 60 * 1000;
const REDEEM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCodeSegment(length: number): string {
  let segment = "";
  for (let i = 0; i < length; i += 1) {
    const idx = randomInt(0, REDEEM_ALPHABET.length);
    segment += REDEEM_ALPHABET.charAt(idx);
  }
  return segment;
}

export function createDefaultIdGenerator(): IdGenerator {
  return {
    nextSessionId(): SessionId {
      return parseSessionId(`sess_${randomBytes(8).toString("hex")}`);
    },
    nextPlayToken(): PlayToken {
      return parsePlayToken(`pt_${randomBytes(24).toString("base64url")}`);
    },
    nextDrawId(): string {
      return `draw_${randomBytes(8).toString("hex")}`;
    },
    nextPrizeRecordId(): PrizeRecordId {
      return parsePrizeRecordId(`prec_${randomBytes(8).toString("hex")}`);
    },
    nextRedeemCode(): RedeemCode {
      return normalizeRedeemCode(
        `CF-${randomCodeSegment(4)}-${randomCodeSegment(4)}`,
      );
    },
  };
}

interface StoredLeaderboardEntry {
  readonly participantId: ParticipantId;
  readonly displayName: string;
  readonly score: number;
  readonly achievedAtMs: number;
}

interface CachedDrawEntry {
  readonly sessionId: SessionId;
  readonly response: DrawResponse;
}

export function toIsoDateTime(ms: number): IsoDateTime {
  return IsoDateTimeSchema.parse(new Date(ms).toISOString());
}

export const BUSINESS_TIMEZONE = "Asia/Shanghai";

const businessDayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function toBusinessDayKey(ms: number): string {
  const parts = businessDayFormatter.formatToParts(new Date(ms));
  let year = "";
  let month = "";
  let day = "";
  for (const part of parts) {
    if (part.type === "year") {
      year = part.value;
    } else if (part.type === "month") {
      month = part.value;
    } else if (part.type === "day") {
      day = part.value;
    }
  }
  return `${year}-${month}-${day}`;
}

function inventoryKey(activityId: ActivityId, prizeId: PrizeId): string {
  return `${activityId}::${prizeId}`;
}

function dailyQuotaKey(
  activityId: ActivityId,
  participantId: ParticipantId,
  dayKey: string,
): string {
  return `${activityId}::${participantId}::${dayKey}`;
}

function participantActivityKey(
  activityId: ActivityId,
  participantId: ParticipantId,
): string {
  return `${activityId}::${participantId}`;
}

function drawIdempotencyKey(
  activityId: ActivityId,
  participantId: ParticipantId,
  idempotencyKey: IdempotencyKey,
): string {
  return `${activityId}::${participantId}::${idempotencyKey}`;
}

function compareLeaderboardEntries(
  a: StoredLeaderboardEntry,
  b: StoredLeaderboardEntry,
): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  if (a.achievedAtMs !== b.achievedAtMs) {
    return a.achievedAtMs - b.achievedAtMs;
  }
  return a.participantId.localeCompare(b.participantId);
}

export function isActivityWindowOpen(
  activity: ActivitySnapshot,
  nowMs: number,
): boolean {
  if (activity.status !== "active") {
    return false;
  }
  const startsAtMs = Date.parse(activity.startsAt);
  const endsAtMs = Date.parse(activity.endsAt);
  return nowMs >= startsAtMs && nowMs <= endsAtMs;
}

export function toActivitySummary(activity: ActivitySnapshot): ActivitySummary {
  const bgImage = activity.skin.bgImage?.trim();
  return {
    activityId: activity.activityId,
    title: activity.title,
    subtitle: activity.subtitle,
    engineId: activity.engineId,
    status: activity.status,
    startsAt: activity.startsAt,
    endsAt: activity.endsAt,
    coverImageUrl: bgImage && bgImage.length > 0 ? bgImage : activity.share.imageUrl,
    prizeCount: activity.prizes.length,
  };
}

export const GLOBAL_FUNNEL_TITLE = "全部活动汇总";
export const MAX_GLOBAL_PRIZE_BREAKDOWN = 20;

export const ANALYTICS_FUNNEL_STEP_DEFS: readonly {
  readonly key: AnalyticsFunnelStepKey;
  readonly label: string;
}[] = [
  { key: "init", label: "浏览初始化" },
  { key: "session", label: "开始参与" },
  { key: "finished", label: "完成挑战" },
  { key: "eligible", label: "达标可抽" },
  { key: "drawn", label: "发起抽奖" },
  { key: "won", label: "成功中奖" },
  { key: "lead_submitted", label: "提交留资" },
  { key: "redeemed", label: "到店核销" },
];

export function validateActivityForUpsert(
  rawActivity: ActivitySnapshot,
): StoreResult<ActivitySnapshot> {
  const parsed = ActivitySnapshotSchema.safeParse(rawActivity);
  if (!parsed.success) {
    return fail({
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Invalid activity configuration",
      details: {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
  }

  const activity = parsed.data;
  const startsAtMs = Date.parse(activity.startsAt);
  const endsAtMs = Date.parse(activity.endsAt);
  if (
    !Number.isFinite(startsAtMs) ||
    !Number.isFinite(endsAtMs) ||
    endsAtMs <= startsAtMs
  ) {
    return fail({
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Activity endsAt must be strictly after startsAt",
    });
  }

  const seenPrizeIds = new Set<string>();
  let totalWeight = 0;
  for (const prize of activity.prizes) {
    if (seenPrizeIds.has(prize.prizeId)) {
      return fail({
        statusCode: 400,
        code: "BAD_REQUEST",
        message: `Duplicate prizeId '${prize.prizeId}' in activity prizes`,
      });
    }
    seenPrizeIds.add(prize.prizeId);
    totalWeight += prize.weight;
  }

  if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
    return fail({
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Total prize weight must be greater than 0",
    });
  }

  return ok(activity);
}

export function computeRemainingStockAfterUpsert(
  totalStock: number,
  wonCount: number,
): number {
  return Math.max(0, Math.min(totalStock, totalStock - wonCount));
}

export function buildAnalyticsFunnelSteps(
  counts: Readonly<Record<AnalyticsFunnelStepKey, number>>,
): AnalyticsFunnelStep[] {
  const initCount = counts.init;
  return ANALYTICS_FUNNEL_STEP_DEFS.map(({ key, label }) => {
    const count = counts[key];
    const rateFromInit =
      initCount > 0 ? Math.min(1, Number((count / initCount).toFixed(4))) : 0;
    return {
      key,
      label,
      count,
      rateFromInit,
    };
  });
}

export interface PrizeRecordStatsEntry {
  readonly activityId: ActivityId;
  readonly prizeId: PrizeId;
  readonly prizeName: string;
  readonly kind: "redeem_code" | "lead_capture";
  readonly wonCount: number;
  readonly redeemedCount: number;
}

export function buildGlobalPrizeBreakdown(input: {
  readonly activities: readonly ActivitySnapshot[];
  readonly remainingStockByActivityPrize: ReadonlyMap<string, number>;
  readonly recordStats: readonly PrizeRecordStatsEntry[];
}): AnalyticsPrizeBreakdown[] {
  const recordStatsByActivityPrize = new Map<string, PrizeRecordStatsEntry>();
  for (const entry of input.recordStats) {
    recordStatsByActivityPrize.set(
      inventoryKey(entry.activityId, entry.prizeId),
      entry,
    );
  }

  interface MutableBreakdown {
    readonly prizeId: PrizeId;
    readonly name: string;
    readonly kind: "none" | "redeem_code" | "lead_capture";
    weight: number;
    totalStock: number | null;
    remainingStock: number | null;
    wonCount: number;
    redeemedCount: number;
  }

  const aggregated = new Map<PrizeId, MutableBreakdown>();
  const matchedStatKeys = new Set<string>();

  for (const activity of input.activities) {
    for (const prize of activity.prizes) {
      if (prize.kind === "none") {
        continue;
      }
      const key = inventoryKey(activity.activityId, prize.prizeId);
      const remaining = input.remainingStockByActivityPrize.get(key) ?? 0;
      const stats = recordStatsByActivityPrize.get(key);
      if (stats !== undefined) {
        matchedStatKeys.add(key);
      }

      const existing = aggregated.get(prize.prizeId);
      if (existing === undefined) {
        aggregated.set(prize.prizeId, {
          prizeId: prize.prizeId,
          name: prize.name,
          kind: prize.kind,
          weight: prize.weight,
          totalStock: prize.totalStock,
          remainingStock: remaining,
          wonCount: stats?.wonCount ?? 0,
          redeemedCount: stats?.redeemedCount ?? 0,
        });
      } else {
        existing.weight += prize.weight;
        existing.totalStock = (existing.totalStock ?? 0) + prize.totalStock;
        existing.remainingStock = (existing.remainingStock ?? 0) + remaining;
        existing.wonCount += stats?.wonCount ?? 0;
        existing.redeemedCount += stats?.redeemedCount ?? 0;
      }
    }
  }

  for (const entry of input.recordStats) {
    const key = inventoryKey(entry.activityId, entry.prizeId);
    if (matchedStatKeys.has(key)) {
      continue;
    }
    const existing = aggregated.get(entry.prizeId);
    if (existing === undefined) {
      aggregated.set(entry.prizeId, {
        prizeId: entry.prizeId,
        name: entry.prizeName,
        kind: entry.kind,
        weight: 0,
        totalStock: null,
        remainingStock: null,
        wonCount: entry.wonCount,
        redeemedCount: entry.redeemedCount,
      });
    } else {
      existing.wonCount += entry.wonCount;
      existing.redeemedCount += entry.redeemedCount;
    }
  }

  return Array.from(aggregated.values())
    .sort((a, b) => {
      if (b.wonCount !== a.wonCount) {
        return b.wonCount - a.wonCount;
      }
      if (b.redeemedCount !== a.redeemedCount) {
        return b.redeemedCount - a.redeemedCount;
      }
      return a.prizeId.localeCompare(b.prizeId);
    })
    .slice(0, MAX_GLOBAL_PRIZE_BREAKDOWN);
}

export class InMemoryGameStore implements GameStore {
  public readonly driver: StoreDriver = "memory";
  private readonly now: () => number;
  private readonly rng: () => number;
  private readonly idGenerator: IdGenerator;
  private readonly sessionTtlMs: number;

  private readonly activities = new Map<ActivityId, ActivitySnapshot>();
  private readonly prizeStock = new Map<string, number>();
  private readonly sessions = new Map<SessionId, PlaySession>();
  private readonly dailyPlays = new Map<string, number>();
  private readonly totalPlays = new Map<string, number>();
  private readonly drawCache = new Map<string, CachedDrawEntry>();
  private readonly prizeRecords = new Map<PrizeRecordId, PrizeRecord>();
  private readonly participantPrizeIds = new Map<string, PrizeRecordId[]>();
  private readonly redeemCodeIndex = new Map<RedeemCode, PrizeRecordId>();
  private readonly initCounts = new Map<ActivityId, number>();
  private readonly initParticipants = new Map<ActivityId, Set<ParticipantId>>();
  private readonly leaderboards = new Map<
    ActivityId,
    Map<ParticipantId, StoredLeaderboardEntry>
  >();

  constructor(options: InMemoryGameStoreOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.rng = options.rng ?? (() => Math.random());
    this.idGenerator = options.idGenerator ?? createDefaultIdGenerator();
    this.sessionTtlMs = options.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;

    const initialActivities = options.activities ?? loadTemplateActivities();
    for (const rawActivity of initialActivities) {
      const activity = ActivitySnapshotSchema.parse(rawActivity);
      this.activities.set(activity.activityId, activity);
      this.leaderboards.set(activity.activityId, new Map());

      for (const prize of activity.prizes) {
        if (prize.kind !== "none") {
          this.prizeStock.set(
            inventoryKey(activity.activityId, prize.prizeId),
            prize.totalStock,
          );
        }
      }
    }

    const initialLeaderboard =
      options.seedLeaderboard ??
      (options.activities === undefined ? createSeedLeaderboard() : []);
    for (const seed of initialLeaderboard) {
      const board = this.leaderboards.get(seed.activityId);
      if (board !== undefined) {
        board.set(seed.participantId, {
          participantId: seed.participantId,
          displayName: seed.displayName,
          score: seed.score,
          achievedAtMs: Date.parse(seed.achievedAt),
        });
      }
    }
  }

  public listActivities(): StoreResult<ActivityListResponse> {
    const summaries: ActivitySummary[] = [];
    for (const activity of this.activities.values()) {
      summaries.push(toActivitySummary(activity));
    }
    return ok({ activities: summaries });
  }

  public getActivityInit(input: {
    readonly activityId: ActivityId;
    readonly participant: ParticipantProfile;
  }): StoreResult<ActivityInitResponse> {
    const activity = this.activities.get(input.activityId);
    if (activity === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' was not found`,
      });
    }

    const nowMs = this.now();
    this.initCounts.set(
      input.activityId,
      (this.initCounts.get(input.activityId) ?? 0) + 1,
    );
    let participants = this.initParticipants.get(input.activityId);
    if (participants === undefined) {
      participants = new Set();
      this.initParticipants.set(input.activityId, participants);
    }
    participants.add(input.participant.participantId);

    const quota = this.readQuota(activity, input.participant.participantId, nowMs);
    const prizeInventory = this.readPrizeInventory(activity);

    return ok({
      activity,
      participant: input.participant,
      quota,
      prizeInventory,
      serverTime: toIsoDateTime(nowMs),
    });
  }

  public createSession(input: {
    readonly activityId: ActivityId;
    readonly participant: ParticipantProfile;
  }): StoreResult<CreateSessionResponse> {
    const activity = this.activities.get(input.activityId);
    if (activity === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' was not found`,
      });
    }

    const nowMs = this.now();
    if (!isActivityWindowOpen(activity, nowMs)) {
      return fail({
        statusCode: 400,
        code: "ACTIVITY_INACTIVE",
        message: `Activity '${activity.activityId}' is not currently active`,
      });
    }

    const dayKey = toBusinessDayKey(nowMs);
    const dKey = dailyQuotaKey(
      activity.activityId,
      input.participant.participantId,
      dayKey,
    );
    const usedToday = this.dailyPlays.get(dKey) ?? 0;
    if (usedToday >= activity.rules.maxPlaysPerDay) {
      return fail({
        statusCode: 400,
        code: "NO_PLAYS_LEFT",
        message: "Daily play limit reached for this activity",
        details: {
          maxPlaysPerDay: activity.rules.maxPlaysPerDay,
          usedToday,
        },
      });
    }

    const nextUsedToday = usedToday + 1;
    this.dailyPlays.set(dKey, nextUsedToday);

    const pKey = participantActivityKey(
      activity.activityId,
      input.participant.participantId,
    );
    this.totalPlays.set(pKey, (this.totalPlays.get(pKey) ?? 0) + 1);

    const sessionId = this.idGenerator.nextSessionId();
    const playToken = this.idGenerator.nextPlayToken();
    const expiresAtMs = nowMs + this.sessionTtlMs;

    this.sessions.set(sessionId, {
      state: "active",
      sessionId,
      activityId: activity.activityId,
      participantId: input.participant.participantId,
      displayName: input.participant.displayName,
      hostEnv: input.participant.hostEnv,
      playToken,
      issuedAtMs: nowMs,
      expiresAtMs,
    });

    return ok({
      sessionId,
      activityId: activity.activityId,
      playToken,
      issuedAt: toIsoDateTime(nowMs),
      expiresAt: toIsoDateTime(expiresAtMs),
      remainingPlaysToday: Math.max(
        0,
        activity.rules.maxPlaysPerDay - nextUsedToday,
      ),
    });
  }

  public finishSession(input: {
    readonly sessionId: SessionId;
    readonly participantId: ParticipantId;
    readonly playToken: PlayToken;
    readonly score: number;
    readonly durationMs: number;
    readonly metrics?: Readonly<Record<string, number>>;
  }): StoreResult<FinishSessionResponse> {
    const session = this.sessions.get(input.sessionId);
    if (session === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Session '${input.sessionId}' was not found`,
      });
    }

    if (session.participantId !== input.participantId) {
      return fail({
        statusCode: 403,
        code: "FORBIDDEN",
        message: "Session belongs to a different participant",
      });
    }

    if (session.playToken !== input.playToken) {
      return fail({
        statusCode: 400,
        code: "INVALID_PLAY_TOKEN",
        message: "Play token does not match this session",
      });
    }

    switch (session.state) {
      case "finished":
      case "drawn":
        return fail({
          statusCode: 409,
          code: "SESSION_ALREADY_FINISHED",
          message: "Session has already been finished",
        });
      case "active":
        break;
      default: {
        const _exhaustive: never = session;
        return _exhaustive;
      }
    }

    const nowMs = this.now();
    if (nowMs > session.expiresAtMs) {
      return fail({
        statusCode: 400,
        code: "INVALID_PLAY_TOKEN",
        message: "Play session token has expired",
      });
    }

    const activity = this.activities.get(session.activityId);
    if (activity === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${session.activityId}' was not found`,
      });
    }

    const scoreCheck = validateScoreSubmission({
      score: input.score,
      durationMs: input.durationMs,
      serverElapsedMs: Math.max(0, nowMs - session.issuedAtMs),
    });
    if (!scoreCheck.ok) {
      return scoreCheck;
    }

    const finished = finishActiveSession({
      session,
      activity,
      acceptedScore: scoreCheck.value.acceptedScore,
      durationMs: input.durationMs,
      nowMs,
    });
    this.sessions.set(finished.sessionId, finished);

    const { bestScore, rank } = this.recordLeaderboardScore({
      activityId: activity.activityId,
      participantId: finished.participantId,
      displayName: finished.displayName,
      score: finished.acceptedScore,
      nowMs,
    });

    return ok({
      sessionId: finished.sessionId,
      acceptedScore: finished.acceptedScore,
      bestScore,
      rank,
      eligibleForDraw: finished.eligibleForDraw,
    });
  }

  public draw(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId;
    readonly sessionId: SessionId;
    readonly playToken: PlayToken;
    readonly idempotencyKey: IdempotencyKey;
  }): StoreResult<DrawResponse> {
    const idempCacheKey = drawIdempotencyKey(
      input.activityId,
      input.participantId,
      input.idempotencyKey,
    );
    const cached = this.drawCache.get(idempCacheKey);
    if (cached !== undefined) {
      if (cached.sessionId !== input.sessionId) {
        return fail({
          statusCode: 409,
          code: "IDEMPOTENCY_CONFLICT",
          message:
            "Idempotency key was already used for a different play session",
        });
      }
      const existingSession = this.sessions.get(input.sessionId);
      if (
        existingSession !== undefined &&
        existingSession.playToken !== input.playToken
      ) {
        return fail({
          statusCode: 400,
          code: "INVALID_PLAY_TOKEN",
          message: "Play token does not match this session",
        });
      }
      return ok({
        ...cached.response,
        replayed: true,
      });
    }

    const activity = this.activities.get(input.activityId);
    if (activity === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' was not found`,
      });
    }

    const nowMs = this.now();
    if (!isActivityWindowOpen(activity, nowMs)) {
      return fail({
        statusCode: 400,
        code: "ACTIVITY_INACTIVE",
        message: `Activity '${activity.activityId}' is not currently active`,
      });
    }

    const session = this.sessions.get(input.sessionId);
    if (session === undefined || session.activityId !== input.activityId) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Session '${input.sessionId}' was not found for this activity`,
      });
    }

    if (session.participantId !== input.participantId) {
      return fail({
        statusCode: 403,
        code: "FORBIDDEN",
        message: "Session belongs to a different participant",
      });
    }

    if (session.playToken !== input.playToken) {
      return fail({
        statusCode: 400,
        code: "INVALID_PLAY_TOKEN",
        message: "Play token does not match this session",
      });
    }

    const minScoreToDraw = activity.rules.minScoreToDraw ?? 0;

    switch (session.state) {
      case "drawn":
        return fail({
          statusCode: 409,
          code: "IDEMPOTENCY_CONFLICT",
          message:
            "Session has already been drawn with a different idempotency key",
        });
      case "active":
        if (nowMs > session.expiresAtMs) {
          return fail({
            statusCode: 400,
            code: "INVALID_PLAY_TOKEN",
            message: "Play session token has expired",
          });
        }
        if (minScoreToDraw > 0) {
          return fail({
            statusCode: 400,
            code: "SCORE_THRESHOLD_NOT_MET",
            message: `Minimum score of ${minScoreToDraw} is required before drawing`,
            details: { minScoreToDraw },
          });
        }
        break;
      case "finished":
        if (nowMs > session.expiresAtMs) {
          return fail({
            statusCode: 400,
            code: "INVALID_PLAY_TOKEN",
            message: "Play session token has expired",
          });
        }
        if (minScoreToDraw > 0 && !session.eligibleForDraw) {
          return fail({
            statusCode: 400,
            code: "SCORE_THRESHOLD_NOT_MET",
            message: `Score ${session.acceptedScore} did not reach required minimum ${minScoreToDraw}`,
            details: {
              acceptedScore: session.acceptedScore,
              minScoreToDraw,
            },
          });
        }
        break;
      default: {
        const _exhaustive: never = session;
        return _exhaustive;
      }
    }

    // Synchronous atomic critical section: pick candidate, decrement stock, mint record, mark drawn.
    const chosenPrize = this.selectAvailablePrize(activity);
    const drawId = this.idGenerator.nextDrawId();
    const outcome = this.materializeOutcome({
      activity,
      participantId: input.participantId,
      chosenPrize,
      nowMs,
    });

    const drawnSession = markSessionDrawn({
      session,
      drawId,
      idempotencyKey: input.idempotencyKey,
      nowMs,
    });
    this.sessions.set(drawnSession.sessionId, drawnSession);

    const quota = this.readQuota(activity, input.participantId, nowMs);
    const response: DrawResponse = {
      drawId,
      idempotencyKey: input.idempotencyKey,
      replayed: false,
      outcome,
      remainingPlaysToday: quota.remainingPlaysToday,
    };

    this.drawCache.set(idempCacheKey, {
      sessionId: input.sessionId,
      response,
    });

    return ok(response);
  }

  public getLeaderboard(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId | null;
    readonly limit: number;
  }): StoreResult<LeaderboardResponse> {
    if (!this.activities.has(input.activityId)) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' was not found`,
      });
    }

    const sorted = this.getSortedLeaderboard(input.activityId);
    const entries = sorted.slice(0, input.limit);
    const self =
      input.participantId === null
        ? null
        : (sorted.find(
            (entry) => entry.participantId === input.participantId,
          ) ?? null);

    return ok({
      activityId: input.activityId,
      entries,
      self,
    });
  }

  public listMyPrizes(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId;
  }): StoreResult<MyPrizesResponse> {
    if (!this.activities.has(input.activityId)) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' was not found`,
      });
    }

    const key = participantActivityKey(input.activityId, input.participantId);
    const ids = this.participantPrizeIds.get(key) ?? [];
    const records: PrizeRecord[] = [];

    for (let i = ids.length - 1; i >= 0; i -= 1) {
      const id = ids[i];
      if (id === undefined) {
        continue;
      }
      const record = this.prizeRecords.get(id);
      if (record !== undefined) {
        records.push(record);
      }
    }

    return ok({
      activityId: input.activityId,
      records,
    });
  }

  public submitLead(input: {
    readonly recordId: PrizeRecordId;
    readonly participantId: ParticipantId;
    readonly lead: LeadInfo;
  }): StoreResult<SubmitLeadResponse> {
    const record = this.prizeRecords.get(input.recordId);
    if (record === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Prize record '${input.recordId}' was not found`,
      });
    }

    if (record.participantId !== input.participantId) {
      return fail({
        statusCode: 403,
        code: "FORBIDDEN",
        message: "Only the winning participant can submit lead details",
      });
    }

    switch (record.status) {
      case "issued":
        return fail({
          statusCode: 400,
          code: "BAD_REQUEST",
          message: "Redeem-code prizes do not require lead submission",
        });
      case "lead_submitted":
      case "redeemed":
        return fail({
          statusCode: 409,
          code: "LEAD_ALREADY_SUBMITTED",
          message: "Lead details have already been submitted for this prize",
        });
      case "pending_lead": {
        const validation = validateRequiredLeadFields(
          input.lead,
          record.requiredFields,
        );
        if (!validation.ok) {
          return fail({
            statusCode: 400,
            code: "LEAD_VALIDATION_FAILED",
            message: "Lead information failed required field validation",
            details: {
              issues: validation.issues,
            },
          });
        }

        const updated: LeadSubmittedPrizeRecord = {
          recordId: record.recordId,
          activityId: record.activityId,
          participantId: record.participantId,
          prizeId: record.prizeId,
          prizeName: record.prizeName,
          prizeImageUrl: record.prizeImageUrl,
          wonAt: record.wonAt,
          status: "lead_submitted",
          kind: "lead_capture",
          requiredFields: record.requiredFields,
          lead: validation.lead,
          submittedAt: toIsoDateTime(this.now()),
        };

        this.prizeRecords.set(updated.recordId, updated);
        return ok({ record: updated });
      }
      default: {
        const _exhaustive: never = record;
        return _exhaustive;
      }
    }
  }

  public verifyRedeemCode(input: {
    readonly code: RedeemCode;
    readonly operatorId: string;
  }): StoreResult<VerifyRedeemResponse> {
    const normalizedCode = normalizeRedeemCode(input.code);
    const recordId = this.redeemCodeIndex.get(normalizedCode);
    if (recordId === undefined) {
      return fail({
        statusCode: 404,
        code: "REDEEM_CODE_NOT_FOUND",
        message: `Redeem code '${normalizedCode}' was not found`,
      });
    }

    const record = this.prizeRecords.get(recordId);
    if (record === undefined) {
      return fail({
        statusCode: 404,
        code: "REDEEM_CODE_NOT_FOUND",
        message: `Redeem code '${normalizedCode}' was not found`,
      });
    }

    switch (record.status) {
      case "redeemed":
        return fail({
          statusCode: 409,
          code: "REDEEM_CODE_ALREADY_REDEEMED",
          message: `Redeem code '${normalizedCode}' has already been redeemed`,
          details: {
            redeemedAt: record.redeemedAt,
            operatorId: record.operatorId,
          },
        });
      case "pending_lead":
      case "lead_submitted":
        return fail({
          statusCode: 404,
          code: "REDEEM_CODE_NOT_FOUND",
          message: `Redeem code '${normalizedCode}' was not found`,
        });
      case "issued": {
        const nowMs = this.now();
        if (nowMs > Date.parse(record.expiresAt)) {
          return fail({
            statusCode: 400,
            code: "REDEEM_CODE_EXPIRED",
            message: `Redeem code '${normalizedCode}' has expired`,
            details: {
              expiresAt: record.expiresAt,
            },
          });
        }

        const redeemed: RedeemedPrizeRecord = {
          recordId: record.recordId,
          activityId: record.activityId,
          participantId: record.participantId,
          prizeId: record.prizeId,
          prizeName: record.prizeName,
          prizeImageUrl: record.prizeImageUrl,
          wonAt: record.wonAt,
          status: "redeemed",
          kind: "redeem_code",
          redeemedAt: toIsoDateTime(nowMs),
          operatorId: input.operatorId,
          redeemCode: record.redeemCode,
        };

        this.prizeRecords.set(redeemed.recordId, redeemed);
        return ok({
          verified: true,
          record: redeemed,
        });
      }
      default: {
        const _exhaustive: never = record;
        return _exhaustive;
      }
    }
  }

  public getActivityForAdmin(input: {
    readonly activityId: ActivityId;
  }): StoreResult<AdminGetActivityResponse> {
    const activity = this.activities.get(input.activityId);
    if (activity === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' was not found`,
      });
    }

    return ok({
      activity,
      prizeInventory: this.readPrizeInventory(activity),
    });
  }

  public upsertActivity(input: {
    readonly activity: ActivitySnapshot;
    readonly mode: "create" | "update";
  }): StoreResult<AdminActivityResponse> {
    const validated = validateActivityForUpsert(input.activity);
    if (!validated.ok) {
      return validated;
    }

    const activity = validated.value;
    const previous = this.activities.get(activity.activityId);

    if (input.mode === "create" && previous !== undefined) {
      return fail({
        statusCode: 409,
        code: "CONFLICT",
        message: `Activity '${activity.activityId}' already exists`,
      });
    }
    if (input.mode === "update" && previous === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${activity.activityId}' was not found`,
      });
    }

    const wonByPrize = new Map<PrizeId, number>();
    for (const record of this.prizeRecords.values()) {
      if (record.activityId === activity.activityId) {
        wonByPrize.set(
          record.prizeId,
          (wonByPrize.get(record.prizeId) ?? 0) + 1,
        );
      }
    }

    if (previous !== undefined) {
      for (const oldPrize of previous.prizes) {
        this.prizeStock.delete(inventoryKey(activity.activityId, oldPrize.prizeId));
      }
    }

    for (const prize of activity.prizes) {
      if (prize.kind !== "none") {
        const wonCount = wonByPrize.get(prize.prizeId) ?? 0;
        this.prizeStock.set(
          inventoryKey(activity.activityId, prize.prizeId),
          computeRemainingStockAfterUpsert(prize.totalStock, wonCount),
        );
      }
    }

    this.activities.set(activity.activityId, activity);
    if (!this.leaderboards.has(activity.activityId)) {
      this.leaderboards.set(activity.activityId, new Map());
    }

    return ok({
      activity,
      created: input.mode === "create",
    });
  }

  public getAnalyticsFunnel(input: {
    readonly activityId: ActivityId | null;
  }): StoreResult<ActivityAnalyticsFunnelResponse> {
    const targetActivity =
      input.activityId !== null
        ? this.activities.get(input.activityId)
        : undefined;
    if (input.activityId !== null && targetActivity === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' was not found`,
      });
    }

    let initCount = 0;
    const uniqueParticipantSet = new Set<ParticipantId>();
    if (input.activityId !== null) {
      initCount = this.initCounts.get(input.activityId) ?? 0;
      const participants = this.initParticipants.get(input.activityId);
      if (participants !== undefined) {
        for (const pid of participants) {
          uniqueParticipantSet.add(pid);
        }
      }
    } else {
      for (const count of this.initCounts.values()) {
        initCount += count;
      }
      for (const participants of this.initParticipants.values()) {
        for (const pid of participants) {
          uniqueParticipantSet.add(pid);
        }
      }
    }

    let sessionCount = 0;
    let finishedCount = 0;
    let eligibleCount = 0;
    let drawnCount = 0;
    for (const session of this.sessions.values()) {
      if (
        input.activityId !== null &&
        session.activityId !== input.activityId
      ) {
        continue;
      }
      uniqueParticipantSet.add(session.participantId);
      sessionCount += 1;
      if (session.state === "finished") {
        finishedCount += 1;
        if (session.eligibleForDraw) {
          eligibleCount += 1;
        }
      } else if (session.state === "drawn") {
        finishedCount += 1;
        eligibleCount += 1;
        drawnCount += 1;
      }
    }

    let wonCount = 0;
    let leadSubmittedCount = 0;
    let redeemedCount = 0;
    const recordStatsMap = new Map<
      string,
      {
        readonly activityId: ActivityId;
        readonly prizeId: PrizeId;
        readonly prizeName: string;
        readonly kind: "redeem_code" | "lead_capture";
        wonCount: number;
        redeemedCount: number;
      }
    >();

    for (const record of this.prizeRecords.values()) {
      if (
        input.activityId !== null &&
        record.activityId !== input.activityId
      ) {
        continue;
      }
      wonCount += 1;
      if (
        record.status === "lead_submitted" ||
        (record.status === "redeemed" && record.lead !== undefined)
      ) {
        leadSubmittedCount += 1;
      }
      const isRedeemed = record.status === "redeemed";
      if (isRedeemed) {
        redeemedCount += 1;
      }

      const key = inventoryKey(record.activityId, record.prizeId);
      const existing = recordStatsMap.get(key);
      if (existing === undefined) {
        recordStatsMap.set(key, {
          activityId: record.activityId,
          prizeId: record.prizeId,
          prizeName: record.prizeName,
          kind: record.kind,
          wonCount: 1,
          redeemedCount: isRedeemed ? 1 : 0,
        });
      } else {
        existing.wonCount += 1;
        if (isRedeemed) {
          existing.redeemedCount += 1;
        }
      }
    }

    const steps = buildAnalyticsFunnelSteps({
      init: initCount,
      session: sessionCount,
      finished: finishedCount,
      eligible: eligibleCount,
      drawn: drawnCount,
      won: wonCount,
      lead_submitted: leadSubmittedCount,
      redeemed: redeemedCount,
    });

    let prizeBreakdown: AnalyticsPrizeBreakdown[];
    if (targetActivity !== undefined) {
      const configuredPrizeIds = new Set<string>();
      prizeBreakdown = targetActivity.prizes.map((prize) => {
        configuredPrizeIds.add(prize.prizeId);
        const key = inventoryKey(targetActivity.activityId, prize.prizeId);
        const stats = recordStatsMap.get(key);
        return {
          prizeId: prize.prizeId,
          name: prize.name,
          kind: prize.kind,
          weight: prize.weight,
          totalStock: prize.kind === "none" ? null : prize.totalStock,
          remainingStock:
            prize.kind === "none" ? null : (this.prizeStock.get(key) ?? 0),
          wonCount: stats?.wonCount ?? 0,
          redeemedCount: stats?.redeemedCount ?? 0,
        };
      });
      const removedHistoricalPrizes = Array.from(recordStatsMap.values())
        .filter(
          (stat) =>
            stat.wonCount > 0 && !configuredPrizeIds.has(stat.prizeId),
        )
        .sort((a, b) => {
          if (b.wonCount !== a.wonCount) {
            return b.wonCount - a.wonCount;
          }
          return a.prizeId.localeCompare(b.prizeId);
        });
      for (const removed of removedHistoricalPrizes) {
        prizeBreakdown.push({
          prizeId: removed.prizeId,
          name: removed.prizeName,
          kind: removed.kind,
          weight: 0,
          totalStock: null,
          remainingStock: null,
          wonCount: removed.wonCount,
          redeemedCount: removed.redeemedCount,
        });
      }
    } else {
      prizeBreakdown = buildGlobalPrizeBreakdown({
        activities: Array.from(this.activities.values()),
        remainingStockByActivityPrize: this.prizeStock,
        recordStats: Array.from(recordStatsMap.values()),
      });
    }

    return ok({
      activityId: input.activityId,
      title: targetActivity?.title ?? GLOBAL_FUNNEL_TITLE,
      totalActivities: targetActivity !== undefined ? 1 : this.activities.size,
      uniqueParticipants: uniqueParticipantSet.size,
      steps,
      prizeBreakdown,
      generatedAt: toIsoDateTime(this.now()),
    });
  }

  private readQuota(
    activity: ActivitySnapshot,
    participantId: ParticipantId,
    nowMs: number,
  ): ActivityInitResponse["quota"] {
    const dayKey = toBusinessDayKey(nowMs);
    const usedToday =
      this.dailyPlays.get(
        dailyQuotaKey(activity.activityId, participantId, dayKey),
      ) ?? 0;
    const totalPlaysUsed =
      this.totalPlays.get(
        participantActivityKey(activity.activityId, participantId),
      ) ?? 0;

    return {
      remainingPlaysToday: Math.max(0, activity.rules.maxPlaysPerDay - usedToday),
      maxPlaysPerDay: activity.rules.maxPlaysPerDay,
      totalPlaysUsed,
    };
  }

  private readPrizeInventory(
    activity: ActivitySnapshot,
  ): PrizeInventoryItem[] {
    return activity.prizes.map((prize) => {
      if (prize.kind === "none") {
        return {
          prizeId: prize.prizeId,
          remainingStock: null,
        };
      }
      const stock =
        this.prizeStock.get(inventoryKey(activity.activityId, prize.prizeId)) ??
        0;
      return {
        prizeId: prize.prizeId,
        remainingStock: stock,
      };
    });
  }

  private selectAvailablePrize(activity: ActivitySnapshot): PrizeConfig | null {
    const eligible: PrizeConfig[] = [];
    let totalWeight = 0;

    for (const prize of activity.prizes) {
      if (prize.weight <= 0) {
        continue;
      }
      if (prize.kind === "none") {
        eligible.push(prize);
        totalWeight += prize.weight;
        continue;
      }
      const remaining =
        this.prizeStock.get(inventoryKey(activity.activityId, prize.prizeId)) ??
        0;
      if (remaining > 0) {
        eligible.push(prize);
        totalWeight += prize.weight;
      }
    }

    if (eligible.length > 0 && totalWeight > 0) {
      const clampedRng = Math.min(Math.max(this.rng(), 0), 1 - Number.EPSILON);
      const target = clampedRng * totalWeight;
      let cumulative = 0;
      for (const candidate of eligible) {
        cumulative += candidate.weight;
        if (target < cumulative) {
          return candidate;
        }
      }
      return eligible[eligible.length - 1] ?? null;
    }

    const fallbackNone: NonePrizeConfig | undefined = activity.prizes.find(
      (prize): prize is NonePrizeConfig => prize.kind === "none",
    );
    return fallbackNone ?? null;
  }

  private materializeOutcome(input: {
    readonly activity: ActivitySnapshot;
    readonly participantId: ParticipantId;
    readonly chosenPrize: PrizeConfig | null;
    readonly nowMs: number;
  }): DrawOutcome {
    const { activity, participantId, chosenPrize, nowMs } = input;
    if (chosenPrize === null) {
      return {
        kind: "miss",
        prizeId: null,
        prizeName: "谢谢参与",
        message: "奖品已全部领完，感谢参与！",
      };
    }

    if (chosenPrize.kind === "none") {
      return {
        kind: "miss",
        prizeId: chosenPrize.prizeId,
        prizeName: chosenPrize.name,
        message: "差一点就中奖啦，再接再厉！",
      };
    }

    const stockKey = inventoryKey(activity.activityId, chosenPrize.prizeId);
    const currentStock = this.prizeStock.get(stockKey) ?? 0;
    if (currentStock <= 0) {
      return {
        kind: "miss",
        prizeId: null,
        prizeName: "谢谢参与",
        message: "奖品库存已空，感谢参与！",
      };
    }

    this.prizeStock.set(stockKey, currentStock - 1);

    const recordId = this.idGenerator.nextPrizeRecordId();
    const wonAt = toIsoDateTime(nowMs);

    switch (chosenPrize.kind) {
      case "redeem_code": {
        const redeemCode = this.allocateUniqueRedeemCode();
        const issued: IssuedPrizeRecord = {
          recordId,
          activityId: activity.activityId,
          participantId,
          prizeId: chosenPrize.prizeId,
          prizeName: chosenPrize.name,
          prizeImageUrl: chosenPrize.imageUrl,
          wonAt,
          status: "issued",
          kind: "redeem_code",
          redeemCode,
          instructions: chosenPrize.instructions,
          expiresAt: chosenPrize.expiresAt,
        };
        this.savePrizeRecord(issued);
        this.redeemCodeIndex.set(redeemCode, issued.recordId);
        return {
          kind: "win",
          record: issued,
        };
      }
      case "lead_capture": {
        const pending: PendingLeadPrizeRecord = {
          recordId,
          activityId: activity.activityId,
          participantId,
          prizeId: chosenPrize.prizeId,
          prizeName: chosenPrize.name,
          prizeImageUrl: chosenPrize.imageUrl,
          wonAt,
          status: "pending_lead",
          kind: "lead_capture",
          requiredFields: chosenPrize.requiredFields,
        };
        this.savePrizeRecord(pending);
        return {
          kind: "win",
          record: pending,
        };
      }
      default: {
        const _exhaustive: never = chosenPrize;
        return _exhaustive;
      }
    }
  }

  private allocateUniqueRedeemCode(): RedeemCode {
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const candidate = this.idGenerator.nextRedeemCode();
      if (!this.redeemCodeIndex.has(candidate)) {
        return candidate;
      }
    }
    const fallback = normalizeRedeemCode(
      `CF-${randomCodeSegment(4)}-${randomCodeSegment(4)}`,
    );
    return fallback;
  }

  private savePrizeRecord(record: PrizeRecord): void {
    this.prizeRecords.set(record.recordId, record);
    const key = participantActivityKey(record.activityId, record.participantId);
    const existing = this.participantPrizeIds.get(key);
    if (existing === undefined) {
      this.participantPrizeIds.set(key, [record.recordId]);
    } else {
      existing.push(record.recordId);
    }
  }

  private recordLeaderboardScore(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId;
    readonly displayName: string;
    readonly score: number;
    readonly nowMs: number;
  }): { readonly bestScore: number; readonly rank: number } {
    let board = this.leaderboards.get(input.activityId);
    if (board === undefined) {
      board = new Map();
      this.leaderboards.set(input.activityId, board);
    }

    const existing = board.get(input.participantId);
    if (existing === undefined || input.score > existing.score) {
      board.set(input.participantId, {
        participantId: input.participantId,
        displayName: input.displayName,
        score: input.score,
        achievedAtMs: input.nowMs,
      });
    }

    const sorted = this.getSortedLeaderboard(input.activityId);
    const found = sorted.find(
      (entry) => entry.participantId === input.participantId,
    );
    return {
      bestScore: found?.score ?? input.score,
      rank: found?.rank ?? sorted.length,
    };
  }

  private getSortedLeaderboard(activityId: ActivityId): LeaderboardEntry[] {
    const board = this.leaderboards.get(activityId);
    if (board === undefined || board.size === 0) {
      return [];
    }

    const sorted = Array.from(board.values()).sort(compareLeaderboardEntries);
    return sorted.map((item, idx) => ({
      rank: idx + 1,
      participantId: item.participantId,
      displayName: item.displayName,
      score: item.score,
      achievedAt: toIsoDateTime(item.achievedAtMs),
    }));
  }
}
