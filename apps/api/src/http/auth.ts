import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";
import {
  HostEnvSchema,
  ParticipantIdSchema,
  ParticipantProfileSchema,
  parseParticipantId,
  type HostEnv,
  type ParticipantId,
  type ParticipantProfile,
} from "@h5-games/contract";
import { fail, ok, type StoreResult } from "../domain/errors.js";
import {
  DEFAULT_DEV_PARTICIPANT_TOKEN_SECRET,
  isSignedParticipantToken,
  verifyParticipantToken,
  type ParticipantAuthMode,
} from "./participant-token.js";

const GUEST_PREVIEW_PARTICIPANT_ID: ParticipantId =
  parseParticipantId("guest_preview");

export interface ParticipantAuthConfig {
  readonly mode: ParticipantAuthMode;
  readonly secret: string;
  readonly now?: () => number;
}

const DEFAULT_PARTICIPANT_AUTH_CONFIG: ParticipantAuthConfig = {
  mode: "compat",
  secret: DEFAULT_DEV_PARTICIPANT_TOKEN_SECRET,
};

function readHeaderValue(
  headers: IncomingHttpHeaders,
  name: string,
): string | undefined {
  const value = headers[name];
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(value)) {
    const first = value[0]?.trim();
    return first !== undefined && first.length > 0 ? first : undefined;
  }
  return undefined;
}

function decodeDisplayName(
  rawHeader: string | undefined,
  fallback: string,
): string {
  if (rawHeader === undefined) {
    return fallback;
  }
  let decoded = rawHeader;
  try {
    decoded = decodeURIComponent(rawHeader);
  } catch {
    decoded = rawHeader;
  }
  const trimmed = decoded.trim();
  if (trimmed.length === 0) {
    return fallback;
  }
  return trimmed.slice(0, 64);
}

export function parseHostEnvHeader(headers: IncomingHttpHeaders): HostEnv {
  const raw = readHeaderValue(headers, "x-host-env");
  if (raw === undefined) {
    return "browser";
  }
  const parsed = HostEnvSchema.safeParse(raw);
  return parsed.success ? parsed.data : "browser";
}

function extractBearerToken(headers: IncomingHttpHeaders): string | null {
  const auth = readHeaderValue(headers, "authorization");
  if (auth === undefined) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(auth);
  const token = match?.[1];
  if (token === undefined || token.length === 0) {
    return null;
  }
  return token;
}

function deriveLegacyBearerParticipantId(token: string): ParticipantId {
  const digest = createHash("sha256").update(token).digest("hex").slice(0, 12);
  return parseParticipantId(`tok_${digest}`);
}

export function resolveOptionalParticipant(
  headers: IncomingHttpHeaders,
  config: ParticipantAuthConfig = DEFAULT_PARTICIPANT_AUTH_CONFIG,
): StoreResult<ParticipantProfile | null> {
  const bearerToken = extractBearerToken(headers);

  if (bearerToken !== null) {
    if (isSignedParticipantToken(bearerToken)) {
      const verified = verifyParticipantToken({
        token: bearerToken,
        secret: config.secret,
        nowMs: config.now?.(),
      });
      if (!verified.ok) {
        return fail({
          statusCode: 401,
          code: "UNAUTHORIZED",
          message:
            verified.reason === "expired"
              ? "Participant session token has expired"
              : "Invalid participant session token",
        });
      }
      return ok(verified.participant);
    }

    if (config.mode === "signed") {
      return fail({
        statusCode: 401,
        code: "UNAUTHORIZED",
        message:
          "Unsigned bearer token is not accepted when signed participant auth is enabled",
      });
    }

    const hostEnv = parseHostEnvHeader(headers);
    const displayName = decodeDisplayName(
      readHeaderValue(headers, "x-participant-name"),
      "游客",
    );
    return ok(
      ParticipantProfileSchema.parse({
        participantId: deriveLegacyBearerParticipantId(bearerToken),
        displayName,
        hostEnv,
      }),
    );
  }

  if (config.mode === "signed") {
    return ok(null);
  }

  const rawParticipantId = readHeaderValue(headers, "x-participant-id");
  if (rawParticipantId === undefined) {
    return ok(null);
  }
  const parsedId = ParticipantIdSchema.safeParse(rawParticipantId);
  if (!parsedId.success) {
    return ok(null);
  }

  const hostEnv = parseHostEnvHeader(headers);
  const displayName = decodeDisplayName(
    readHeaderValue(headers, "x-participant-name"),
    "游客",
  );

  return ok(
    ParticipantProfileSchema.parse({
      participantId: parsedId.data,
      displayName,
      hostEnv,
    }),
  );
}

