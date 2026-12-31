import {
  ActivityAnalyticsFunnelResponseSchema,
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
  LeaderboardResponseSchema,
  MyPrizesResponseSchema,
  SubmitLeadRequestSchema,
  SubmitLeadResponseSchema,
  VerifyRedeemRequestSchema,
  VerifyRedeemResponseSchema,
  type ActivityAnalyticsFunnelResponse,
  type ActivityId,
  type ActivityInitResponse,
  type ActivityListResponse,
  type AdminActivityResponse,
  type AdminGetActivityResponse,
  type AdminUpsertActivityRequest,
  type ApiError,
  type ApiErrorCode,
  type CreateSessionRequest,
  type CreateSessionResponse,
  type DrawRequest,
  type DrawResponse,
  type FinishSessionRequest,
  type FinishSessionResponse,
  type GuestAuthRequest,
  type GuestAuthResponse,
  type LeaderboardResponse,
  type MyPrizesResponse,
  type PrizeRecordId,
  type SessionId,
  type SubmitLeadRequest,
  type SubmitLeadResponse,
  type VerifyRedeemResponse,
} from "@h5-games/contract";
import type { HostAuthResult, HostBridge } from "@h5-games/host-bridge";

interface SchemaParser<T> {
  safeParse(input: unknown):
    | { readonly success: true; readonly data: T }
    | {
        readonly success: false;
        readonly error: {
          readonly issues: readonly { readonly message: string }[];
        };
      };
}

export interface VerifyRedeemInput {
  readonly code: string;
  readonly operatorId: string;
}

export interface VerifyRedeemOptions {
  readonly adminKey?: string;
}

export class GameApiError extends Error {
  readonly status: number;
  readonly apiError: ApiError;
  readonly code: ApiErrorCode;

  constructor(status: number, apiError: ApiError) {
    super(apiError.message);
    this.name = "GameApiError";
    this.status = status;
    this.apiError = apiError;
    this.code = apiError.code;
  }
}

export function isGameApiError(error: unknown): error is GameApiError {
  return error instanceof GameApiError;
}

export const SIGNED_GUEST_TOKEN_STORAGE_KEY =
  "h5_games_participant_token_v1";

export function buildSignedParticipantHeaders(
  hostBridge: Pick<HostBridge, "env">,
  signedToken: string,
): Readonly<Record<string, string>> {
  return {
    "x-host-env": hostBridge.env,
    authorization: `Bearer ${signedToken}`,
  };
}

export function buildParticipantHeaders(
  hostBridge: Pick<HostBridge, "env">,
  auth: HostAuthResult,
): Readonly<Record<string, string>> {
  const headers: Record<string, string> = {
    "x-host-env": hostBridge.env,
  };

  switch (auth.kind) {
    case "guest": {
      headers["x-participant-id"] = auth.participantId;
      headers["x-participant-name"] = encodeURIComponent(auth.displayName);
      return headers;
    }
    case "token": {
      headers["x-participant-id"] = `${auth.channel}-user`;
      headers["x-participant-name"] = encodeURIComponent(auth.channel);
      headers.authorization = `Bearer ${auth.token}`;
      return headers;
    }
    case "oauth_redirect": {
      return headers;
    }
    default: {
      const _exhaustive: never = auth;
      return _exhaustive;
    }
  }
}

export interface GameApiClientOptions {
  readonly baseUrl?: string;
  readonly getHeaders: () =>
    | Readonly<Record<string, string>>
    | Promise<Readonly<Record<string, string>>>;
  readonly fetchImpl?: typeof fetch;
}

