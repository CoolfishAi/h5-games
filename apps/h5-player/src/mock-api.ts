import {
  ActivityIdSchema,
  ActivitySnapshotSchema,
  AdminUpsertActivityRequestSchema,
  HostEnvSchema,
  parseParticipantId,
  parsePrizeRecordId,
  parseRedeemCode,
  validateRequiredLeadFields,
  type ActivityAnalyticsFunnelResponse,
  type ActivitySnapshot,
  type ActivitySummary,
  type AnalyticsFunnelStep,
  type AnalyticsFunnelStepKey,
  type AnalyticsPrizeBreakdown,
  type HostEnv,
  type LeadInfo,
  type LeaderboardEntry,
  type ParticipantId,
  type PrizeConfig,
  type PrizeRecord,
  type RedeemedPrizeRecord,
} from "@h5-games/contract";
import { rewriteAssetsDeep } from "./asset-url.js";

const STORAGE_KEY = "h5_games_mock_api_state_v1";

interface MockSession {
  readonly sessionId: string;
  readonly activityId: string;
  readonly participantId: string;
  readonly playToken: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
  finished: boolean;
  score: number;
  eligibleForDraw: boolean;
  drawn: boolean;
}

interface MockDrawResult {
  readonly sessionId?: string;
  readonly drawId: string;
  readonly idempotencyKey: string;
  readonly outcome:
    | {
        readonly kind: "miss";
        readonly prizeId: string | null;
        readonly prizeName: string;
        readonly message: string;
      }
    | {
        readonly kind: "win";
        readonly record: PrizeRecord;
      };
  readonly remainingPlaysToday: number;
}

interface MockFunnelCounters {
  init: number;
  session: number;
  finished: number;
  eligible: number;
  drawn: number;
  participantIds: string[];
}

interface PersistedState {
  playsByActivityDay: Record<string, number>;
  totalPlaysByActivity: Record<string, number>;
  bestScoreByActivity: Record<string, number>;
  inventoryByActivity: Record<string, Record<string, number>>;
  records: PrizeRecord[];
  drawsByKey: Record<string, MockDrawResult>;
  customActivities: Record<string, ActivitySnapshot>;
  funnelByActivity: Record<string, MockFunnelCounters>;
}

