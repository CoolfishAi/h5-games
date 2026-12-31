import { z } from "zod";
import {
  ActivitySnapshotSchema,
  ActivitySummarySchema,
  HostEnvSchema,
  LeadInfoSchema,
  LeadSubmittedPrizeRecordSchema,
  PrizeRecordSchema,
  RedeemedPrizeRecordSchema,
} from "./domain.js";
import {
  ActivityIdSchema,
  IdempotencyKeySchema,
  IsoDateTimeSchema,
  ParticipantIdSchema,
  PlayTokenSchema,
  PrizeIdSchema,
  RedeemCodeSchema,
  SessionIdSchema,
} from "./ids.js";

export const ApiErrorCodeSchema = z.enum([
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "ACTIVITY_INACTIVE",
  "NO_PLAYS_LEFT",
  "INVALID_PLAY_TOKEN",
  "SESSION_ALREADY_FINISHED",
  "SCORE_THRESHOLD_NOT_MET",
  "OUT_OF_STOCK",
  "LEAD_VALIDATION_FAILED",
  "LEAD_ALREADY_SUBMITTED",
  "REDEEM_CODE_NOT_FOUND",
  "REDEEM_CODE_EXPIRED",
  "REDEEM_CODE_ALREADY_REDEEMED",
  "IDEMPOTENCY_CONFLICT",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export const ApiErrorSchema = z.object({
  code: ApiErrorCodeSchema,
  message: z.string().trim().min(1),
  details: z.record(z.string(), z.unknown()).optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const ActivityListResponseSchema = z.object({
  activities: z.array(ActivitySummarySchema),
});
export type ActivityListResponse = z.infer<typeof ActivityListResponseSchema>;

export const ParticipantProfileSchema = z.object({
  participantId: ParticipantIdSchema,
  displayName: z.string().trim().min(1).max(64),
  hostEnv: HostEnvSchema,
});
export type ParticipantProfile = z.infer<typeof ParticipantProfileSchema>;

export const GuestAuthRequestSchema = z.object({
  hostEnv: HostEnvSchema.optional(),
  displayName: z.string().trim().min(1).max(64).optional(),
});
export type GuestAuthRequest = z.infer<typeof GuestAuthRequestSchema>;

export const GuestAuthResponseSchema = z.object({
  token: z.string().trim().min(16).max(1024),
  participant: ParticipantProfileSchema,
  expiresAt: IsoDateTimeSchema,
});
export type GuestAuthResponse = z.infer<typeof GuestAuthResponseSchema>;

export const ActivityQuotaSchema = z.object({
  remainingPlaysToday: z.number().int().nonnegative(),
  maxPlaysPerDay: z.number().int().positive(),
  totalPlaysUsed: z.number().int().nonnegative(),
});
export type ActivityQuota = z.infer<typeof ActivityQuotaSchema>;

export const PrizeInventoryItemSchema = z.object({
  prizeId: PrizeIdSchema,
  remainingStock: z.number().int().nonnegative().nullable(),
});
export type PrizeInventoryItem = z.infer<typeof PrizeInventoryItemSchema>;

export const ActivityInitResponseSchema = z.object({
  activity: ActivitySnapshotSchema,
  participant: ParticipantProfileSchema,
  quota: ActivityQuotaSchema,
  prizeInventory: z.array(PrizeInventoryItemSchema),
  serverTime: IsoDateTimeSchema,
});
export type ActivityInitResponse = z.infer<typeof ActivityInitResponseSchema>;

export const CreateSessionRequestSchema = z.object({
  hostEnv: HostEnvSchema.optional(),
});
export type CreateSessionRequest = z.infer<typeof CreateSessionRequestSchema>;

export const CreateSessionResponseSchema = z.object({
  sessionId: SessionIdSchema,
  activityId: ActivityIdSchema,
  playToken: PlayTokenSchema,
  issuedAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema,
  remainingPlaysToday: z.number().int().nonnegative(),
});
export type CreateSessionResponse = z.infer<typeof CreateSessionResponseSchema>;

export const FinishSessionRequestSchema = z.object({
  playToken: PlayTokenSchema,
  score: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative(),
  metrics: z.record(z.string(), z.number().finite()).optional(),
});
export type FinishSessionRequest = z.infer<typeof FinishSessionRequestSchema>;

export const FinishSessionResponseSchema = z.object({
  sessionId: SessionIdSchema,
  acceptedScore: z.number().int().nonnegative(),
  bestScore: z.number().int().nonnegative(),
  rank: z.number().int().positive().nullable(),
  eligibleForDraw: z.boolean(),
});
export type FinishSessionResponse = z.infer<typeof FinishSessionResponseSchema>;

export const DrawRequestSchema = z.object({
  idempotencyKey: IdempotencyKeySchema,
  sessionId: SessionIdSchema,
  playToken: PlayTokenSchema,
});
export type DrawRequest = z.infer<typeof DrawRequestSchema>;

export const DrawOutcomeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("miss"),
    prizeId: PrizeIdSchema.nullable(),
    prizeName: z.string().trim().min(1).max(64),
    message: z.string().trim().min(1).max(200),
  }),
  z.object({
    kind: z.literal("win"),
    record: PrizeRecordSchema,
  }),
]);
export type DrawOutcome = z.infer<typeof DrawOutcomeSchema>;

