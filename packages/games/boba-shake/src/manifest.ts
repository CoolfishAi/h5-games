import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const bobaShakeEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = bobaShakeEngineParamsSchema;
export type BobaShakeEngineParams = z.infer<typeof bobaShakeEngineParamsSchema>;

export interface BobaShakeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_BOBA_SHAKE_SKIN: BobaShakeSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#FEF08A",
  themeBgTop: "#78350F",
  themeBgBottom: "#231109",
  propImage: "/assets/nano-banana/prop-boba-shaker.png",
  bgImage: "/assets/nano-banana/boba-shake-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveBobaShakeSkin(
  skin: Readonly<Record<string, string>>,
): BobaShakeSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_BOBA_SHAKE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_BOBA_SHAKE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_BOBA_SHAKE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_BOBA_SHAKE_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_BOBA_SHAKE_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_BOBA_SHAKE_SKIN.bgImage,
  };
}

export const bobaShakeManifest: GameEngineManifest = {
  engineId: parseEngineId("boba-shake"),
  name: "波霸奶茶摇摇杯",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "按客单顺序加料珍珠芋圆奶盖，连点摇摇杯 3 次摇匀出杯，满 60 分抽奖",
  display: { badgeLabel: "奶茶摇摇杯" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FEF08A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#78350F" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#231109" },
    {
      key: "propImage",
      label: "摇摇杯道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-boba-shaker.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/boba-shake-stage-bg.jpg",
    },
  ],
};
