import { createHash } from "node:crypto";
import { z } from "zod";
import {
  ActivityIdSchema,
  ActivitySnapshotSchema,
  HostEnvSchema,
  IdempotencyKeySchema,
  IsoDateTimeSchema,
  LeadInfoSchema,
  LeaderboardEntrySchema,
  NonEmptyLeadFieldsSchema,
  ParticipantIdSchema,
  PrizeIdSchema,
  PrizeInventoryItemSchema,
  PrizeRecordIdSchema,
  PrizeRecordSchema,
  RedeemCodeSchema,
  SessionIdSchema,
  type ActivityId,
  type ActivitySnapshot,
  type HostEnv,
  type IdempotencyKey,
  type IsoDateTime,
  type LeaderboardEntry,
  type ParticipantId,
  type PlayToken,
  type PrizeInventoryItem,
  type PrizeRecord,
  type SessionId,
} from "@h5-games/contract";

export function hashPlayToken(token: PlayToken): string {
  return createHash("sha256").update(token).digest("hex");
}

const DateOrIsoSchema = z
  .union([z.instanceof(Date), z.string()])
  .transform((value) => (value instanceof Date ? value.toISOString() : value))
  .pipe(IsoDateTimeSchema);

const NullableDateOrIsoSchema = z
  .union([z.instanceof(Date), z.string(), z.null()])
  .transform((value) => {
    if (value === null) {
      return null;
    }
    return value instanceof Date ? value.toISOString() : value;
  });

const RawActivityRowSchema = z.object({
  activity_id: z.string(),
  title: z.string(),
  subtitle: z.string().nullable(),
  engine_id: z.string(),
  status: z.string(),
  starts_at: DateOrIsoSchema,
  ends_at: DateOrIsoSchema,
  skin_config: z.unknown(),
  rules_config: z.unknown(),
  share_config: z.unknown(),
  prizes_config: z.unknown(),
  engine_params: z.unknown(),
});

export function mapActivityRow(row: unknown): ActivitySnapshot {
  const parsed = RawActivityRowSchema.parse(row);
  return ActivitySnapshotSchema.parse({
    activityId: parsed.activity_id,
    title: parsed.title,
    ...(parsed.subtitle !== null ? { subtitle: parsed.subtitle } : {}),
    engineId: parsed.engine_id,
    status: parsed.status,
    startsAt: parsed.starts_at,
    endsAt: parsed.ends_at,
    skin: parsed.skin_config,
    rules: parsed.rules_config,
    share: parsed.share_config,
    prizes: parsed.prizes_config,
    engineParams: parsed.engine_params,
  });
}

const RawInventoryRowSchema = z.object({
  prize_id: PrizeIdSchema,
  remaining_stock: z.coerce.number().int().nonnegative(),
});

export function mapInventoryRow(row: unknown): PrizeInventoryItem {
  const parsed = RawInventoryRowSchema.parse(row);
  return PrizeInventoryItemSchema.parse({
    prizeId: parsed.prize_id,
    remainingStock: parsed.remaining_stock,
  });
}

export interface StoredPgSessionBase {
  readonly sessionId: SessionId;
  readonly activityId: ActivityId;
  readonly participantId: ParticipantId;
  readonly displayName: string;
  readonly hostEnv: HostEnv;
  readonly playTokenHash: string;
  readonly issuedAtMs: number;
  readonly expiresAtMs: number;
}

export type StoredPgSession =
  | (StoredPgSessionBase & { readonly state: "active" })
  | (StoredPgSessionBase & {
      readonly state: "finished";
      readonly acceptedScore: number;
      readonly durationMs: number;
      readonly eligibleForDraw: boolean;
      readonly finishedAtMs: number;
    })
  | (StoredPgSessionBase & {
      readonly state: "drawn";
      readonly drawId: string;
      readonly idempotencyKey: IdempotencyKey;
      readonly drawnAtMs: number;
    });

const RawSessionRowSchema = z.object({
  session_id: SessionIdSchema,
  activity_id: ActivityIdSchema,
  participant_id: ParticipantIdSchema,
  display_name: z.string(),
  host_env: HostEnvSchema,
  play_token_hash: z.string().trim(),
  state: z.enum(["active", "finished", "drawn"]),
  issued_at: DateOrIsoSchema,
  expires_at: DateOrIsoSchema,
  accepted_score: z.number().int().nullable(),
  duration_ms: z.number().int().nullable(),
  eligible_for_draw: z.boolean().nullable(),
  finished_at: NullableDateOrIsoSchema,
  draw_id: z.string().nullable(),
  idempotency_key: z.string().nullable(),
  drawn_at: NullableDateOrIsoSchema,
});

export function mapSessionRow(row: unknown): StoredPgSession {
  const parsed = RawSessionRowSchema.parse(row);
  const base: StoredPgSessionBase = {
    sessionId: parsed.session_id,
    activityId: parsed.activity_id,
    participantId: parsed.participant_id,
    displayName: parsed.display_name,
    hostEnv: parsed.host_env,
    playTokenHash: parsed.play_token_hash,
    issuedAtMs: Date.parse(parsed.issued_at),
    expiresAtMs: Date.parse(parsed.expires_at),
  };

  if (parsed.state === "active") {
    return { ...base, state: "active" };
  }

  if (parsed.state === "finished") {
    if (
      parsed.accepted_score === null ||
      parsed.duration_ms === null ||
      parsed.eligible_for_draw === null ||
      parsed.finished_at === null
    ) {
      throw new Error(`Corrupt finished session row: ${parsed.session_id}`);
    }
    return {
      ...base,
      state: "finished",
      acceptedScore: parsed.accepted_score,
      durationMs: parsed.duration_ms,
      eligibleForDraw: parsed.eligible_for_draw,
      finishedAtMs: Date.parse(parsed.finished_at),
    };
  }

  if (
    parsed.draw_id === null ||
    parsed.idempotency_key === null ||
    parsed.drawn_at === null
  ) {
    throw new Error(`Corrupt drawn session row: ${parsed.session_id}`);
  }
  return {
    ...base,
    state: "drawn",
    drawId: parsed.draw_id,
    idempotencyKey: IdempotencyKeySchema.parse(parsed.idempotency_key),
    drawnAtMs: Date.parse(parsed.drawn_at),
  };
}

