import path from "node:path";
import {
  ActivityIdSchema,
  ActivitySnapshotSchema,
  AssetUrlSchema,
  EngineIdSchema,
  type ActivityId,
  type ActivitySnapshot,
  type GameEngineManifest,
} from "@h5-games/contract";
import {
  pathExists,
  resolveRepoRoot,
  toPosixRelative,
  writeFileAtomic,
} from "../fs-utils.js";
import { isValidHexColor, loadEngineManifestById } from "../manifest-loader.js";
import type {
  NewTemplateOptions,
  NewTemplateResult,
  ThemePreset,
  ThemePresetId,
} from "../types.js";

export const THEME_PRESETS: Readonly<Record<ThemePresetId, ThemePreset>> = {
  festive: {
    id: "festive",
    label: "喜庆红金",
    primary: "#E11D48",
    accent: "#FFD166",
    bgTop: "#9F1239",
    bgBottom: "#4C0519",
    rim: "#9B1C1C",
    pointer: "#FBBF24",
    shareGlyph: "福",
  },
  ocean: {
    id: "ocean",
    label: "深海蔚蓝",
    primary: "#0284C7",
    accent: "#38BDF8",
    bgTop: "#0C4A6E",
    bgBottom: "#082F49",
    rim: "#0369A1",
    pointer: "#FACC15",
    shareGlyph: "海",
  },
  moonlight: {
    id: "moonlight",
    label: "月夜金辉",
    primary: "#F59E0B",
    accent: "#FDE68A",
    bgTop: "#1E1B4B",
    bgBottom: "#0F172A",
    rim: "#312E81",
    pointer: "#FBBF24",
    shareGlyph: "月",
  },
  spring: {
    id: "spring",
    label: "春日森氧",
    primary: "#10B981",
    accent: "#FDE047",
    bgTop: "#065F46",
    bgBottom: "#022C22",
    rim: "#047857",
    pointer: "#F59E0B",
    shareGlyph: "春",
  },
};

export function isThemePresetId(value: string): value is ThemePresetId {
  return (
    value === "festive" ||
    value === "ocean" ||
    value === "moonlight" ||
    value === "spring"
  );
}

type ThemeColorRole =
  | "primary"
  | "accent"
  | "bgTop"
  | "bgBottom"
  | "rim"
  | "pointer";

const COLOR_SLOT_ROLE_MAP: Readonly<Record<string, ThemeColorRole>> = {
  primaryColor: "primary",
  themePrimary: "primary",
  accentColor: "accent",
  themeSecondary: "accent",
  secondaryColor: "accent",
  themeBgTop: "bgTop",
  bgTop: "bgTop",
  bgTopColor: "bgTop",
  backgroundTop: "bgTop",
  themeBgBottom: "bgBottom",
  bgBottom: "bgBottom",
  bgBottomColor: "bgBottom",
  backgroundBottom: "bgBottom",
  rimColor: "rim",
  pointerColor: "pointer",
};

function makeBadgeSvgDataUrl(input: {
  readonly bg: string;
  readonly accent: string;
  readonly glyph: string;
}): string {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">`,
    `<rect width="120" height="120" rx="24" fill="${input.bg}"/>`,
    `<circle cx="60" cy="60" r="44" fill="${input.accent}" opacity="0.24"/>`,
    `<text x="60" y="72" text-anchor="middle" font-size="38" font-family="sans-serif" fill="#ffffff" font-weight="700">${input.glyph}</text>`,
    `</svg>`,
  ].join("");
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function resolveSkinSlotValue(params: {
  readonly slot: GameEngineManifest["skinSlots"][number];
  readonly preset: ThemePreset;
  readonly title: string;
}): string {
  const { slot, preset, title } = params;

  if (slot.type === "color") {
    const mappedRole = COLOR_SLOT_ROLE_MAP[slot.key];
    if (mappedRole !== undefined) {
      return preset[mappedRole];
    }
    if (isValidHexColor(slot.defaultValue)) {
      return slot.defaultValue.trim();
    }
    return preset.primary;
  }

  if (slot.type === "image") {
    const trimmed = slot.defaultValue.trim();
    if (trimmed.length > 0 && AssetUrlSchema.safeParse(trimmed).success) {
      return trimmed;
    }
    if (slot.required) {
      return makeBadgeSvgDataUrl({
        bg: preset.primary,
        accent: preset.accent,
        glyph: preset.shareGlyph,
      });
    }
    return "";
  }

  if (slot.type === "text") {
    const trimmed = slot.defaultValue.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
    return slot.required ? title : "";
  }

  const trimmed = slot.defaultValue.trim();
  if (trimmed.length > 0) {
    return trimmed;
  }
  return slot.required ? "/assets/sfx-default.mp3" : "";
}