const MOCK_FUNNEL_STEP_DEFS: readonly {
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

const DEFAULT_LEADERBOARD: readonly {
  readonly id: string;
  readonly name: string;
  readonly score: number;
  readonly offsetMin: number;
}[] = [
  { id: "u_mock_01", name: "星辰大海", score: 420, offsetMin: 18 },
  { id: "u_mock_02", name: "芝士奶盖", score: 360, offsetMin: 42 },
  { id: "u_mock_03", name: "元气小熊", score: 290, offsetMin: 75 },
  { id: "u_mock_04", name: "快乐小鱼", score: 210, offsetMin: 120 },
  { id: "u_mock_05", name: "幸运锦鲤", score: 150, offsetMin: 210 },
];

function shanghaiDayKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

function generateRedeemCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `CF-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

function loadActivities(): ActivitySnapshot[] {
  const modules = import.meta.glob("../../../templates/*.json", {
    eager: true,
    import: "default",
  });
  const parsed: ActivitySnapshot[] = [];
  for (const raw of Object.values(modules)) {
    const rewritten = rewriteAssetsDeep(raw);
    const result = ActivitySnapshotSchema.safeParse(rewritten);
    if (result.success) {
      parsed.push(result.data);
    }
  }
  parsed.sort((a, b) => a.activityId.localeCompare(b.activityId));
  return parsed;
}

function loadState(activities: readonly ActivitySnapshot[]): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (parsed && typeof parsed === "object") {
        return {
          playsByActivityDay: parsed.playsByActivityDay ?? {},
          totalPlaysByActivity: parsed.totalPlaysByActivity ?? {},
          bestScoreByActivity: parsed.bestScoreByActivity ?? {},
          inventoryByActivity: parsed.inventoryByActivity ?? {},
          records: Array.isArray(parsed.records) ? parsed.records : [],
          drawsByKey: parsed.drawsByKey ?? {},
          customActivities:
            parsed.customActivities && typeof parsed.customActivities === "object"
              ? parsed.customActivities
              : {},
          funnelByActivity:
            parsed.funnelByActivity && typeof parsed.funnelByActivity === "object"
              ? parsed.funnelByActivity
              : {},
        };
      }
    }
  } catch {
    // Ignore storage errors and start fresh.
  }

  const inventoryByActivity: Record<string, Record<string, number>> = {};
  for (const activity of activities) {
    const map: Record<string, number> = {};
    for (const prize of activity.prizes) {
      if (prize.kind !== "none") {
        map[prize.prizeId] = prize.totalStock;
      }
    }
    inventoryByActivity[activity.activityId] = map;
  }

  return {
    playsByActivityDay: {},
    totalPlaysByActivity: {},
    bestScoreByActivity: {},
    inventoryByActivity,
    records: [],
    drawsByKey: {},
    customActivities: {},
    funnelByActivity: {},
  };
}

function saveState(state: PersistedState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in demo mode.
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function errorResponse(
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
): Response {
  return jsonResponse({ code, message, ...(details ? { details } : {}) }, status);
}

function readHeader(headers: HeadersInit | undefined, name: string): string | null {
  if (!headers) {
    return null;
  }
  const h = new Headers(headers);
  return h.get(name);
}

function readParticipant(headers: HeadersInit | undefined): {
  readonly participantId: ParticipantId;
  readonly displayName: string;
  readonly hostEnv: HostEnv;
} {
  const rawEnv = readHeader(headers, "x-host-env") ?? "browser";
  const envParsed = HostEnvSchema.safeParse(rawEnv);
  const hostEnv: HostEnv = envParsed.success ? envParsed.data : "browser";
  const rawId = readHeader(headers, "x-participant-id")?.trim();
  const rawName = readHeader(headers, "x-participant-name")?.trim();
  let displayName = "体验游客";
  if (rawName) {
    try {
      displayName = decodeURIComponent(rawName).slice(0, 64) || "体验游客";
    } catch {
      displayName = rawName.slice(0, 64) || "体验游客";
    }
  }
  return {
    participantId: parseParticipantId(
      rawId && rawId.length > 0 ? rawId : "guest_pages_demo",
    ),
    displayName,
    hostEnv,
  };
}

function pickWeightedPrize(
  activity: ActivitySnapshot,
  inventory: Record<string, number>,
): PrizeConfig | null {
  const available = activity.prizes.filter((prize) => {
    if (prize.weight <= 0) {
      return false;
    }
    if (prize.kind === "none") {
      return true;
    }
    return (inventory[prize.prizeId] ?? prize.totalStock) > 0;
  });

  if (available.length === 0) {
    return activity.prizes.find((prize) => prize.kind === "none") ?? null;
  }

  const totalWeight = available.reduce((sum, p) => sum + p.weight, 0);
  if (totalWeight <= 0) {
    return activity.prizes.find((prize) => prize.kind === "none") ?? null;
  }
  let roll = Math.random() * totalWeight;
  for (const prize of available) {
    roll -= prize.weight;
    if (roll <= 0) {
      return prize;
    }
  }
  return available[available.length - 1] ?? null;
}

function isMockActivityOpen(
  activity: ActivitySnapshot,
  nowMs = Date.now(),
): boolean {
  return (
    activity.status === "active" &&
    nowMs >= Date.parse(activity.startsAt) &&
    nowMs <= Date.parse(activity.endsAt)
  );
}

function requireMockAdmin(headers: HeadersInit | undefined): Response | null {
  const directKey = readHeader(headers, "x-admin-key")?.trim();
  if (directKey && directKey.length > 0) {
    return null;
  }
  const auth = readHeader(headers, "authorization")?.trim();
  const match = auth ? /^Bearer\s+(\S+)$/i.exec(auth) : null;
  const bearerToken = match?.[1];
  if (bearerToken && !bearerToken.startsWith("h5p.")) {
    return null;
  }
  return errorResponse(
    401,
    "UNAUTHORIZED",
    "请输入管理端密钥（演示模式可输入任意非空密钥进行操作）",
  );
}

function validateMockActivityForUpsert(
  rawActivity: unknown,
): { readonly ok: true; readonly activity: ActivitySnapshot } | { readonly ok: false; readonly response: Response } {
  const parsed = ActivitySnapshotSchema.safeParse(rawActivity);
  if (!parsed.success) {
    return {
      ok: false,
      response: errorResponse(400, "BAD_REQUEST", "活动配置格式校验失败", {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      }),
    };
  }
  const activity = parsed.data;
  const startsAtMs = Date.parse(activity.startsAt);
  const endsAtMs = Date.parse(activity.endsAt);
  if (
    !Number.isFinite(startsAtMs) ||
    !Number.isFinite(endsAtMs) ||
    endsAtMs <= startsAtMs
  ) {
    return {
      ok: false,
      response: errorResponse(400, "BAD_REQUEST", "活动结束时间必须晚于开始时间"),
    };
  }
  const seen = new Set<string>();
  let totalWeight = 0;
  for (const prize of activity.prizes) {
    if (seen.has(prize.prizeId)) {
      return {
        ok: false,
        response: errorResponse(
          400,
          "BAD_REQUEST",
          `奖项配置中存在重复的 prizeId: ${prize.prizeId}`,
        ),
      };
    }
    seen.add(prize.prizeId);
    totalWeight += prize.weight;
  }
  if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
    return {
      ok: false,
      response: errorResponse(400, "BAD_REQUEST", "奖项总权重必须大于 0"),
    };
  }
  return { ok: true, activity };
}

let installed = false;
let savedOriginalFetch: typeof fetch | null = null;

export function resetMockApiForTests(): void {
  if (savedOriginalFetch !== null) {
    globalThis.fetch = savedOriginalFetch;
    savedOriginalFetch = null;
  }
  installed = false;
}

export function installMockApi(): void {
  if (installed || typeof window === "undefined") {
    return;
  }
  installed = true;

  const activities = loadActivities();
  const activityById = new Map<string, ActivitySnapshot>(
    activities.map((a) => [a.activityId, a]),
  );
  const state = loadState(activities);
  for (const rawCustom of Object.values(state.customActivities)) {
    const parsed = ActivitySnapshotSchema.safeParse(rawCustom);
    if (parsed.success) {
      activityById.set(parsed.data.activityId, parsed.data);
    }
  }
  const sessions = new Map<string, MockSession>();
  const rawOriginalFetch = globalThis.fetch;
  savedOriginalFetch = rawOriginalFetch;
  const originalFetch = rawOriginalFetch.bind(globalThis);

  const ensureFunnel = (activityId: string): MockFunnelCounters => {
    let counters = state.funnelByActivity[activityId];
    if (!counters) {
      counters = {
        init: 0,
        session: 0,
        finished: 0,
        eligible: 0,
        drawn: 0,
        participantIds: [],
      };
      state.funnelByActivity[activityId] = counters;
    }
    if (!Array.isArray(counters.participantIds)) {
      counters.participantIds = [];
    }
    return counters;
  };

  const trackParticipant = (counters: MockFunnelCounters, participantId: string) => {
    if (!counters.participantIds.includes(participantId)) {
      counters.participantIds.push(participantId);
    }
  };

  const ensureInventory = (activity: ActivitySnapshot): Record<string, number> => {
    let inv = state.inventoryByActivity[activity.activityId];
    if (!inv) {
      inv = {};
      state.inventoryByActivity[activity.activityId] = inv;
    }
    for (const prize of activity.prizes) {
      if (prize.kind !== "none" && inv[prize.prizeId] === undefined) {
        inv[prize.prizeId] = prize.totalStock;
      }
    }
    return inv;
  };

  const syncInventoryAfterUpsert = (activity: ActivitySnapshot): void => {
    const wonByPrize = new Map<string, number>();
    for (const record of state.records) {
      if (record.activityId === activity.activityId) {
        wonByPrize.set(record.prizeId, (wonByPrize.get(record.prizeId) ?? 0) + 1);
      }
    }
    const nextInv: Record<string, number> = {};
    for (const prize of activity.prizes) {
      if (prize.kind !== "none") {
        const wonCount = wonByPrize.get(prize.prizeId) ?? 0;
        nextInv[prize.prizeId] = Math.max(
          0,
          Math.min(prize.totalStock, prize.totalStock - wonCount),
        );
      }
    }
    state.inventoryByActivity[activity.activityId] = nextInv;
  };

  const quotaFor = (activity: ActivitySnapshot) => {
    const key = `${activity.activityId}:${shanghaiDayKey()}`;
    const usedToday = state.playsByActivityDay[key] ?? 0;
    const totalUsed = state.totalPlaysByActivity[activity.activityId] ?? 0;
    return {
      key,
      remainingPlaysToday: Math.max(0, activity.rules.maxPlaysPerDay - usedToday),
      maxPlaysPerDay: activity.rules.maxPlaysPerDay,
      totalPlaysUsed: totalUsed,
    };
  };

  const buildLeaderboard = (
    activityId: string,
    participant: { participantId: ParticipantId; displayName: string },
  ): { entries: LeaderboardEntry[]; self: LeaderboardEntry | null } => {
    const nowMs = Date.now();
    const raw: {
      participantId: ParticipantId;
      displayName: string;
      score: number;
      achievedAt: string;
    }[] = DEFAULT_LEADERBOARD.map((item) => ({
      participantId: parseParticipantId(item.id),
      displayName: item.name,
      score: item.score,
      achievedAt: new Date(nowMs - item.offsetMin * 60_000).toISOString(),
    }));

    const best = state.bestScoreByActivity[activityId] ?? 0;
    if (best > 0) {
      raw.push({
        participantId: participant.participantId,
        displayName: participant.displayName,
        score: best,
        achievedAt: new Date(nowMs).toISOString(),
      });
    }

    raw.sort((a, b) => b.score - a.score);
    const entries: LeaderboardEntry[] = raw.map((item, idx) => ({
      rank: idx + 1,
      ...item,
    }));
    const self =
      entries.find((e) => e.participantId === participant.participantId) ?? null;
    return { entries, self };
  };

  globalThis.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const url = new URL(rawUrl, window.location.origin);
    if (url.origin !== window.location.origin) {
      return originalFetch(input, init);
    }

    const pathname = url.pathname;
    if (!pathname.startsWith("/api/") && pathname !== "/health") {
      return originalFetch(input, init);
    }

    const method = (init?.method ?? "GET").toUpperCase();
    const participant = readParticipant(init?.headers);
    const parseBody = (): Record<string, unknown> => {
      if (typeof init?.body !== "string" || init.body.trim().length === 0) {
        return {};
      }
      try {
        return JSON.parse(init.body) as Record<string, unknown>;
      } catch {
        return {};
      }
    };

    if (method === "GET" && pathname === "/health") {
      return jsonResponse({ ok: true, driver: "mock-pages" });
    }

    if (method === "POST" && pathname === "/api/auth/guest") {
      const body = parseBody();
      const displayName =
        typeof body.displayName === "string" && body.displayName.trim()
          ? body.displayName.trim().slice(0, 64)
          : participant.displayName;
      const hostEnv =
        typeof body.hostEnv === "string"
          ? HostEnvSchema.safeParse(body.hostEnv).data ?? participant.hostEnv
          : participant.hostEnv;
      return jsonResponse({
        token: `h5p.mock.${randomId("tok")}.demo`,
        participant: {
          participantId: participant.participantId,
          displayName,
          hostEnv,
        },
        expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
      });
    }

    if (method === "GET" && pathname === "/api/activities") {
      const sorted = Array.from(activityById.values()).sort((a, b) =>
        a.activityId.localeCompare(b.activityId),
      );
      const summaries: ActivitySummary[] = sorted.map((a) => ({
        activityId: a.activityId,
        title: a.title,
        subtitle: a.subtitle,
        engineId: a.engineId,
        status: a.status,
        startsAt: a.startsAt,
        endsAt: a.endsAt,
        coverImageUrl: a.share.imageUrl,
        prizeCount: a.prizes.length,
      }));
      return jsonResponse({ activities: summaries });
    }

    const initMatch = pathname.match(/^\/api\/activities\/([^/]+)\/init$/);
    if (method === "GET" && initMatch) {
      const id = decodeURIComponent(initMatch[1]!);
      const activity = activityById.get(id);
      if (!activity) {
        return errorResponse(404, "NOT_FOUND", `活动不存在: ${id}`);
      }
      const funnel = ensureFunnel(activity.activityId);
      funnel.init += 1;
      trackParticipant(funnel, participant.participantId);
      saveState(state);

      const inv = ensureInventory(activity);
      const q = quotaFor(activity);
      return jsonResponse({
        activity,
        participant,
        quota: {
          remainingPlaysToday: q.remainingPlaysToday,
          maxPlaysPerDay: q.maxPlaysPerDay,
          totalPlaysUsed: q.totalPlaysUsed,
        },
        prizeInventory: activity.prizes.map((p) => ({
          prizeId: p.prizeId,
          remainingStock: p.kind === "none" ? null : Math.max(0, inv[p.prizeId] ?? p.totalStock),
        })),
        serverTime: new Date().toISOString(),
      });
    }

    const sessionMatch = pathname.match(/^\/api\/activities\/([^/]+)\/sessions$/);
    if (method === "POST" && sessionMatch) {
      const id = decodeURIComponent(sessionMatch[1]!);
      const activity = activityById.get(id);
      if (!activity) {
        return errorResponse(404, "NOT_FOUND", `活动不存在: ${id}`);
      }
      if (!isMockActivityOpen(activity)) {
        return errorResponse(400, "ACTIVITY_INACTIVE", "当前活动未开启或不在活动时间窗内");
      }
      const q = quotaFor(activity);
      if (q.remainingPlaysToday <= 0) {
        return errorResponse(
          400,
          "NO_PLAYS_LEFT",
          "今日次数已用完，请明日再来（演示模式可清除浏览器 localStorage 重置）",
        );
      }
      const now = new Date();
      const session: MockSession = {
        sessionId: randomId("sess"),
        activityId: activity.activityId,
        participantId: participant.participantId,
        playToken: randomId("ptok"),
        issuedAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + 15 * 60_000).toISOString(),
        finished: false,
        score: 0,
        eligibleForDraw: activity.rules.minScoreToDraw === undefined,
        drawn: false,
      };
      sessions.set(session.sessionId, session);
      const funnel = ensureFunnel(activity.activityId);
      funnel.session += 1;
      trackParticipant(funnel, participant.participantId);
      saveState(state);
      return jsonResponse({
        sessionId: session.sessionId,
        activityId: session.activityId,
        playToken: session.playToken,
        issuedAt: session.issuedAt,
        expiresAt: session.expiresAt,
        remainingPlaysToday: q.remainingPlaysToday,
      });
    }

    const finishMatch = pathname.match(/^\/api\/sessions\/([^/]+)\/finish$/);
    if (method === "POST" && finishMatch) {
      const sessionId = decodeURIComponent(finishMatch[1]!);
      const session = sessions.get(sessionId);
      if (!session) {
        return errorResponse(404, "NOT_FOUND", "会话不存在");
      }
      const body = parseBody();
      if (body.playToken !== session.playToken) {
        return errorResponse(403, "INVALID_PLAY_TOKEN", "无效的游玩凭证");
      }
      if (session.finished) {
        return errorResponse(409, "SESSION_ALREADY_FINISHED", "该局游戏已结算");
      }
      const activity = activityById.get(session.activityId);
      if (!activity) {
        return errorResponse(404, "NOT_FOUND", "活动不存在");
      }
      const rawScore = Number(body.score ?? 0);
      const acceptedScore = Number.isFinite(rawScore) && rawScore >= 0 ? Math.floor(rawScore) : 0;
      session.finished = true;
      session.score = acceptedScore;
      const minScore = activity.rules.minScoreToDraw ?? 0;
      session.eligibleForDraw = acceptedScore >= minScore;

      const funnel = ensureFunnel(activity.activityId);
      funnel.finished += 1;
      if (session.eligibleForDraw) {
        funnel.eligible += 1;
      }

      const prevBest = state.bestScoreByActivity[activity.activityId] ?? 0;
      const bestScore = Math.max(prevBest, acceptedScore);
      state.bestScoreByActivity[activity.activityId] = bestScore;
      saveState(state);

      const { self } = buildLeaderboard(activity.activityId, participant);
      return jsonResponse({
        sessionId: session.sessionId,
        acceptedScore,
        bestScore,
        rank: self?.rank ?? null,
        eligibleForDraw: session.eligibleForDraw,
      });
    }

    const drawMatch = pathname.match(/^\/api\/activities\/([^/]+)\/draws$/);
    if (method === "POST" && drawMatch) {
      const id = decodeURIComponent(drawMatch[1]!);
      const activity = activityById.get(id);
      if (!activity) {
        return errorResponse(404, "NOT_FOUND", `活动不存在: ${id}`);
      }
      const body = parseBody();
      const idempotencyKey =
        typeof body.idempotencyKey === "string" ? body.idempotencyKey : "";
      const sessionId =
        typeof body.sessionId === "string" ? body.sessionId : "";
      const playToken =
        typeof body.playToken === "string" ? body.playToken : "";

      const existing = idempotencyKey ? state.drawsByKey[idempotencyKey] : undefined;
      if (existing) {
        if (existing.sessionId && existing.sessionId !== sessionId) {
          return errorResponse(
            409,
            "IDEMPOTENCY_CONFLICT",
            "该幂等键已被其他游玩会话使用",
          );
        }
        return jsonResponse({
          drawId: existing.drawId,
          idempotencyKey: existing.idempotencyKey,
          outcome: existing.outcome,
          remainingPlaysToday: existing.remainingPlaysToday,
          replayed: true,
        });
      }

      if (!isMockActivityOpen(activity)) {
        return errorResponse(
          400,
          "ACTIVITY_INACTIVE",
          "当前活动未开启或不在活动时间窗内",
        );
      }

      const session = sessions.get(sessionId);
      if (!session || session.activityId !== id) {
        return errorResponse(404, "NOT_FOUND", "会话不存在或已过期");
      }
      if (session.playToken !== playToken) {
        return errorResponse(403, "INVALID_PLAY_TOKEN", "无效的游玩凭证");
      }
      if (session.drawn) {
        return errorResponse(
          409,
          "IDEMPOTENCY_CONFLICT",
          "该游玩会话已完成抽奖，不可使用不同幂等键重复抽奖",
        );
      }
      if (
        activity.rules.minScoreToDraw !== undefined &&
        activity.rules.minScoreToDraw > 0 &&
        !session.eligibleForDraw
      ) {
        return errorResponse(
          400,
          "SCORE_THRESHOLD_NOT_MET",
          `得分未达到抽奖门槛（需 ${activity.rules.minScoreToDraw} 分）`,
        );
      }

      const q = quotaFor(activity);
      if (q.remainingPlaysToday <= 0) {
        return errorResponse(
          400,
          "NO_PLAYS_LEFT",
          "今日次数已用完，请明日再来（演示模式可清除浏览器 localStorage 重置）",
        );
      }

      const inv = ensureInventory(activity);
      const picked = pickWeightedPrize(activity, inv);

      state.playsByActivityDay[q.key] = (state.playsByActivityDay[q.key] ?? 0) + 1;
      state.totalPlaysByActivity[id] = (state.totalPlaysByActivity[id] ?? 0) + 1;
      const funnel = ensureFunnel(activity.activityId);
      if (!session.finished) {
        funnel.finished += 1;
        funnel.eligible += 1;
      }
      funnel.drawn += 1;
      session.drawn = true;

      const remainingPlaysToday = Math.max(0, q.remainingPlaysToday - 1);
      let outcome: MockDrawResult["outcome"];

      if (picked === null) {
        outcome = {
          kind: "miss",
          prizeId: null,
          prizeName: "奖品已领完",
          message: "奖品已领完，感谢参与",
        };
      } else if (picked.kind === "none") {
        outcome = {
          kind: "miss",
          prizeId: picked.prizeId,
          prizeName: picked.name,
          message: "差一点点就中奖啦，再试一次吧！",
        };
      } else if ((inv[picked.prizeId] ?? picked.totalStock) <= 0) {
        outcome = {
          kind: "miss",
          prizeId: null,
          prizeName: "奖品已领完",
          message: "奖品已领完，感谢参与",
        };
      } else if (picked.kind === "redeem_code") {
        inv[picked.prizeId] = Math.max(0, (inv[picked.prizeId] ?? picked.totalStock) - 1);
        const record: PrizeRecord = {
          recordId: parsePrizeRecordId(randomId("rec")),
          activityId: activity.activityId,
          participantId: participant.participantId,
          prizeId: picked.prizeId,
          prizeName: picked.name,
          prizeImageUrl: picked.imageUrl,
          wonAt: new Date().toISOString(),
          status: "issued",
          kind: "redeem_code",
          redeemCode: parseRedeemCode(generateRedeemCode()),
          instructions: picked.instructions,
          expiresAt: picked.expiresAt,
        };
        state.records.unshift(record);
        outcome = { kind: "win", record };
      } else {
        inv[picked.prizeId] = Math.max(0, (inv[picked.prizeId] ?? picked.totalStock) - 1);
        const record: PrizeRecord = {
          recordId: parsePrizeRecordId(randomId("rec")),
          activityId: activity.activityId,
          participantId: participant.participantId,
          prizeId: picked.prizeId,
          prizeName: picked.name,
          prizeImageUrl: picked.imageUrl,
          wonAt: new Date().toISOString(),
          status: "pending_lead",
          kind: "lead_capture",
          requiredFields: picked.requiredFields,
        };
        state.records.unshift(record);
        outcome = { kind: "win", record };
      }

      const result: MockDrawResult = {
        sessionId: session.sessionId,
        drawId: randomId("draw"),
        idempotencyKey,
        outcome,
        remainingPlaysToday,
      };
      if (idempotencyKey) {
        state.drawsByKey[idempotencyKey] = result;
      }
      saveState(state);
      return jsonResponse({
        drawId: result.drawId,
        idempotencyKey: result.idempotencyKey,
        outcome: result.outcome,
        remainingPlaysToday: result.remainingPlaysToday,
        replayed: false,
      });
    }

    const lbMatch = pathname.match(/^\/api\/activities\/([^/]+)\/leaderboard$/);
    if (method === "GET" && lbMatch) {
      const id = decodeURIComponent(lbMatch[1]!);
      if (!activityById.has(id)) {
        return errorResponse(404, "NOT_FOUND", `活动不存在: ${id}`);
      }
      const { entries, self } = buildLeaderboard(id, participant);
      return jsonResponse({ activityId: id, entries, self });
    }

    const myPrizesMatch = pathname.match(/^\/api\/activities\/([^/]+)\/my-prizes$/);
    if (method === "GET" && myPrizesMatch) {
      const id = decodeURIComponent(myPrizesMatch[1]!);
      if (!activityById.has(id)) {
        return errorResponse(404, "NOT_FOUND", `活动不存在: ${id}`);
      }
      const records = state.records.filter((r) => r.activityId === id);
      return jsonResponse({ activityId: id, records });
    }

    const leadMatch = pathname.match(/^\/api\/prizes\/([^/]+)\/lead$/);
    if (method === "POST" && leadMatch) {
      const recordId = decodeURIComponent(leadMatch[1]!);
      const idx = state.records.findIndex((r) => r.recordId === recordId);
      if (idx === -1) {
        return errorResponse(404, "NOT_FOUND", "中奖记录不存在");
      }
      const record = state.records[idx]!;
      if (record.kind !== "lead_capture") {
        return errorResponse(400, "BAD_REQUEST", "该奖品无需填写领奖信息");
      }
      if (record.status !== "pending_lead") {
        return errorResponse(409, "LEAD_ALREADY_SUBMITTED", "已提交过领奖信息");
      }
      const body = parseBody();
      const lead = (body.lead ?? {}) as LeadInfo;
      const check = validateRequiredLeadFields(lead, record.requiredFields);
      if (!check.ok) {
        return errorResponse(400, "LEAD_VALIDATION_FAILED", "请完整填写正确的领奖信息", {
          issues: check.issues,
        });
      }
      const updated: PrizeRecord = {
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
        lead: check.lead,
        submittedAt: new Date().toISOString(),
      };
      state.records[idx] = updated;
      saveState(state);
      return jsonResponse({ record: updated });
    }

    if (method === "POST" && pathname === "/api/admin/redeem/verify") {
      const adminKey = readHeader(init?.headers, "x-admin-key")?.trim();
      if (!adminKey) {
        return errorResponse(
          403,
          "FORBIDDEN",
          "请输入管理端密钥（演示模式可输入任意非空密钥核销自己抽中的兑换码）",
        );
      }
      const body = parseBody();
      const code =
        typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
      const operatorId =
        typeof body.operatorId === "string" && body.operatorId.trim()
          ? body.operatorId.trim().slice(0, 64)
          : "demo-operator";
      const idx = state.records.findIndex(
        (r) =>
          r.kind === "redeem_code" &&
          r.redeemCode?.toUpperCase() === code,
      );
      if (idx === -1) {
        return errorResponse(404, "REDEEM_CODE_NOT_FOUND", `未找到兑换码: ${code}`);
      }
      const record = state.records[idx]!;
      if (record.status === "redeemed") {
        return errorResponse(409, "REDEEM_CODE_ALREADY_REDEEMED", "该兑换码已核销");
      }
      const updated: RedeemedPrizeRecord = {
        recordId: record.recordId,
        activityId: record.activityId,
        participantId: record.participantId,
        prizeId: record.prizeId,
        prizeName: record.prizeName,
        prizeImageUrl: record.prizeImageUrl,
        wonAt: record.wonAt,
        status: "redeemed",
        kind: "redeem_code",
        redeemedAt: new Date().toISOString(),
        operatorId,
        redeemCode: record.kind === "redeem_code" ? record.redeemCode : undefined,
      };
      state.records[idx] = updated;
      saveState(state);
      return jsonResponse({ verified: true, record: updated });
    }

    const adminActivityMatch = pathname.match(/^\/api\/admin\/activities\/([^/]+)$/);
    if (method === "GET" && adminActivityMatch) {
      const authError = requireMockAdmin(init?.headers);
      if (authError) {
        return authError;
      }
      const id = decodeURIComponent(adminActivityMatch[1]!);
      const parsedId = ActivityIdSchema.safeParse(id);
      if (!parsedId.success) {
        return errorResponse(400, "BAD_REQUEST", "无效的活动 ID");
      }
      const activity = activityById.get(parsedId.data);
      if (!activity) {
        return errorResponse(404, "NOT_FOUND", `活动不存在: ${id}`);
      }
      const inv = ensureInventory(activity);
      return jsonResponse({
        activity,
        prizeInventory: activity.prizes.map((p) => ({
          prizeId: p.prizeId,
          remainingStock:
            p.kind === "none" ? null : Math.max(0, inv[p.prizeId] ?? p.totalStock),
        })),
      });
    }

    if (method === "POST" && pathname === "/api/admin/activities") {
      const authError = requireMockAdmin(init?.headers);
      if (authError) {
        return authError;
      }
      const parsedReq = AdminUpsertActivityRequestSchema.safeParse(parseBody());
      if (!parsedReq.success) {
        return errorResponse(400, "BAD_REQUEST", "无效的活动提交数据");
      }
      const validated = validateMockActivityForUpsert(parsedReq.data.activity);
      if (!validated.ok) {
        return validated.response;
      }
      if (activityById.has(validated.activity.activityId)) {
        return errorResponse(
          409,
          "CONFLICT",
          `活动 ID 已存在: ${validated.activity.activityId}`,
        );
      }
      activityById.set(validated.activity.activityId, validated.activity);
      state.customActivities[validated.activity.activityId] = validated.activity;
      syncInventoryAfterUpsert(validated.activity);
      saveState(state);
      return jsonResponse({ activity: validated.activity, created: true });
    }

    if (method === "PUT" && adminActivityMatch) {
      const authError = requireMockAdmin(init?.headers);
      if (authError) {
        return authError;
      }
      const id = decodeURIComponent(adminActivityMatch[1]!);
      const parsedId = ActivityIdSchema.safeParse(id);
      if (!parsedId.success) {
        return errorResponse(400, "BAD_REQUEST", "无效的活动 ID");
      }
      const parsedReq = AdminUpsertActivityRequestSchema.safeParse(parseBody());
      if (!parsedReq.success) {
        return errorResponse(400, "BAD_REQUEST", "无效的活动提交数据");
      }
      if (parsedId.data !== parsedReq.data.activity.activityId) {
        return errorResponse(
          400,
          "BAD_REQUEST",
          "路径 activityId 与请求体 activity.activityId 不一致",
        );
      }
      const validated = validateMockActivityForUpsert(parsedReq.data.activity);
      if (!validated.ok) {
        return validated.response;
      }
      if (!activityById.has(validated.activity.activityId)) {
        return errorResponse(
          404,
          "NOT_FOUND",
          `活动不存在: ${validated.activity.activityId}`,
        );
      }
      activityById.set(validated.activity.activityId, validated.activity);
      state.customActivities[validated.activity.activityId] = validated.activity;
      syncInventoryAfterUpsert(validated.activity);
      saveState(state);
      return jsonResponse({ activity: validated.activity, created: false });
    }

    if (method === "GET" && pathname === "/api/admin/analytics/funnel") {
      const authError = requireMockAdmin(init?.headers);
      if (authError) {
        return authError;
      }
      const rawActivityId = url.searchParams.get("activityId")?.trim() ?? "";
      let targetActivity: ActivitySnapshot | null = null;
      if (rawActivityId.length > 0) {
        const parsedId = ActivityIdSchema.safeParse(rawActivityId);
        if (!parsedId.success) {
          return errorResponse(400, "BAD_REQUEST", "无效的 activityId 查询参数");
        }
        const found = activityById.get(parsedId.data);
        if (!found) {
          return errorResponse(404, "NOT_FOUND", `活动不存在: ${rawActivityId}`);
        }
        targetActivity = found;
      }

      const targetIds = targetActivity
        ? [targetActivity.activityId]
        : Array.from(activityById.keys());

      let initCount = 0;
      let sessionCount = 0;
      let finishedCount = 0;
      let eligibleCount = 0;
      let drawnCount = 0;
      const uniqueParticipants = new Set<string>();

      for (const actId of targetIds) {
        const f = state.funnelByActivity[actId];
        if (!f) {
          continue;
        }
        initCount += f.init;
        sessionCount += f.session;
        finishedCount += f.finished;
        eligibleCount += f.eligible;
        drawnCount += f.drawn;
        for (const pid of f.participantIds ?? []) {
          uniqueParticipants.add(pid);
        }
      }

      const scopedRecords = targetActivity
        ? state.records.filter((r) => r.activityId === targetActivity.activityId)
        : state.records;

      let wonCount = 0;
      let leadSubmittedCount = 0;
      let redeemedCount = 0;
      const recordStatsByActPrize = new Map<
        string,
        {
          prizeId: PrizeConfig["prizeId"];
          prizeName: string;
          kind: "redeem_code" | "lead_capture";
          wonCount: number;
          redeemedCount: number;
        }
      >();

      for (const record of scopedRecords) {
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
        const key = `${record.activityId}::${record.prizeId}`;
        const cur = recordStatsByActPrize.get(key) ?? {
          prizeId: record.prizeId,
          prizeName: record.prizeName,
          kind: record.kind,
          wonCount: 0,
          redeemedCount: 0,
        };
        cur.wonCount += 1;
        if (isRedeemed) {
          cur.redeemedCount += 1;
        }
        recordStatsByActPrize.set(key, cur);
      }

      const countMap: Record<AnalyticsFunnelStepKey, number> = {
        init: initCount,
        session: sessionCount,
        finished: finishedCount,
        eligible: eligibleCount,
        drawn: drawnCount,
        won: wonCount,
        lead_submitted: leadSubmittedCount,
        redeemed: redeemedCount,
      };
      const steps: AnalyticsFunnelStep[] = MOCK_FUNNEL_STEP_DEFS.map(
        ({ key, label }) => ({
          key,
          label,
          count: countMap[key],
          rateFromInit:
            initCount > 0
              ? Math.min(1, Number((countMap[key] / initCount).toFixed(4)))
              : 0,
        }),
      );

      let prizeBreakdown: AnalyticsPrizeBreakdown[];
      if (targetActivity) {
        const inv = ensureInventory(targetActivity);
        const configuredPrizeIds = new Set<string>();
        prizeBreakdown = targetActivity.prizes.map((prize) => {
          configuredPrizeIds.add(prize.prizeId);
          const stats = recordStatsByActPrize.get(
            `${targetActivity.activityId}::${prize.prizeId}`,
          );
          return {
            prizeId: prize.prizeId,
            name: prize.name,
            kind: prize.kind,
            weight: prize.weight,
            totalStock: prize.kind === "none" ? null : prize.totalStock,
            remainingStock:
              prize.kind === "none"
                ? null
                : Math.max(0, inv[prize.prizeId] ?? prize.totalStock),
            wonCount: stats?.wonCount ?? 0,
            redeemedCount: stats?.redeemedCount ?? 0,
          };
        });
        const removedHistorical = Array.from(recordStatsByActPrize.values())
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
        for (const removed of removedHistorical) {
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
        const aggregated = new Map<
          string,
          {
            prizeId: PrizeConfig["prizeId"];
            name: string;
            kind: PrizeConfig["kind"];
            weight: number;
            totalStock: number | null;
            remainingStock: number | null;
            wonCount: number;
            redeemedCount: number;
          }
        >();
        const matchedKeys = new Set<string>();
        for (const act of activityById.values()) {
          const inv = ensureInventory(act);
          for (const prize of act.prizes) {
            if (prize.kind === "none") {
              continue;
            }
            const key = `${act.activityId}::${prize.prizeId}`;
            const stats = recordStatsByActPrize.get(key);
            if (stats) {
              matchedKeys.add(key);
            }
            const rem = Math.max(0, inv[prize.prizeId] ?? prize.totalStock);
            const existing = aggregated.get(prize.prizeId);
            if (!existing) {
              aggregated.set(prize.prizeId, {
                prizeId: prize.prizeId,
                name: prize.name,
                kind: prize.kind,
                weight: prize.weight,
                totalStock: prize.totalStock,
                remainingStock: rem,
                wonCount: stats?.wonCount ?? 0,
                redeemedCount: stats?.redeemedCount ?? 0,
              });
            } else {
              existing.weight += prize.weight;
              existing.totalStock = (existing.totalStock ?? 0) + prize.totalStock;
              existing.remainingStock = (existing.remainingStock ?? 0) + rem;
              existing.wonCount += stats?.wonCount ?? 0;
              existing.redeemedCount += stats?.redeemedCount ?? 0;
            }
          }
        }
        for (const [key, stat] of recordStatsByActPrize.entries()) {
          if (matchedKeys.has(key)) {
            continue;
          }
          const existing = aggregated.get(stat.prizeId);
          if (!existing) {
            aggregated.set(stat.prizeId, {
              prizeId: stat.prizeId,
              name: stat.prizeName,
              kind: stat.kind,
              weight: 0,
              totalStock: null,
              remainingStock: null,
              wonCount: stat.wonCount,
              redeemedCount: stat.redeemedCount,
            });
          } else {
            existing.wonCount += stat.wonCount;
            existing.redeemedCount += stat.redeemedCount;
          }
        }
        prizeBreakdown = Array.from(aggregated.values())
          .sort((a, b) => {
            if (b.wonCount !== a.wonCount) {
              return b.wonCount - a.wonCount;
            }
            if (b.redeemedCount !== a.redeemedCount) {
              return b.redeemedCount - a.redeemedCount;
            }
            return a.prizeId.localeCompare(b.prizeId);
          })
          .slice(0, 20);
      }

      const payload: ActivityAnalyticsFunnelResponse = {
        activityId: targetActivity ? targetActivity.activityId : null,
        title: targetActivity ? targetActivity.title : "全部活动汇总",
        totalActivities: targetActivity ? 1 : activityById.size,
        uniqueParticipants: uniqueParticipants.size,
        steps,
        prizeBreakdown,
        generatedAt: new Date().toISOString(),
      };
      return jsonResponse(payload);
    }

    return errorResponse(404, "NOT_FOUND", `Mock API 未实现: ${method} ${pathname}`);
  };
}
