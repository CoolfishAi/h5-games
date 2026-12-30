import {
  ActivitySnapshotSchema,
  HostEnvSchema,
  parseParticipantId,
  parsePrizeRecordId,
  parseRedeemCode,
  validateRequiredLeadFields,
  type ActivitySnapshot,
  type ActivitySummary,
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

interface PersistedState {
  playsByActivityDay: Record<string, number>;
  totalPlaysByActivity: Record<string, number>;
  bestScoreByActivity: Record<string, number>;
  inventoryByActivity: Record<string, Record<string, number>>;
  records: PrizeRecord[];
  drawsByKey: Record<string, MockDrawResult>;
}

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
): PrizeConfig {
  const available = activity.prizes.filter((prize) => {
    if (prize.kind === "none") {
      return true;
    }
    return (inventory[prize.prizeId] ?? prize.totalStock) > 0;
  });

  const pool = available.length > 0 ? available : activity.prizes;
  const totalWeight = pool.reduce((sum, p) => sum + Math.max(0, p.weight), 0);
  if (totalWeight <= 0) {
    return pool[pool.length - 1]!;
  }
  let roll = Math.random() * totalWeight;
  for (const prize of pool) {
    roll -= Math.max(0, prize.weight);
    if (roll <= 0) {
      return prize;
    }
  }
  return pool[pool.length - 1]!;
}

let installed = false;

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
  const sessions = new Map<string, MockSession>();
  const originalFetch = globalThis.fetch.bind(globalThis);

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
      const summaries: ActivitySummary[] = activities.map((a) => ({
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

      const existing = state.drawsByKey[idempotencyKey];
      if (existing) {
        return jsonResponse({ ...existing, replayed: true });
      }

      const session = sessions.get(sessionId);
      if (!session || session.activityId !== id) {
        return errorResponse(404, "NOT_FOUND", "会话不存在或已过期");
      }
      if (session.playToken !== playToken) {
        return errorResponse(403, "INVALID_PLAY_TOKEN", "无效的游玩凭证");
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
      session.drawn = true;

      const remainingPlaysToday = Math.max(0, q.remainingPlaysToday - 1);
      let outcome: MockDrawResult["outcome"];

      if (picked.kind === "none") {
        outcome = {
          kind: "miss",
          prizeId: picked.prizeId,
          prizeName: picked.name,
          message: "差一点点就中奖啦，再试一次吧！",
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
        drawId: randomId("draw"),
        idempotencyKey,
        outcome,
        remainingPlaysToday,
      };
      if (idempotencyKey) {
        state.drawsByKey[idempotencyKey] = result;
      }
      saveState(state);
      return jsonResponse({ ...result, replayed: false });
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

    return errorResponse(404, "NOT_FOUND", `Mock API 未实现: ${method} ${pathname}`);
  };
}