function sanitizePrizePrefix(activityId: ActivityId): string {
  const cleaned = activityId.replace(/[^A-Za-z0-9-]/g, "-").slice(0, 32);
  return cleaned.length > 0 ? cleaned : "act";
}

export function buildActivityTemplateFromManifest(params: {
  readonly activityId: ActivityId;
  readonly manifest: GameEngineManifest;
  readonly title: string;
  readonly subtitle?: string;
  readonly theme: ThemePresetId;
}): ActivitySnapshot {
  const preset = THEME_PRESETS[params.theme];
  const skin: Record<string, string> = {};

  for (const slot of params.manifest.skinSlots) {
    skin[slot.key] = resolveSkinSlotValue({
      slot,
      preset,
      title: params.title,
    });
  }

  const prefix = sanitizePrizePrefix(params.activityId);
  const rules =
    params.manifest.mode === "score"
      ? {
          maxPlaysPerDay: 5,
          minScoreToDraw: 60,
          gameDurationSec: 15,
          rulesText: [
            "每局限时 15 秒，完成互动挑战累计积分。",
            "单局得分达到 60 分及以上即可解锁一次即时抽奖，每人每日限玩 5 次。",
            "抽中实物礼盒请及时提交收货信息，抽中电子兑换码请在有效期内出示核销。",
          ],
        }
      : {
          maxPlaysPerDay: 5,
          rulesText: [
            "每人每日可参与抽奖 5 次，次日零点自动重置次数。",
            "抽中实物礼盒请及时填写领奖信息，工作人员将在3个工作日内联系发放。",
            "抽中电子兑换码请在有效期内核销，每个兑换码仅限使用一次。",
          ],
        };

  const engineParams =
    params.manifest.mode === "score"
      ? {
          goodPoints: 10,
          bonusPoints: 25,
          hazardPenalty: 15,
          spawnIntervalMs: 360,
        }
      : {
          spinDurationMs: 3600,
          minSpins: 5,
        };

  const shareDescription =
    params.subtitle && params.subtitle.length > 0
      ? params.subtitle
      : `${params.title} · 每日5次互动机会，赢取定制礼盒与精选兑换券`;

  return ActivitySnapshotSchema.parse({
    activityId: params.activityId,
    title: params.title,
    ...(params.subtitle && params.subtitle.length > 0
      ? { subtitle: params.subtitle }
      : {}),
    engineId: params.manifest.engineId,
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin,
    rules,
    share: {
      title: params.title,
      description: shareDescription.slice(0, 160),
      imageUrl: makeBadgeSvgDataUrl({
        bg: preset.primary,
        accent: preset.accent,
        glyph: preset.shareGlyph,
      }),
    },
    prizes: [
      {
        prizeId: `${prefix}-giftbox`,
        kind: "lead_capture",
        name: "一等奖 定制礼盒",
        imageUrl: makeBadgeSvgDataUrl({
          bg: preset.primary,
          accent: preset.accent,
          glyph: "礼",
        }),
        weight: 10,
        totalStock: 10,
        requiredFields: ["name", "phone", "address"],
      },
      {
        prizeId: `${prefix}-coffee`,
        kind: "redeem_code",
        name: "二等奖 精品咖啡券",
        imageUrl: makeBadgeSvgDataUrl({
          bg: preset.rim,
          accent: preset.accent,
          glyph: "咖",
        }),
        weight: 25,
        totalStock: 50,
        instructions: "凭兑换码到指定核销台或合作门店出示领取",
        expiresAt: "2028-12-31T23:59:59+08:00",
      },
      {
        prizeId: `${prefix}-voucher`,
        kind: "redeem_code",
        name: "三等奖 30元满减券",
        imageUrl: makeBadgeSvgDataUrl({
          bg: preset.bgTop,
          accent: preset.pointer,
          glyph: "券",
        }),
        weight: 35,
        totalStock: 100,
        instructions: "下单结算时输入兑换码即可立减30元",
        expiresAt: "2028-12-31T23:59:59+08:00",
      },
      {
        prizeId: `${prefix}-thanks`,
        kind: "none",
        name: "谢谢参与",
        imageUrl: makeBadgeSvgDataUrl({
          bg: "#475569",
          accent: "#CBD5E1",
          glyph: "谢",
        }),
        weight: 30,
      },
    ],
    engineParams,
  });
}

