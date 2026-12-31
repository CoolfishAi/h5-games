import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const clawBbqEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = clawBbqEngineParamsSchema;
export type ClawBbqEngineParams = z.infer<typeof clawBbqEngineParamsSchema>;

export interface ClawBbqSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_CLAW_BBQ_SKIN: ClawBbqSkinConfig = {
  themePrimary: "#EA580C",
  accentColor: "#FDE047",
  themeBgTop: "#7C2D12",
  themeBgBottom: "#1A0A06",
  propImage: "/assets/nano-banana/prop-bbq-skewer.png",
  bgImage: "/assets/nano-banana/claw-bbq-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveClawBbqSkin(
  skin: Readonly<Record<string, string>>,
): ClawBbqSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_CLAW_BBQ_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_CLAW_BBQ_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_CLAW_BBQ_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_CLAW_BBQ_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_CLAW_BBQ_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_CLAW_BBQ_SKIN.bgImage,
  };
}

export const clawBbqManifest: GameEngineManifest = {
  engineId: parseEngineId("claw-bbq"),
  name: "夜市烧烤摊",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "四签炭火火候实时升温，金黄完美区点击翻面撒料起签，满 60 分抽奖",
  display: { badgeLabel: "夜市烧烤" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EA580C" },
    { key: "accentColor", label: "金黄火候色", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7C2D12" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#1A0A06" },
    {
      key: "propImage",
      label: "烧烤签道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-bbq-skewer.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/claw-bbq-stage-bg.jpg",
    },
  ],
};