export const DrawResponseSchema = z.object({
  drawId: z.string().trim().min(1).max(128),
  idempotencyKey: IdempotencyKeySchema,
  replayed: z.boolean(),
  outcome: DrawOutcomeSchema,
  remainingPlaysToday: z.number().int().nonnegative(),
});
export type DrawResponse = z.infer<typeof DrawResponseSchema>;

export const LeaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  participantId: ParticipantIdSchema,
  displayName: z.string().trim().min(1).max(64),
  score: z.number().int().nonnegative(),
  achievedAt: IsoDateTimeSchema,
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

export const LeaderboardResponseSchema = z.object({
  activityId: ActivityIdSchema,
  entries: z.array(LeaderboardEntrySchema),
  self: LeaderboardEntrySchema.nullable(),
});
export type LeaderboardResponse = z.infer<typeof LeaderboardResponseSchema>;

export const MyPrizesResponseSchema = z.object({
  activityId: ActivityIdSchema,
  records: z.array(PrizeRecordSchema),
});
export type MyPrizesResponse = z.infer<typeof MyPrizesResponseSchema>;

export const SubmitLeadRequestSchema = z.object({
  lead: LeadInfoSchema,
});
export type SubmitLeadRequest = z.infer<typeof SubmitLeadRequestSchema>;

export const SubmitLeadResponseSchema = z.object({
  record: LeadSubmittedPrizeRecordSchema,
});
export type SubmitLeadResponse = z.infer<typeof SubmitLeadResponseSchema>;

export const VerifyRedeemRequestSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(RedeemCodeSchema),
  operatorId: z.string().trim().min(1).max(64),
});
export type VerifyRedeemRequest = z.infer<typeof VerifyRedeemRequestSchema>;

export const VerifyRedeemResponseSchema = z.object({
  verified: z.literal(true),
  record: RedeemedPrizeRecordSchema,
});
export type VerifyRedeemResponse = z.infer<typeof VerifyRedeemResponseSchema>;

export const AdminUpsertActivityRequestSchema = z.object({
  activity: ActivitySnapshotSchema,
});
export type AdminUpsertActivityRequest = z.infer<
  typeof AdminUpsertActivityRequestSchema
>;

export const AdminActivityResponseSchema = z.object({
  activity: ActivitySnapshotSchema,
  created: z.boolean(),
});
export type AdminActivityResponse = z.infer<typeof AdminActivityResponseSchema>;

export const AdminGetActivityResponseSchema = z.object({
  activity: ActivitySnapshotSchema,
  prizeInventory: z.array(PrizeInventoryItemSchema),
});
export type AdminGetActivityResponse = z.infer<
  typeof AdminGetActivityResponseSchema
>;

export const AnalyticsFunnelStepKeySchema = z.enum([
  "init",
  "session",
  "finished",
  "eligible",
  "drawn",
  "won",
  "lead_submitted",
  "redeemed",
]);
export type AnalyticsFunnelStepKey = z.infer<
  typeof AnalyticsFunnelStepKeySchema
>;

export const AnalyticsFunnelStepSchema = z.object({
  key: AnalyticsFunnelStepKeySchema,
  label: z.string().trim().min(1),
  count: z.number().int().nonnegative(),
  rateFromInit: z.number().min(0).max(1),
});
export type AnalyticsFunnelStep = z.infer<typeof AnalyticsFunnelStepSchema>;

export const AnalyticsPrizeBreakdownSchema = z.object({
  prizeId: PrizeIdSchema,
  name: z.string().trim().min(1).max(64),
  kind: z.enum(["none", "redeem_code", "lead_capture"]),
  weight: z.number().nonnegative(),
  totalStock: z.number().int().nonnegative().nullable(),
  remainingStock: z.number().int().nonnegative().nullable(),
  wonCount: z.number().int().nonnegative(),
  redeemedCount: z.number().int().nonnegative(),
});
export type AnalyticsPrizeBreakdown = z.infer<
  typeof AnalyticsPrizeBreakdownSchema
>;

export const ActivityAnalyticsFunnelResponseSchema = z.object({
  activityId: ActivityIdSchema.nullable(),
  title: z.string().trim().min(1),
  totalActivities: z.number().int().nonnegative(),
  uniqueParticipants: z.number().int().nonnegative(),
  steps: z.array(AnalyticsFunnelStepSchema),
  prizeBreakdown: z.array(AnalyticsPrizeBreakdownSchema),
  generatedAt: IsoDateTimeSchema,
});
export type ActivityAnalyticsFunnelResponse = z.infer<
  typeof ActivityAnalyticsFunnelResponseSchema
>;