export async function runNewTemplate(
  options: NewTemplateOptions,
): Promise<NewTemplateResult> {
  const parsedActivityId = ActivityIdSchema.safeParse(options.activityId.trim());
  if (!parsedActivityId.success) {
    return {
      ok: false,
      code: "INVALID_ACTIVITY_ID",
      message: `Invalid --activity-id "${options.activityId}": ${parsedActivityId.error.issues[0]?.message ?? "invalid activity id"}`,
    };
  }

  const parsedEngineId = EngineIdSchema.safeParse(options.engineId.trim());
  if (!parsedEngineId.success) {
    return {
      ok: false,
      code: "INVALID_ENGINE_ID",
      message: `Invalid --engine-id "${options.engineId}": ${parsedEngineId.error.issues[0]?.message ?? "invalid engine id"}`,
    };
  }

  const title = options.title.trim();
  if (title.length === 0 || title.length > 80) {
    return {
      ok: false,
      code: "INVALID_TITLE",
      message: "Invalid --title: must be between 1 and 80 non-empty characters",
    };
  }

  const subtitle =
    options.subtitle !== undefined ? options.subtitle.trim() : undefined;
  if (subtitle !== undefined && subtitle.length > 160) {
    return {
      ok: false,
      code: "INVALID_SUBTITLE",
      message: "Invalid --subtitle: must be at most 160 characters",
    };
  }

  const theme = options.theme ?? "festive";
  if (!isThemePresetId(theme)) {
    return {
      ok: false,
      code: "INVALID_THEME",
      message: `Invalid --theme "${String(theme)}": expected festive, ocean, moonlight, or spring`,
    };
  }

  const root = resolveRepoRoot(options.root);
  const manifestResult = await loadEngineManifestById({
    root,
    engineId: parsedEngineId.data,
  });
  if (!manifestResult.ok) {
    const firstIssue = manifestResult.issues[0];
    const isMissing = firstIssue?.code === "MANIFEST_MISSING";
    return {
      ok: false,
      code: isMissing ? "ENGINE_NOT_FOUND" : "MANIFEST_INVALID",
      message: isMissing
        ? `Engine "${parsedEngineId.data}" not found at packages/games/${parsedEngineId.data}/src/manifest.ts`
        : `Failed to load manifest for engine "${parsedEngineId.data}": ${firstIssue?.message ?? "unknown manifest error"}`,
    };
  }

  const outputPath = path.join(
    root,
    "templates",
    `${parsedActivityId.data}.json`,
  );
  const force = options.force ?? false;
  if ((await pathExists(outputPath)) && !force) {
    return {
      ok: false,
      code: "TARGET_EXISTS",
      message: `Template file already exists: ${toPosixRelative(root, outputPath)} (pass --force to overwrite)`,
    };
  }

  const snapshot = buildActivityTemplateFromManifest({
    activityId: parsedActivityId.data,
    manifest: manifestResult.loaded.manifest,
    title,
    subtitle,
    theme,
  });

  try {
    await writeFileAtomic(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`);
  } catch (error) {
    return {
      ok: false,
      code: "WRITE_FAILED",
      message: `Failed to write template file: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  return {
    ok: true,
    activityId: parsedActivityId.data,
    engineId: parsedEngineId.data,
    theme,
    outputPath: toPosixRelative(root, outputPath),
    snapshot,
  };
}
