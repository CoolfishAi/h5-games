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

const GUEST_PREVIEW_PARTICIPANT_ID: ParticipantId =
  parseParticipantId("guest_preview");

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

function parseHostEnv(headers: IncomingHttpHeaders): HostEnv {
  const raw = readHeaderValue(headers, "x-host-env");
  if (raw === undefined) {
    return "browser";
  }
  const parsed = HostEnvSchema.safeParse(raw);
  return parsed.success ? parsed.data : "browser";
}

function extractBearerParticipantId(
  headers: IncomingHttpHeaders,
): ParticipantId | null {
  const auth = readHeaderValue(headers, "authorization");
  if (auth === undefined) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(auth);
  const token = match?.[1];
  if (token === undefined || token.length === 0) {
    return null;
  }
  const digest = createHash("sha256").update(token).digest("hex").slice(0, 12);
  return parseParticipantId(`tok_${digest}`);
}

export function resolveOptionalParticipant(
  headers: IncomingHttpHeaders,
): ParticipantProfile | null {
  const hostEnv = parseHostEnv(headers);
  const bearerId = extractBearerParticipantId(headers);

  let participantId: ParticipantId | null = bearerId;
  if (participantId === null) {
    const rawParticipantId = readHeaderValue(headers, "x-participant-id");
    if (rawParticipantId !== undefined) {
      const parsedId = ParticipantIdSchema.safeParse(rawParticipantId);
      if (parsedId.success) {
        participantId = parsedId.data;
      }
    }
  }

  if (participantId === null) {
    return null;
  }

  const displayName = decodeDisplayName(
    readHeaderValue(headers, "x-participant-name"),
    "游客",
  );

  return ParticipantProfileSchema.parse({
    participantId,
    displayName,
    hostEnv,
  });
}

export function resolveInitParticipant(
  headers: IncomingHttpHeaders,
): ParticipantProfile {
  const resolved = resolveOptionalParticipant(headers);
  if (resolved !== null) {
    return resolved;
  }

  const hostEnv = parseHostEnv(headers);
  const displayName = decodeDisplayName(
    readHeaderValue(headers, "x-participant-name"),
    "游客",
  );

  return ParticipantProfileSchema.parse({
    participantId: GUEST_PREVIEW_PARTICIPANT_ID,
    displayName,
    hostEnv,
  });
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
): StoreResult<ParticipantProfile> {
  const resolved = resolveOptionalParticipant(headers);
  if (resolved === null) {
    return fail({
      statusCode: 401,
      code: "UNAUTHORIZED",
      message:
        "Missing or invalid participant credentials (provide Authorization Bearer token or valid x-participant-id)",
    });
  }
  return ok(resolved);
}
