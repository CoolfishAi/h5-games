import { z } from "zod";

export type NonEmpty<T> = [T, ...T[]];

const GENERIC_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const REDEEM_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{3,63}$/;
const PLAY_TOKEN_PATTERN = /^[A-Za-z0-9._=-]{8,512}$/;
const SAFE_ASSET_URL_PATTERN = /^(?:\/|\.\/|\.\.\/|https?:\/\/|data:image\/)/i;

export const IsoDateTimeSchema = z.string().datetime({ offset: true });
export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;

export const AssetUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine(
    (value) => SAFE_ASSET_URL_PATTERN.test(value),
    "Asset URL must be a relative path, http(s) URL, or data:image URI",
  );
export type AssetUrl = z.infer<typeof AssetUrlSchema>;

export const ActivityIdSchema = z
  .string()
  .regex(GENERIC_ID_PATTERN, "Invalid ActivityId")
  .brand<"ActivityId">();
export type ActivityId = z.infer<typeof ActivityIdSchema>;

export const SessionIdSchema = z
  .string()
  .regex(GENERIC_ID_PATTERN, "Invalid SessionId")
  .brand<"SessionId">();
export type SessionId = z.infer<typeof SessionIdSchema>;

export const ParticipantIdSchema = z
  .string()
  .regex(GENERIC_ID_PATTERN, "Invalid ParticipantId")
  .brand<"ParticipantId">();
export type ParticipantId = z.infer<typeof ParticipantIdSchema>;

export const PrizeIdSchema = z
  .string()
  .regex(GENERIC_ID_PATTERN, "Invalid PrizeId")
  .brand<"PrizeId">();
export type PrizeId = z.infer<typeof PrizeIdSchema>;

export const PrizeRecordIdSchema = z
  .string()
  .regex(GENERIC_ID_PATTERN, "Invalid PrizeRecordId")
  .brand<"PrizeRecordId">();
export type PrizeRecordId = z.infer<typeof PrizeRecordIdSchema>;

export const RedeemCodeSchema = z
  .string()
  .regex(REDEEM_CODE_PATTERN, "Invalid RedeemCode")
  .brand<"RedeemCode">();
export type RedeemCode = z.infer<typeof RedeemCodeSchema>;

export const IdempotencyKeySchema = z
  .string()
  .regex(GENERIC_ID_PATTERN, "Invalid IdempotencyKey")
  .brand<"IdempotencyKey">();
export type IdempotencyKey = z.infer<typeof IdempotencyKeySchema>;

export const EngineIdSchema = z
  .string()
  .regex(GENERIC_ID_PATTERN, "Invalid EngineId")
  .brand<"EngineId">();
export type EngineId = z.infer<typeof EngineIdSchema>;

export const PlayTokenSchema = z
  .string()
  .regex(PLAY_TOKEN_PATTERN, "Invalid PlayToken")
  .brand<"PlayToken">();
export type PlayToken = z.infer<typeof PlayTokenSchema>;

export function isActivityId(input: unknown): input is ActivityId {
  return ActivityIdSchema.safeParse(input).success;
}
export function parseActivityId(input: unknown): ActivityId {
  return ActivityIdSchema.parse(input);
}

export function isSessionId(input: unknown): input is SessionId {
  return SessionIdSchema.safeParse(input).success;
}
export function parseSessionId(input: unknown): SessionId {
  return SessionIdSchema.parse(input);
}

export function isParticipantId(input: unknown): input is ParticipantId {
  return ParticipantIdSchema.safeParse(input).success;
}
export function parseParticipantId(input: unknown): ParticipantId {
  return ParticipantIdSchema.parse(input);
}

export function isPrizeId(input: unknown): input is PrizeId {
  return PrizeIdSchema.safeParse(input).success;
}
export function parsePrizeId(input: unknown): PrizeId {
  return PrizeIdSchema.parse(input);
}

export function isPrizeRecordId(input: unknown): input is PrizeRecordId {
  return PrizeRecordIdSchema.safeParse(input).success;
}
export function parsePrizeRecordId(input: unknown): PrizeRecordId {
  return PrizeRecordIdSchema.parse(input);
}

export function isRedeemCode(input: unknown): input is RedeemCode {
  return RedeemCodeSchema.safeParse(input).success;
}
export function parseRedeemCode(input: unknown): RedeemCode {
  return RedeemCodeSchema.parse(input);
}
export function normalizeRedeemCode(input: string): RedeemCode {
  return RedeemCodeSchema.parse(input.trim().toUpperCase());
}

export function isIdempotencyKey(input: unknown): input is IdempotencyKey {
  return IdempotencyKeySchema.safeParse(input).success;
}
export function parseIdempotencyKey(input: unknown): IdempotencyKey {
  return IdempotencyKeySchema.parse(input);
}

export function isEngineId(input: unknown): input is EngineId {
  return EngineIdSchema.safeParse(input).success;
}
export function parseEngineId(input: unknown): EngineId {
  return EngineIdSchema.parse(input);
}

export function isPlayToken(input: unknown): input is PlayToken {
  return PlayTokenSchema.safeParse(input).success;
}
export function parsePlayToken(input: unknown): PlayToken {
  return PlayTokenSchema.parse(input);
}
