import cors from "@fastify/cors";
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
} from "fastify";
import { z } from "zod";
import {
  ActivityAnalyticsFunnelResponseSchema,
  ActivityIdSchema,
  ActivityInitResponseSchema,
  ActivityListResponseSchema,
  AdminActivityResponseSchema,
  AdminGetActivityResponseSchema,
  AdminUpsertActivityRequestSchema,
  ApiErrorSchema,
  CreateSessionRequestSchema,
  CreateSessionResponseSchema,
  DrawRequestSchema,
  DrawResponseSchema,
  FinishSessionRequestSchema,
  FinishSessionResponseSchema,
  GuestAuthRequestSchema,
  GuestAuthResponseSchema,
  IsoDateTimeSchema,
  LeaderboardResponseSchema,
  MyPrizesResponseSchema,
  PrizeRecordIdSchema,
  SessionIdSchema,
  SubmitLeadResponseSchema,
  VerifyRedeemRequestSchema,
  VerifyRedeemResponseSchema,
  type ActivityId,
} from "@h5-games/contract";
import { toApiError, type StoreResult } from "./domain/errors.js";
import {
  parseHostEnvHeader,
  requireAdmin,
  requireParticipant,
  resolveAdminApiKeyFromEnv,
  resolveInitParticipant,
  resolveOptionalParticipant,
  type ParticipantAuthConfig,
} from "./http/auth.js";
import {
  ParticipantAuthModeSchema,
  createGuestParticipantProfile,
  resolveParticipantAuthModeFromEnv,
  resolveParticipantTokenSecretFromEnv,
  signParticipantToken,
  type ParticipantAuthMode,
} from "./http/participant-token.js";
import {
  DEFAULT_API_RATE_LIMITS,
  InMemoryRateLimiter,
  type ApiRateLimitConfig,
  type RateLimitRule,
  type RateLimiter,
} from "./http/rate-limiter.js";
import { InMemoryGameStore, type GameStore } from "./store/game-store.js";

export interface CreateApiServerOptions {
  readonly store?: GameStore;
  readonly ownStore?: boolean;
  readonly logger?: boolean;
  readonly adminApiKey?: string;
  readonly participantTokenSecret?: string;
  readonly participantAuthMode?: ParticipantAuthMode;
  readonly rateLimiter?: RateLimiter;
  readonly rateLimits?: Partial<ApiRateLimitConfig>;
  readonly trustProxy?: boolean;
  readonly now?: () => number;
}

const ActivityParamsSchema = z.object({
  activityId: ActivityIdSchema,
});

const SessionParamsSchema = z.object({
  sessionId: SessionIdSchema,
});

const PrizeRecordParamsSchema = z.object({
  recordId: PrizeRecordIdSchema,
});

const LeaderboardQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const AnalyticsFunnelQuerySchema = z.object({
  activityId: z.string().trim().optional(),
});

const RawSubmitLeadBodySchema = z.object({
  lead: z.object({
    name: z.string().optional(),
    phone: z.string().optional(),
    address: z.string().optional(),
    wechatId: z.string().optional(),
  }),
});

const HealthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal("@h5-games/api"),
  driver: z.enum(["memory", "postgres-redis"]).optional(),
  authMode: ParticipantAuthModeSchema.optional(),
  serverTime: IsoDateTimeSchema,
});

const ClientHttpErrorSchema = z.object({
  statusCode: z.number().int().min(400).max(499),
  message: z.string().optional(),
});

function sendBadRequest(
  reply: FastifyReply,
  message: string,
  zodError?: z.ZodError,
): FastifyReply {
  const payload = ApiErrorSchema.parse({
    code: "BAD_REQUEST",
    message,
    ...(zodError !== undefined
      ? {
          details: {
            issues: zodError.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          },
        }
      : {}),
  });
  return reply.status(400).send(payload);
}