export function resolveInitParticipant(
  headers: IncomingHttpHeaders,
  config: ParticipantAuthConfig = DEFAULT_PARTICIPANT_AUTH_CONFIG,
): StoreResult<ParticipantProfile> {
  const resolved = resolveOptionalParticipant(headers, config);
  if (!resolved.ok) {
    return resolved;
  }
  if (resolved.value !== null) {
    return ok(resolved.value);
  }

  const hostEnv = parseHostEnvHeader(headers);
  const displayName =
    config.mode === "signed"
      ? "游客"
      : decodeDisplayName(readHeaderValue(headers, "x-participant-name"), "游客");

  return ok(
    ParticipantProfileSchema.parse({
      participantId: GUEST_PREVIEW_PARTICIPANT_ID,
      displayName,
      hostEnv,
    }),
  );
}

export const DEFAULT_DEV_ADMIN_API_KEY = "h5g-dev-admin-key";
export const MIN_PROD_ADMIN_KEY_LENGTH = 16;

export interface AdminAuthContext {
  readonly authenticated: true;
  readonly scheme: "x-admin-key" | "bearer";
}

export function resolveAdminApiKeyFromEnv(
  rawEnv: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const configured = rawEnv.ADMIN_API_KEY?.trim() ?? "";
  const isProduction = rawEnv.NODE_ENV === "production";

  if (isProduction) {
    if (configured.length < MIN_PROD_ADMIN_KEY_LENGTH) {
      throw new Error(
        `ADMIN_API_KEY must be configured with at least ${MIN_PROD_ADMIN_KEY_LENGTH} characters in production`,
      );
    }
    return configured;
  }

  return configured.length > 0 ? configured : DEFAULT_DEV_ADMIN_API_KEY;
}

function sha256Buffer(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function requireAdmin(
  headers: IncomingHttpHeaders,
  expectedApiKey: string,
): StoreResult<AdminAuthContext> {
  const directKey = readHeaderValue(headers, "x-admin-key");
  let providedKey: string | undefined = directKey;
  let scheme: AdminAuthContext["scheme"] = "x-admin-key";

  if (providedKey === undefined) {
    const auth = readHeaderValue(headers, "authorization");
    const match = auth !== undefined ? /^Bearer\s+(\S+)$/i.exec(auth) : null;
    if (match?.[1] !== undefined) {
      providedKey = match[1];
      scheme = "bearer";
    }
  }

  if (providedKey === undefined || providedKey.length === 0) {
    return fail({
      statusCode: 401,
      code: "UNAUTHORIZED",
      message:
        "Missing admin credentials (provide x-admin-key header or Authorization Bearer token)",
    });
  }

  const expectedDigest = sha256Buffer(expectedApiKey);
  const providedDigest = sha256Buffer(providedKey);
  if (!timingSafeEqual(expectedDigest, providedDigest)) {
    return fail({
      statusCode: 403,
      code: "FORBIDDEN",
      message: "Invalid admin credentials",
    });
  }

  return ok({
    authenticated: true,
    scheme,
  });
}

export function requireParticipant(
  headers: IncomingHttpHeaders,
  config: ParticipantAuthConfig = DEFAULT_PARTICIPANT_AUTH_CONFIG,
): StoreResult<ParticipantProfile> {
  const resolved = resolveOptionalParticipant(headers, config);
  if (!resolved.ok) {
    return resolved;
  }
  if (resolved.value === null) {
    return fail({
      statusCode: 401,
      code: "UNAUTHORIZED",
      message:
        config.mode === "signed"
          ? "Missing signed participant token (obtain one via POST /api/auth/guest)"
          : "Missing or invalid participant credentials (provide Authorization Bearer token or valid x-participant-id)",
    });
  }
  return ok(resolved.value);
}
