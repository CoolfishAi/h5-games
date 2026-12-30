import { z } from "zod";
import {
  ActivityIdSchema,
  AssetUrlSchema,
  EngineIdSchema,
  IsoDateTimeSchema,
  ParticipantIdSchema,
  PrizeIdSchema,
  PrizeRecordIdSchema,
  RedeemCodeSchema,
} from "./ids.js";

export const HostEnvSchema = z.enum([
  "wechat",
  "wecom",
  "douyin",
  "company_app",
  "browser",
]);
export type HostEnv = z.infer<typeof HostEnvSchema>;

export const LeadFieldSchema = z.enum([
  "name",
  "phone",
  "address",
  "wechatId",
]);
export type LeadField = z.infer<typeof LeadFieldSchema>;

export const NonEmptyLeadFieldsSchema = z.array(LeadFieldSchema).nonempty();
export type NonEmptyLeadFields = z.infer<typeof NonEmptyLeadFieldsSchema>;

const PHONE_PATTERN = /^\+?[0-9][0-9\s-]{5,19}$/;

const LeadFieldValueSchemas = {
  name: z.string().trim().min(1).max(64),
  phone: z.string().trim().regex(PHONE_PATTERN, "Invalid phone number"),
  address: z.string().trim().min(1).max(256),
  wechatId: z.string().trim().min(1).max(64),
} satisfies Record<LeadField, z.ZodType<string>>;

export const LeadInfoSchema = z.object({
  name: LeadFieldValueSchemas.name.optional(),
  phone: LeadFieldValueSchemas.phone.optional(),
  address: LeadFieldValueSchemas.address.optional(),
  wechatId: LeadFieldValueSchemas.wechatId.optional(),
});
export type LeadInfo = z.infer<typeof LeadInfoSchema>;

export type LeadValidationIssue =
  | { readonly field: LeadField; readonly reason: "missing" }
  | { readonly field: LeadField; readonly reason: "invalid_format" };

export type LeadValidationResult =
  | { readonly ok: true; readonly lead: LeadInfo }
  | {
      readonly ok: false;
      readonly issues: readonly [LeadValidationIssue, ...LeadValidationIssue[]];
    };

const ALL_LEAD_FIELDS: readonly LeadField[] = [
  "name",
  "phone",
  "address",
  "wechatId",
];

export function validateRequiredLeadFields(
  lead: LeadInfo,
  requiredFields: readonly LeadField[],
): LeadValidationResult {
  const requiredSet = new Set<LeadField>(requiredFields);
  const issues: LeadValidationIssue[] = [];
  const normalized: {
    name?: string;
    phone?: string;
    address?: string;
    wechatId?: string;
  } = {};

  for (const field of ALL_LEAD_FIELDS) {
    const rawValue = lead[field];
    const trimmed = typeof rawValue === "string" ? rawValue.trim() : "";

    if (trimmed.length === 0) {
      if (requiredSet.has(field)) {
        issues.push({ field, reason: "missing" });
      }
      continue;
    }

    const parsed = LeadFieldValueSchemas[field].safeParse(trimmed);
    if (!parsed.success) {
      issues.push({ field, reason: "invalid_format" });
      continue;
    }

    normalized[field] = parsed.data;
  }

  const firstIssue = issues[0];
  if (firstIssue !== undefined) {
    return {
      ok: false,
      issues: [firstIssue, ...issues.slice(1)],
    };
  }

  return {
    ok: true,
    lead: normalized,
  };
}

const BasePrizeConfigSchema = z.object({
  prizeId: PrizeIdSchema,
  name: z.string().trim().min(1).max(64),
  imageUrl: AssetUrlSchema,
  weight: z.number().nonnegative(),
});

export const NonePrizeConfigSchema = BasePrizeConfigSchema.extend({
  kind: z.literal("none"),
});
export type NonePrizeConfig = z.infer<typeof NonePrizeConfigSchema>;

export const RedeemCodePrizeConfigSchema = BasePrizeConfigSchema.extend({
  kind: z.literal("redeem_code"),
  totalStock: z.number().int().nonnegative(),
  instructions: z.string().trim().min(1).max(500),
  expiresAt: IsoDateTimeSchema,
});
export type RedeemCodePrizeConfig = z.infer<typeof RedeemCodePrizeConfigSchema>;

export const LeadCapturePrizeConfigSchema = BasePrizeConfigSchema.extend({
  kind: z.literal("lead_capture"),
  totalStock: z.number().int().nonnegative(),
  requiredFields: NonEmptyLeadFieldsSchema,
});
export type LeadCapturePrizeConfig = z.infer<typeof LeadCapturePrizeConfigSchema>;

export const PrizeConfigSchema = z.discriminatedUnion("kind", [
  NonePrizeConfigSchema,
  RedeemCodePrizeConfigSchema,
  LeadCapturePrizeConfigSchema,
]);
export type PrizeConfig = z.infer<typeof PrizeConfigSchema>;

const BasePrizeRecordSchema = z.object({
  recordId: PrizeRecordIdSchema,
  activityId: ActivityIdSchema,
  participantId: ParticipantIdSchema,
  prizeId: PrizeIdSchema,
  prizeName: z.string().trim().min(1).max(64),
  prizeImageUrl: AssetUrlSchema,
  wonAt: IsoDateTimeSchema,
});