export interface GameApiClient {
  issueGuestSession(body?: GuestAuthRequest): Promise<GuestAuthResponse>;
  listActivities(): Promise<ActivityListResponse>;
  initActivity(activityId: ActivityId): Promise<ActivityInitResponse>;
  createSession(
    activityId: ActivityId,
    body?: CreateSessionRequest,
  ): Promise<CreateSessionResponse>;
  finishSession(
    sessionId: SessionId,
    body: FinishSessionRequest,
  ): Promise<FinishSessionResponse>;
  draw(activityId: ActivityId, body: DrawRequest): Promise<DrawResponse>;
  getLeaderboard(activityId: ActivityId): Promise<LeaderboardResponse>;
  getMyPrizes(activityId: ActivityId): Promise<MyPrizesResponse>;
  submitLead(
    recordId: PrizeRecordId,
    body: SubmitLeadRequest,
  ): Promise<SubmitLeadResponse>;
  verifyRedeem(
    body: VerifyRedeemInput,
    options?: VerifyRedeemOptions,
  ): Promise<VerifyRedeemResponse>;
  getAdminActivity(
    activityId: ActivityId,
    options?: VerifyRedeemOptions,
  ): Promise<AdminGetActivityResponse>;
  createAdminActivity(
    body: AdminUpsertActivityRequest,
    options?: VerifyRedeemOptions,
  ): Promise<AdminActivityResponse>;
  updateAdminActivity(
    activityId: ActivityId,
    body: AdminUpsertActivityRequest,
    options?: VerifyRedeemOptions,
  ): Promise<AdminActivityResponse>;
  getAnalyticsFunnel(
    activityId?: ActivityId | null,
    options?: VerifyRedeemOptions,
  ): Promise<ActivityAnalyticsFunnelResponse>;
}

function fallbackErrorCodeForStatus(status: number): ApiErrorCode {
  if (status === 400) {
    return "BAD_REQUEST";
  }
  if (status === 401) {
    return "UNAUTHORIZED";
  }
  if (status === 403) {
    return "FORBIDDEN";
  }
  if (status === 404) {
    return "NOT_FOUND";
  }
  if (status === 409) {
    return "CONFLICT";
  }
  if (status === 429) {
    return "RATE_LIMITED";
  }
  return "INTERNAL_ERROR";
}

function buildAdminExtraHeaders(
  adminOptions?: VerifyRedeemOptions,
): Readonly<Record<string, string>> | undefined {
  const trimmedAdminKey = adminOptions?.adminKey?.trim();
  return trimmedAdminKey && trimmedAdminKey.length > 0
    ? { "x-admin-key": trimmedAdminKey }
    : undefined;
}

async function readJsonSafe(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.trim().length === 0) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function joinUrl(baseUrl: string, path: string): string {
  const normalizedBase = baseUrl.endsWith("/")
    ? baseUrl.slice(0, -1)
    : baseUrl;
  return `${normalizedBase}${path}`;
}

