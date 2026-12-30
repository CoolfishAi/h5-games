import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  HostEnvSchema,
  IsoDateTimeSchema,
  ParticipantIdSchema,
  ParticipantProfileSchema,
  type HostEnv,
  type IsoDateTime,
  type ParticipantProfile,
} from "@h5-games/contract";

export const PARTICIPANT_TOKEN_PREFIX = "h5p.";
export const DEFAULT_DEV_PARTICIPANT_TOKEN_SECRET =
  "h5g-dev-participant-secret";
export const MIN_PROD_PARTICIPANT_SECRET_LENGTH = 16;
export const DEFAULT_PARTICIPANT_TOKEN_TTL_SEC = 7 * 24 * 60 * 60;

export const ParticipantAuthModeSchema = z.enum(["signed", "compat"]);
export type ParticipantAuthMode = z.infer<typeof ParticipantAuthModeSchema>;

const ParticipantTokenPayloadSchema = z.object({
  v: z.literal(1),
  pid: ParticipantIdSchema,
  name: z.string().trim().min(1).max(64),
  env: HostEnvSchema,
  iat: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
});

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

export function isSignedParticipantToken(token: string): boolean {
  return token.startsWith(PARTICIPANT_TOKEN_PREFIX);
}

export function resolveParticipantTokenSecretFromEnv(
  rawEnv: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const configured = rawEnv.PARTICIPANT_TOKEN_SECRET?.trim() ?? "";
  const isProduction = rawEnv.NODE_ENV === "production";

  if (isProduction) {
    if (configured.length < MIN_PROD_PARTICIPANT_SECRET_LENGTH) {
      throw new Error(
        `PARTICIPANT_TOKEN_SECRET must be configured with at least ${MIN_PROD_PARTICIPANT_SECRET_LENGTH} characters in production`,
      );
    }
    return configured;
  }

  return configured.length > 0
    ? configured
    : DEFAULT_DEV_PARTICIPANT_TOKEN_SECRET;
}

export function resolveParticipantAuthModeFromEnv(
  rawEnv: Readonly<Record<string, string | undefined>> = process.env,
): ParticipantAuthMode {
  const configured = rawEnv.PARTICIPANT_AUTH_MODE?.trim() ?? "";
  if (configured.length > 0) {
    const parsed = ParticipantAuthModeSchema.safeParse(configured);
    if (!parsed.success) {
      throw new Error(
        `Invalid PARTICIPANT_AUTH_MODE "${configured}" (expected "signed" or "compat")`,
      );
    }
    return parsed.data;
  }

  return rawEnv.NODE_ENV === "production" ? "signed" : "compat";
}

export function createGuestParticipantProfile(input: {
  readonly hostEnv?: HostEnv;
  readonly displayName?: string;
}): ParticipantProfile {
  const hex = randomBytes(6).toString("hex");
  const fallbackName = `游客 ${hex.slice(0, 4).toUpperCase()}`;
  const trimmedName = input.displayName?.trim();
  const displayName =
    trimmedName !== undefined && trimmedName.length > 0
      ? trimmedName.slice(0, 64)
      : fallbackName;

  return ParticipantProfileSchema.parse({
    participantId: `guest_${hex}`,
    displayName,
    hostEnv: input.hostEnv ?? "browser",
  });
}

export function signParticipantToken(input: {
  readonly participant: ParticipantProfile;
  readonly secret: string;
  readonly nowMs?: number;
  readonly ttlSec?: number;
}): {
  readonly token: string;
  readonly expiresAt: IsoDateTime;
} {
  const iat = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const ttlSec = input.ttlSec ?? DEFAULT_PARTICIPANT_TOKEN_TTL_SEC;
  const exp = iat + ttlSec;

  const payload = ParticipantTokenPayloadSchema.parse({
    v: 1,
    pid: input.participant.participantId,
    name: input.participant.displayName,
    env: input.participant.hostEnv,
    iat,
    exp,
  });

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signingInput = `${PARTICIPANT_TOKEN_PREFIX}${encodedPayload}`;
  const signature = createHmac("sha256", input.secret)
    .update(signingInput, "utf8")
    .digest("base64url");

  return {
    token: `${signingInput}.${signature}`,
    expiresAt: IsoDateTimeSchema.parse(new Date(exp * 1000).toISOString()),
  };
}

export type ParticipantTokenVerifyResult =
  | {
      readonly ok: true;
      readonly participant: ParticipantProfile;
      readonly expiresAtMs: number;
    }
  | {
      readonly ok: false;
      readonly reason: "malformed" | "invalid_signature" | "expired";
    };

export function verifyParticipantToken(input: {
  readonly token: string;
  readonly secret: string;
  readonly nowMs?: number;
}): ParticipantTokenVerifyResult {
  if (!isSignedParticipantToken(input.token)) {
    return { ok: false, reason: "malformed" };
  }

  const parts = input.token.split(".");
  if (parts.length !== 3) {
    return { ok: false, reason: "malformed" };
  }

  const encodedPayload = parts[1];
  const providedSig = parts[2];
  if (
    encodedPayload === undefined ||
    providedSig === undefined ||
    encodedPayload.length === 0 ||
    providedSig.length === 0 ||
    !BASE64URL_PATTERN.test(encodedPayload) ||
    !BASE64URL_PATTERN.test(providedSig)
  ) {
    return { ok: false, reason: "malformed" };
  }

  const signingInput = `${PARTICIPANT_TOKEN_PREFIX}${encodedPayload}`;
  const expectedSigBytes = createHmac("sha256", input.secret)
    .update(signingInput, "utf8")
    .digest();
  const providedSigBytes = Buffer.from(providedSig, "base64url");

  if (
    providedSigBytes.length !== expectedSigBytes.length ||
    providedSigBytes.toString("base64url") !== providedSig ||
    !timingSafeEqual(expectedSigBytes, providedSigBytes)
  ) {
    return { ok: false, reason: "invalid_signature" };
  }

  let rawJson: unknown;
  try {
    const decoded = Buffer.from(encodedPayload, "base64url").toString("utf8");
    rawJson = JSON.parse(decoded);
  } catch {
    return { ok: false, reason: "malformed" };
  }

  const parsedPayload = ParticipantTokenPayloadSchema.safeParse(rawJson);
  if (!parsedPayload.success) {
    return { ok: false, reason: "malformed" };
  }

  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  if (parsedPayload.data.exp <= nowSec) {
    return { ok: false, reason: "expired" };
  }

  const participant = ParticipantProfileSchema.parse({
    participantId: parsedPayload.data.pid,
    displayName: parsedPayload.data.name,
    hostEnv: parsedPayload.data.env,
  });

  return {
    ok: true,
    participant,
    expiresAtMs: parsedPayload.data.exp * 1000,
  };
}