export const IssuedPrizeRecordSchema = BasePrizeRecordSchema.extend({
  status: z.literal("issued"),
  kind: z.literal("redeem_code"),
  redeemCode: RedeemCodeSchema,
  instructions: z.string().trim().min(1).max(500),
  expiresAt: IsoDateTimeSchema,
});
export type IssuedPrizeRecord = z.infer<typeof IssuedPrizeRecordSchema>;

export const PendingLeadPrizeRecordSchema = BasePrizeRecordSchema.extend({
  status: z.literal("pending_lead"),
  kind: z.literal("lead_capture"),
  requiredFields: NonEmptyLeadFieldsSchema,
});
export type PendingLeadPrizeRecord = z.infer<typeof PendingLeadPrizeRecordSchema>;

export const LeadSubmittedPrizeRecordSchema = BasePrizeRecordSchema.extend({
  status: z.literal("lead_submitted"),
  kind: z.literal("lead_capture"),
  requiredFields: NonEmptyLeadFieldsSchema,
  lead: LeadInfoSchema,
  submittedAt: IsoDateTimeSchema,
});
export type LeadSubmittedPrizeRecord = z.infer<
  typeof LeadSubmittedPrizeRecordSchema
>;

export const RedeemedPrizeRecordSchema = BasePrizeRecordSchema.extend({
  status: z.literal("redeemed"),
  kind: z.enum(["redeem_code", "lead_capture"]),
  redeemedAt: IsoDateTimeSchema,
  operatorId: z.string().trim().min(1).max(64),
  redeemCode: RedeemCodeSchema.optional(),
  lead: LeadInfoSchema.optional(),
});
export type RedeemedPrizeRecord = z.infer<typeof RedeemedPrizeRecordSchema>;

export const PrizeRecordSchema = z.discriminatedUnion("status", [
  IssuedPrizeRecordSchema,
  PendingLeadPrizeRecordSchema,
  LeadSubmittedPrizeRecordSchema,
  RedeemedPrizeRecordSchema,
]);
export type PrizeRecord = z.infer<typeof PrizeRecordSchema>;

export const SkinSlotTypeSchema = z.enum(["image", "color", "text", "audio"]);
export type SkinSlotType = z.infer<typeof SkinSlotTypeSchema>;

export const SkinSlotSchema = z.object({
  key: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(64),
  type: SkinSlotTypeSchema,
  required: z.boolean().default(false),
  defaultValue: z.string(),
  description: z.string().max(200).optional(),
});
export type SkinSlot = z.infer<typeof SkinSlotSchema>;

export const GameEngineDisplaySchema = z.object({
  badgeLabel: z.string().trim().min(1).max(64).optional(),
  icon: z.string().trim().min(1).max(16).optional(),
  accent: z.string().trim().min(1).max(200).optional(),
});
export type GameEngineDisplay = z.infer<typeof GameEngineDisplaySchema>;

export const GameEngineTierSchema = z.enum(["standard", "heavy"]);
export type GameEngineTier = z.infer<typeof GameEngineTierSchema>;

export const GameEngineManifestSchema = z.object({
  engineId: EngineIdSchema,
  name: z.string().trim().min(1).max(64),
  version: z.string().trim().min(1).max(32),
  description: z.string().max(300).optional(),
  mode: z.enum(["lottery", "score"]),
  tier: GameEngineTierSchema.optional(),
  logicalWidth: z.number().int().positive(),
  logicalHeight: z.number().int().positive(),
  skinSlots: z.array(SkinSlotSchema),
  display: GameEngineDisplaySchema.optional(),
});
export type GameEngineManifest = z.infer<typeof GameEngineManifestSchema>;

export const ActivityStatusSchema = z.enum([
  "draft",
  "active",
  "paused",
  "ended",
]);
export type ActivityStatus = z.infer<typeof ActivityStatusSchema>;

export const ActivityRulesSchema = z.object({
  maxPlaysPerDay: z.number().int().positive(),
  minScoreToDraw: z.number().int().nonnegative().optional(),
  gameDurationSec: z.number().int().positive().optional(),
  rulesText: z.array(z.string().trim().min(1)).default([]),
});
export type ActivityRules = z.infer<typeof ActivityRulesSchema>;

export const ActivityShareConfigSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(160),
  imageUrl: AssetUrlSchema,
  linkUrl: AssetUrlSchema.optional(),
});
export type ActivityShareConfig = z.infer<typeof ActivityShareConfigSchema>;

export const ActivitySnapshotSchema = z.object({
  activityId: ActivityIdSchema,
  title: z.string().trim().min(1).max(80),
  subtitle: z.string().trim().max(160).optional(),
  engineId: EngineIdSchema,
  status: ActivityStatusSchema,
  startsAt: IsoDateTimeSchema,
  endsAt: IsoDateTimeSchema,
  skin: z.record(z.string(), z.string()),
  rules: ActivityRulesSchema,
  share: ActivityShareConfigSchema,
  prizes: z.array(PrizeConfigSchema).nonempty(),
  engineParams: z.record(z.string(), z.unknown()).default({}),
});
export type ActivitySnapshot = z.infer<typeof ActivitySnapshotSchema>;

export const ActivitySummarySchema = ActivitySnapshotSchema.pick({
  activityId: true,
  title: true,
  subtitle: true,
  engineId: true,
  status: true,
  startsAt: true,
  endsAt: true,
}).extend({
  coverImageUrl: AssetUrlSchema,
  prizeCount: z.number().int().positive(),
});
export type ActivitySummary = z.infer<typeof ActivitySummarySchema>;