export function createGameApiClient(
  options: GameApiClientOptions,
): GameApiClient {
  const baseUrl = options.baseUrl ?? "";
  const fetchFn = options.fetchImpl ?? globalThis.fetch;

  async function request<T>(params: {
    readonly method: "GET" | "POST" | "PUT";
    readonly path: string;
    readonly schema: SchemaParser<T>;
    readonly body?: unknown;
    readonly extraHeaders?: Readonly<Record<string, string>>;
    readonly skipAuthHeaders?: boolean;
  }): Promise<T> {
    const authHeaders = params.skipAuthHeaders
      ? {}
      : await options.getHeaders();
    const headers: Record<string, string> = {
      accept: "application/json",
      ...authHeaders,
      ...params.extraHeaders,
    };

    const init: RequestInit = {
      method: params.method,
      headers,
    };

    if (params.body !== undefined) {
      headers["content-type"] = "application/json";
      init.body = JSON.stringify(params.body);
    }

    let response: Response;
    try {
      response = await fetchFn(joinUrl(baseUrl, params.path), init);
    } catch (networkErr) {
      const detail =
        networkErr instanceof Error ? networkErr.message : "网络连接失败";
      throw new GameApiError(0, {
        code: "INTERNAL_ERROR",
        message: `网络请求失败，请检查服务是否启动 (${detail})`,
      });
    }

    const raw = await readJsonSafe(response);

    if (!response.ok) {
      const parsedApiError = ApiErrorSchema.safeParse(raw);
      if (parsedApiError.success) {
        throw new GameApiError(response.status, parsedApiError.data);
      }
      throw new GameApiError(response.status, {
        code: fallbackErrorCodeForStatus(response.status),
        message: `服务请求失败 (HTTP ${response.status})`,
      });
    }

    const parsed = params.schema.safeParse(raw);
    if (!parsed.success) {
      throw new GameApiError(response.status, {
        code: "INTERNAL_ERROR",
        message: "服务端返回数据格式异常",
        details: { issues: parsed.error.issues.map((issue) => issue.message) },
      });
    }

    return parsed.data;
  }

  return {
    issueGuestSession(body) {
      const validatedBody = body ? GuestAuthRequestSchema.parse(body) : {};
      return request({
        method: "POST",
        path: "/api/auth/guest",
        schema: GuestAuthResponseSchema,
        body: validatedBody,
        skipAuthHeaders: true,
      });
    },

    listActivities() {
      return request({
        method: "GET",
        path: "/api/activities",
        schema: ActivityListResponseSchema,
      });
    },

    initActivity(activityId) {
      return request({
        method: "GET",
        path: `/api/activities/${encodeURIComponent(activityId)}/init`,
        schema: ActivityInitResponseSchema,
      });
    },

    createSession(activityId, body) {
      const validatedBody = body
        ? CreateSessionRequestSchema.parse(body)
        : {};
      return request({
        method: "POST",
        path: `/api/activities/${encodeURIComponent(activityId)}/sessions`,
        schema: CreateSessionResponseSchema,
        body: validatedBody,
      });
    },

    finishSession(sessionId, body) {
      const validatedBody = FinishSessionRequestSchema.parse(body);
      return request({
        method: "POST",
        path: `/api/sessions/${encodeURIComponent(sessionId)}/finish`,
        schema: FinishSessionResponseSchema,
        body: validatedBody,
      });
    },

    draw(activityId, body) {
      const validatedBody = DrawRequestSchema.parse(body);
      return request({
        method: "POST",
        path: `/api/activities/${encodeURIComponent(activityId)}/draws`,
        schema: DrawResponseSchema,
        body: validatedBody,
      });
    },

    getLeaderboard(activityId) {
      return request({
        method: "GET",
        path: `/api/activities/${encodeURIComponent(activityId)}/leaderboard`,
        schema: LeaderboardResponseSchema,
      });
    },

    getMyPrizes(activityId) {
      return request({
        method: "GET",
        path: `/api/activities/${encodeURIComponent(activityId)}/my-prizes`,
        schema: MyPrizesResponseSchema,
      });
    },

    submitLead(recordId, body) {
      const validatedBody = SubmitLeadRequestSchema.parse(body);
      return request({
        method: "POST",
        path: `/api/prizes/${encodeURIComponent(recordId)}/lead`,
        schema: SubmitLeadResponseSchema,
        body: validatedBody,
      });
    },

    verifyRedeem(body, verifyOptions) {
      const validatedBody = VerifyRedeemRequestSchema.parse(body);
      const extraHeaders = buildAdminExtraHeaders(verifyOptions);
      return request({
        method: "POST",
        path: "/api/admin/redeem/verify",
        schema: VerifyRedeemResponseSchema,
        body: validatedBody,
        skipAuthHeaders: true,
        ...(extraHeaders !== undefined ? { extraHeaders } : {}),
      });
    },

    getAdminActivity(activityId, adminOptions) {
      const extraHeaders = buildAdminExtraHeaders(adminOptions);
      return request({
        method: "GET",
        path: `/api/admin/activities/${encodeURIComponent(activityId)}`,
        schema: AdminGetActivityResponseSchema,
        skipAuthHeaders: true,
        ...(extraHeaders !== undefined ? { extraHeaders } : {}),
      });
    },

    createAdminActivity(body, adminOptions) {
      const validatedBody = AdminUpsertActivityRequestSchema.parse(body);
      const extraHeaders = buildAdminExtraHeaders(adminOptions);
      return request({
        method: "POST",
        path: "/api/admin/activities",
        schema: AdminActivityResponseSchema,
        body: validatedBody,
        skipAuthHeaders: true,
        ...(extraHeaders !== undefined ? { extraHeaders } : {}),
      });
    },

    updateAdminActivity(activityId, body, adminOptions) {
      const validatedBody = AdminUpsertActivityRequestSchema.parse(body);
      const extraHeaders = buildAdminExtraHeaders(adminOptions);
      return request({
        method: "PUT",
        path: `/api/admin/activities/${encodeURIComponent(activityId)}`,
        schema: AdminActivityResponseSchema,
        body: validatedBody,
        skipAuthHeaders: true,
        ...(extraHeaders !== undefined ? { extraHeaders } : {}),
      });
    },

    getAnalyticsFunnel(activityId, adminOptions) {
      const extraHeaders = buildAdminExtraHeaders(adminOptions);
      const query =
        activityId !== undefined && activityId !== null
          ? `?activityId=${encodeURIComponent(activityId)}`
          : "";
      return request({
        method: "GET",
        path: `/api/admin/analytics/funnel${query}`,
        schema: ActivityAnalyticsFunnelResponseSchema,
        skipAuthHeaders: true,
        ...(extraHeaders !== undefined ? { extraHeaders } : {}),
      });
    },
  };
}