const RawPrizeRecordRowSchema = z.object({
  record_id: PrizeRecordIdSchema,
  activity_id: ActivityIdSchema,
  participant_id: ParticipantIdSchema,
  prize_id: PrizeIdSchema,
  prize_name: z.string(),
  prize_image_url: z.string(),
  kind: z.enum(["redeem_code", "lead_capture"]),
  status: z.enum(["issued", "pending_lead", "lead_submitted", "redeemed"]),
  redeem_code: z.string().nullable(),
  instructions: z.string().nullable(),
  expires_at: NullableDateOrIsoSchema,
  required_fields: z.unknown(),
  lead_info: z.unknown(),
  submitted_at: NullableDateOrIsoSchema,
  redeemed_at: NullableDateOrIsoSchema,
  operator_id: z.string().nullable(),
  won_at: DateOrIsoSchema,
});

export function mapPrizeRecordRow(row: unknown): PrizeRecord {
  const parsed = RawPrizeRecordRowSchema.parse(row);
  const base = {
    recordId: parsed.record_id,
    activityId: parsed.activity_id,
    participantId: parsed.participant_id,
    prizeId: parsed.prize_id,
    prizeName: parsed.prize_name,
    prizeImageUrl: parsed.prize_image_url,
    wonAt: parsed.won_at,
  };

  switch (parsed.status) {
    case "issued":
      return PrizeRecordSchema.parse({
        ...base,
        status: "issued",
        kind: "redeem_code",
        redeemCode: RedeemCodeSchema.parse(parsed.redeem_code),
        instructions: parsed.instructions ?? "",
        expiresAt: IsoDateTimeSchema.parse(parsed.expires_at),
      });
    case "pending_lead":
      return PrizeRecordSchema.parse({
        ...base,
        status: "pending_lead",
        kind: "lead_capture",
        requiredFields: NonEmptyLeadFieldsSchema.parse(parsed.required_fields),
      });
    case "lead_submitted":
      return PrizeRecordSchema.parse({
        ...base,
        status: "lead_submitted",
        kind: "lead_capture",
        requiredFields: NonEmptyLeadFieldsSchema.parse(parsed.required_fields),
        lead: LeadInfoSchema.parse(parsed.lead_info),
        submittedAt: IsoDateTimeSchema.parse(parsed.submitted_at),
      });
    case "redeemed":
      return PrizeRecordSchema.parse({
        ...base,
        status: "redeemed",
        kind: parsed.kind,
        redeemedAt: IsoDateTimeSchema.parse(parsed.redeemed_at),
        operatorId: parsed.operator_id ?? "",
        ...(parsed.redeem_code !== null
          ? { redeemCode: RedeemCodeSchema.parse(parsed.redeem_code) }
          : {}),
        ...(parsed.lead_info !== null
          ? { lead: LeadInfoSchema.parse(parsed.lead_info) }
          : {}),
      });
    default: {
      const _exhaustive: never = parsed.status;
      return _exhaustive;
    }
  }
}

const RawLeaderboardRowSchema = z.object({
  rank: z.coerce.number().int().positive(),
  participant_id: ParticipantIdSchema,
  display_name: z.string(),
  best_score: z.coerce.number().int().nonnegative(),
  achieved_at: DateOrIsoSchema,
});

export function mapLeaderboardRow(row: unknown): LeaderboardEntry {
  const parsed = RawLeaderboardRowSchema.parse(row);
  return LeaderboardEntrySchema.parse({
    rank: parsed.rank,
    participantId: parsed.participant_id,
    displayName: parsed.display_name,
    score: parsed.best_score,
    achievedAt: parsed.achieved_at,
  });
}

export const LuaDrawResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("REPLAY"),
    payload: z.object({
      sessionId: z.string(),
      drawId: z.string(),
      idempotencyKey: z.string(),
      prizeId: z.string().nullable(),
      kind: z.string(),
      remainingPlaysToday: z.number().int().nonnegative(),
    }),
  }),
  z.object({
    status: z.literal("CONFLICT"),
    code: z.literal("IDEMPOTENCY_CONFLICT"),
  }),
  z.object({
    status: z.literal("REJECT"),
    code: z.literal("NO_PLAYS_LEFT"),
  }),
  z.object({
    status: z.literal("OK"),
    sessionId: z.string(),
    drawId: z.string(),
    idempotencyKey: z.string(),
    prizeId: z.string().nullable(),
    kind: z.enum(["none", "redeem_code", "lead_capture"]),
    remainingPlaysToday: z.number().int().nonnegative(),
  }),
]);
export type LuaDrawResult = z.infer<typeof LuaDrawResultSchema>;

const PgErrorSchema = z.object({
  code: z.string(),
  constraint: z.string().optional(),
});

export function isPgUniqueViolation(error: unknown, constraint?: string): boolean {
  const parsed = PgErrorSchema.safeParse(error);
  if (!parsed.success || parsed.data.code !== "23505") {
    return false;
  }
  if (constraint !== undefined) {
    return parsed.data.constraint === constraint;
  }
  return true;
}

export function parseIsoDateTime(value: Date | string): IsoDateTime {
  return DateOrIsoSchema.parse(value);
}