function sendStoreResult<T>(
  reply: FastifyReply,
  result: StoreResult<T>,
  outputSchema: z.ZodType<T>,
): FastifyReply {
  if (!result.ok) {
    return reply
      .status(result.error.statusCode)
      .send(ApiErrorSchema.parse(toApiError(result.error)));
  }
  return reply.status(200).send(outputSchema.parse(result.value));
}

export async function createApiServer(
  options: CreateApiServerOptions = {},
): Promise<FastifyInstance> {
  const store: GameStore = options.store ?? new InMemoryGameStore();
  const ownsStore = options.ownStore ?? options.store === undefined;
  const adminApiKey =
    options.adminApiKey?.trim() || resolveAdminApiKeyFromEnv(process.env);
  const participantTokenSecret =
    options.participantTokenSecret?.trim() ||
    resolveParticipantTokenSecretFromEnv(process.env);
  const participantAuthMode =
    options.participantAuthMode ??
    resolveParticipantAuthModeFromEnv(process.env);
  const participantAuthConfig: ParticipantAuthConfig = {
    mode: participantAuthMode,
    secret: participantTokenSecret,
    now: options.now,
  };
  const rateLimiter: RateLimiter =
    options.rateLimiter ?? new InMemoryRateLimiter({ now: options.now });
  const rateLimits: ApiRateLimitConfig = {
    guestAuthByIp:
      options.rateLimits?.guestAuthByIp ?? DEFAULT_API_RATE_LIMITS.guestAuthByIp,
    gameplayByParticipant:
      options.rateLimits?.gameplayByParticipant ??
      DEFAULT_API_RATE_LIMITS.gameplayByParticipant,
    gameplayByIp:
      options.rateLimits?.gameplayByIp ?? DEFAULT_API_RATE_LIMITS.gameplayByIp,
    adminRedeemByIp:
      options.rateLimits?.adminRedeemByIp ??
      DEFAULT_API_RATE_LIMITS.adminRedeemByIp,
  };

  async function enforceRateLimit(input: {
    readonly reply: FastifyReply;
    readonly scope: string;
    readonly key: string;
    readonly rule: RateLimitRule;
  }): Promise<boolean> {
    const decision = await rateLimiter.consume({
      scope: input.scope,
      key: input.key,
      limit: input.rule.max,
      windowMs: input.rule.windowMs,
    });
    input.reply.header("x-ratelimit-limit", String(decision.limit));
    input.reply.header("x-ratelimit-remaining", String(decision.remaining));
    if (!decision.allowed) {
      input.reply.header("retry-after", String(decision.retryAfterSec));
      input.reply.status(429).send(
        ApiErrorSchema.parse({
          code: "RATE_LIMITED",
          message: "请求过于频繁，请稍后再试",
          details: { retryAfterSec: decision.retryAfterSec },
        }),
      );
      return false;
    }
    return true;
  }

  const app = Fastify({
    logger: options.logger ?? false,
    trustProxy: options.trustProxy ?? false,
  });

  if (ownsStore && store.close !== undefined) {
    const closeStore = store.close.bind(store);
    app.addHook("onClose", async () => {
      await closeStore();
    });
  }

  await app.register(cors, {
    origin: true,
  });

  app.setNotFoundHandler((_request, reply) => {
    return reply.status(404).send(
      ApiErrorSchema.parse({
        code: "NOT_FOUND",
        message: "Route not found",
      }),
    );
  });

  app.setErrorHandler((error: unknown, request, reply) => {
    const clientError = ClientHttpErrorSchema.safeParse(error);
    if (clientError.success) {
      const msg = clientError.data.message?.trim();
      return reply.status(clientError.data.statusCode).send(
        ApiErrorSchema.parse({
          code: "BAD_REQUEST",
          message: msg && msg.length > 0 ? msg : "Bad request",
        }),
      );
    }

    request.log.error({ err: error }, "Unhandled API error");
    return reply.status(500).send(
      ApiErrorSchema.parse({
        code: "INTERNAL_ERROR",
        message: "Internal server error",
      }),
    );
  });

  app.get("/health", async (_request, reply) => {
    const body = HealthResponseSchema.parse({
      ok: true,
      service: "@h5-games/api",
      driver: store.driver ?? "memory",
      authMode: participantAuthMode,
      serverTime: new Date().toISOString(),
    });
    return reply.status(200).send(body);
  });

  app.post("/api/auth/guest", async (request, reply) => {
    const allowed = await enforceRateLimit({
      reply,
      scope: "guest_auth_ip",
      key: request.ip,
      rule: rateLimits.guestAuthByIp,
    });
    if (!allowed) {
      return reply;
    }

    const rawBody: unknown =
      request.body === undefined || request.body === null ? {} : request.body;
    const body = GuestAuthRequestSchema.safeParse(rawBody);
    if (!body.success) {
      return sendBadRequest(reply, "Invalid guest auth payload", body.error);
    }

    const hostEnv = body.data.hostEnv ?? parseHostEnvHeader(request.headers);
    const participant = createGuestParticipantProfile({
      hostEnv,
      displayName: body.data.displayName,
    });
    const signed = signParticipantToken({
      participant,
      secret: participantTokenSecret,
      nowMs: options.now?.(),
    });

    return reply.status(200).send(
      GuestAuthResponseSchema.parse({
        token: signed.token,
        participant,
        expiresAt: signed.expiresAt,
      }),
    );
  });

  app.get("/api/activities", async (_request, reply) => {
    const result = await store.listActivities();
    return sendStoreResult(reply, result, ActivityListResponseSchema);
  });

  app.get("/api/activities/:activityId/init", async (request, reply) => {
    const params = ActivityParamsSchema.safeParse(request.params);
    if (!params.success) {
      return sendBadRequest(reply, "Invalid activityId parameter", params.error);
    }

    const participantAuth = resolveInitParticipant(
      request.headers,
      participantAuthConfig,
    );
    if (!participantAuth.ok) {
      return reply
        .status(participantAuth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(participantAuth.error)));
    }

    const result = await store.getActivityInit({
      activityId: params.data.activityId,
      participant: participantAuth.value,
    });
    return sendStoreResult(reply, result, ActivityInitResponseSchema);
  });

  app.post("/api/activities/:activityId/sessions", async (request, reply) => {
    const ipAllowed = await enforceRateLimit({
      reply,
      scope: "gameplay_ip",
      key: request.ip,
      rule: rateLimits.gameplayByIp,
    });
    if (!ipAllowed) {
      return reply;
    }

    const params = ActivityParamsSchema.safeParse(request.params);
    if (!params.success) {
      return sendBadRequest(reply, "Invalid activityId parameter", params.error);
    }

    const auth = requireParticipant(request.headers, participantAuthConfig);
    if (!auth.ok) {
      return reply
        .status(auth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(auth.error)));
    }

    const pidAllowed = await enforceRateLimit({
      reply,
      scope: "gameplay_pid",
      key: auth.value.participantId,
      rule: rateLimits.gameplayByParticipant,
    });
    if (!pidAllowed) {
      return reply;
    }

    const rawBody: unknown =
      request.body === undefined || request.body === null ? {} : request.body;
    const body = CreateSessionRequestSchema.safeParse(rawBody);
    if (!body.success) {
      return sendBadRequest(
        reply,
        "Invalid create session payload",
        body.error,
      );
    }

    const participant =
      body.data.hostEnv !== undefined
        ? { ...auth.value, hostEnv: body.data.hostEnv }
        : auth.value;

    const result = await store.createSession({
      activityId: params.data.activityId,
      participant,
    });
    return sendStoreResult(reply, result, CreateSessionResponseSchema);
  });

  app.post("/api/sessions/:sessionId/finish", async (request, reply) => {
    const ipAllowed = await enforceRateLimit({
      reply,
      scope: "gameplay_ip",
      key: request.ip,
      rule: rateLimits.gameplayByIp,
    });
    if (!ipAllowed) {
      return reply;
    }

    const params = SessionParamsSchema.safeParse(request.params);
    if (!params.success) {
      return sendBadRequest(reply, "Invalid sessionId parameter", params.error);
    }

    const auth = requireParticipant(request.headers, participantAuthConfig);
    if (!auth.ok) {
      return reply
        .status(auth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(auth.error)));
    }

    const pidAllowed = await enforceRateLimit({
      reply,
      scope: "gameplay_pid",
      key: auth.value.participantId,
      rule: rateLimits.gameplayByParticipant,
    });
    if (!pidAllowed) {
      return reply;
    }

    const body = FinishSessionRequestSchema.safeParse(request.body);
    if (!body.success) {
      return sendBadRequest(
        reply,
        "Invalid finish session payload",
        body.error,
      );
    }

    const result = await store.finishSession({
      sessionId: params.data.sessionId,
      participantId: auth.value.participantId,
      playToken: body.data.playToken,
      score: body.data.score,
      durationMs: body.data.durationMs,
      metrics: body.data.metrics,
    });
    return sendStoreResult(reply, result, FinishSessionResponseSchema);
  });

  app.post("/api/activities/:activityId/draws", async (request, reply) => {
    const ipAllowed = await enforceRateLimit({
      reply,
      scope: "gameplay_ip",
      key: request.ip,
      rule: rateLimits.gameplayByIp,
    });
    if (!ipAllowed) {
      return reply;
    }

    const params = ActivityParamsSchema.safeParse(request.params);
    if (!params.success) {
      return sendBadRequest(reply, "Invalid activityId parameter", params.error);
    }

    const auth = requireParticipant(request.headers, participantAuthConfig);
    if (!auth.ok) {
      return reply
        .status(auth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(auth.error)));
    }

    const pidAllowed = await enforceRateLimit({
      reply,
      scope: "gameplay_pid",
      key: auth.value.participantId,
      rule: rateLimits.gameplayByParticipant,
    });
    if (!pidAllowed) {
      return reply;
    }

    const body = DrawRequestSchema.safeParse(request.body);
    if (!body.success) {
      return sendBadRequest(reply, "Invalid draw request payload", body.error);
    }

    const result = await store.draw({
      activityId: params.data.activityId,
      participantId: auth.value.participantId,
      sessionId: body.data.sessionId,
      playToken: body.data.playToken,
      idempotencyKey: body.data.idempotencyKey,
    });
    return sendStoreResult(reply, result, DrawResponseSchema);
  });

  app.get("/api/activities/:activityId/leaderboard", async (request, reply) => {
    const params = ActivityParamsSchema.safeParse(request.params);
    if (!params.success) {
      return sendBadRequest(reply, "Invalid activityId parameter", params.error);
    }

    const query = LeaderboardQuerySchema.safeParse(request.query);
    if (!query.success) {
      return sendBadRequest(
        reply,
        "Invalid leaderboard query parameters",
        query.error,
      );
    }

    const participantAuth = resolveOptionalParticipant(
      request.headers,
      participantAuthConfig,
    );
    if (!participantAuth.ok) {
      return reply
        .status(participantAuth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(participantAuth.error)));
    }

    const result = await store.getLeaderboard({
      activityId: params.data.activityId,
      participantId: participantAuth.value?.participantId ?? null,
      limit: query.data.limit,
    });
    return sendStoreResult(reply, result, LeaderboardResponseSchema);
  });

  app.get("/api/activities/:activityId/my-prizes", async (request, reply) => {
    const params = ActivityParamsSchema.safeParse(request.params);
    if (!params.success) {
      return sendBadRequest(reply, "Invalid activityId parameter", params.error);
    }

    const auth = requireParticipant(request.headers, participantAuthConfig);
    if (!auth.ok) {
      return reply
        .status(auth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(auth.error)));
    }

    const result = await store.listMyPrizes({
      activityId: params.data.activityId,
      participantId: auth.value.participantId,
    });
    return sendStoreResult(reply, result, MyPrizesResponseSchema);
  });

  app.post("/api/prizes/:recordId/lead", async (request, reply) => {
    const ipAllowed = await enforceRateLimit({
      reply,
      scope: "gameplay_ip",
      key: request.ip,
      rule: rateLimits.gameplayByIp,
    });
    if (!ipAllowed) {
      return reply;
    }

    const params = PrizeRecordParamsSchema.safeParse(request.params);
    if (!params.success) {
      return sendBadRequest(reply, "Invalid recordId parameter", params.error);
    }

    const auth = requireParticipant(request.headers, participantAuthConfig);
    if (!auth.ok) {
      return reply
        .status(auth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(auth.error)));
    }

    const pidAllowed = await enforceRateLimit({
      reply,
      scope: "gameplay_pid",
      key: auth.value.participantId,
      rule: rateLimits.gameplayByParticipant,
    });
    if (!pidAllowed) {
      return reply;
    }

    const body = RawSubmitLeadBodySchema.safeParse(request.body);
    if (!body.success) {
      return sendBadRequest(
        reply,
        "Invalid lead submission payload",
        body.error,
      );
    }

    const result = await store.submitLead({
      recordId: params.data.recordId,
      participantId: auth.value.participantId,
      lead: body.data.lead,
    });
    return sendStoreResult(reply, result, SubmitLeadResponseSchema);
  });

  app.post("/api/admin/redeem/verify", async (request, reply) => {
    const ipAllowed = await enforceRateLimit({
      reply,
      scope: "admin_redeem_ip",
      key: request.ip,
      rule: rateLimits.adminRedeemByIp,
    });
    if (!ipAllowed) {
      return reply;
    }

    const adminAuth = requireAdmin(request.headers, adminApiKey);
    if (!adminAuth.ok) {
      return reply
        .status(adminAuth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(adminAuth.error)));
    }

    const body = VerifyRedeemRequestSchema.safeParse(request.body);
    if (!body.success) {
      return sendBadRequest(
        reply,
        "Invalid redeem verification payload",
        body.error,
      );
    }

    const result = await store.verifyRedeemCode({
      code: body.data.code,
      operatorId: body.data.operatorId,
    });
    request.log.info(
      {
        authScheme: adminAuth.value.scheme,
        operatorId: body.data.operatorId,
        code: body.data.code,
        verified: result.ok,
        errorCode: result.ok ? undefined : result.error.code,
      },
      "Admin redeem verification processed",
    );
    return sendStoreResult(reply, result, VerifyRedeemResponseSchema);
  });

  app.get("/api/admin/activities/:activityId", async (request, reply) => {
    const ipAllowed = await enforceRateLimit({
      reply,
      scope: "admin_manage_ip",
      key: request.ip,
      rule: rateLimits.adminRedeemByIp,
    });
    if (!ipAllowed) {
      return reply;
    }

    const adminAuth = requireAdmin(request.headers, adminApiKey);
    if (!adminAuth.ok) {
      return reply
        .status(adminAuth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(adminAuth.error)));
    }

    const params = ActivityParamsSchema.safeParse(request.params);
    if (!params.success) {
      return sendBadRequest(reply, "Invalid activityId parameter", params.error);
    }

    const result = await store.getActivityForAdmin({
      activityId: params.data.activityId,
    });
    return sendStoreResult(reply, result, AdminGetActivityResponseSchema);
  });

  app.post("/api/admin/activities", async (request, reply) => {
    const ipAllowed = await enforceRateLimit({
      reply,
      scope: "admin_manage_ip",
      key: request.ip,
      rule: rateLimits.adminRedeemByIp,
    });
    if (!ipAllowed) {
      return reply;
    }

    const adminAuth = requireAdmin(request.headers, adminApiKey);
    if (!adminAuth.ok) {
      return reply
        .status(adminAuth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(adminAuth.error)));
    }

    const body = AdminUpsertActivityRequestSchema.safeParse(request.body);
    if (!body.success) {
      return sendBadRequest(
        reply,
        "Invalid admin activity payload",
        body.error,
      );
    }

    const result = await store.upsertActivity({
      activity: body.data.activity,
      mode: "create",
    });
    request.log.info(
      {
        authScheme: adminAuth.value.scheme,
        activityId: body.data.activity.activityId,
        mode: "create",
        ok: result.ok,
        errorCode: result.ok ? undefined : result.error.code,
      },
      "Admin activity create processed",
    );
    return sendStoreResult(reply, result, AdminActivityResponseSchema);
  });

  app.put("/api/admin/activities/:activityId", async (request, reply) => {
    const ipAllowed = await enforceRateLimit({
      reply,
      scope: "admin_manage_ip",
      key: request.ip,
      rule: rateLimits.adminRedeemByIp,
    });
    if (!ipAllowed) {
      return reply;
    }

    const adminAuth = requireAdmin(request.headers, adminApiKey);
    if (!adminAuth.ok) {
      return reply
        .status(adminAuth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(adminAuth.error)));
    }

    const params = ActivityParamsSchema.safeParse(request.params);
    if (!params.success) {
      return sendBadRequest(reply, "Invalid activityId parameter", params.error);
    }

    const body = AdminUpsertActivityRequestSchema.safeParse(request.body);
    if (!body.success) {
      return sendBadRequest(
        reply,
        "Invalid admin activity payload",
        body.error,
      );
    }

    if (params.data.activityId !== body.data.activity.activityId) {
      return sendBadRequest(
        reply,
        "Path activityId must match body.activity.activityId",
      );
    }

    const result = await store.upsertActivity({
      activity: body.data.activity,
      mode: "update",
    });
    request.log.info(
      {
        authScheme: adminAuth.value.scheme,
        activityId: params.data.activityId,
        mode: "update",
        ok: result.ok,
        errorCode: result.ok ? undefined : result.error.code,
      },
      "Admin activity update processed",
    );
    return sendStoreResult(reply, result, AdminActivityResponseSchema);
  });

  app.get("/api/admin/analytics/funnel", async (request, reply) => {
    const ipAllowed = await enforceRateLimit({
      reply,
      scope: "admin_manage_ip",
      key: request.ip,
      rule: rateLimits.adminRedeemByIp,
    });
    if (!ipAllowed) {
      return reply;
    }

    const adminAuth = requireAdmin(request.headers, adminApiKey);
    if (!adminAuth.ok) {
      return reply
        .status(adminAuth.error.statusCode)
        .send(ApiErrorSchema.parse(toApiError(adminAuth.error)));
    }

    const query = AnalyticsFunnelQuerySchema.safeParse(request.query);
    if (!query.success) {
      return sendBadRequest(
        reply,
        "Invalid analytics funnel query parameters",
        query.error,
      );
    }

    let activityId: ActivityId | null = null;
    const rawActivityId = query.data.activityId;
    if (rawActivityId !== undefined && rawActivityId.length > 0) {
      const parsedId = ActivityIdSchema.safeParse(rawActivityId);
      if (!parsedId.success) {
        return sendBadRequest(
          reply,
          "Invalid activityId query parameter",
          parsedId.error,
        );
      }
      activityId = parsedId.data;
    }

    const result = await store.getAnalyticsFunnel({ activityId });
    return sendStoreResult(
      reply,
      result,
      ActivityAnalyticsFunnelResponseSchema,
    );
  });

  return app;
}
