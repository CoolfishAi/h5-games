import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const boxingPunchEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = boxingPunchEngineParamsSchema;
export type BoxingPunchEngineParams = z.infer<typeof boxingPunchEngineParamsSchema>;

export interface BoxingPunchSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly gloveImage: string;
  readonly bgImage: string;
}

export const DEFAULT_BOXING_PUNCH_SKIN: BoxingPunchSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FACC15",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#17080A",
  gloveImage: "/assets/nano-banana/prop-boxing-glove.png",
  bgImage: "/assets/nano-banana/boxing-punch-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveBoxingPunchSkin(
  skin: Readonly<Record<string, string>>,
): BoxingPunchSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_BOXING_PUNCH_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_BOXING_PUNCH_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_BOXING_PUNCH_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_BOXING_PUNCH_SKIN.themeBgBottom),
    gloveImage:
      skin["gloveImage"] !== undefined
        ? skin["gloveImage"].trim()
        : DEFAULT_BOXING_PUNCH_SKIN.gloveImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_BOXING_PUNCH_SKIN.bgImage,
  };
}

export const boxingPunchManifest: GameEngineManifest = {
  engineId: parseEngineId("boxing-punch"),
  name: "热血拳击沙袋",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "左右闪光环提示时机，出拳暴击沙袋叠加连击狂潮满 60 分抽奖",
  display: { badgeLabel: "拳击60fps" },
  skinSlots: [
    { key: "themePrimary", label: "拳套炽红", type: "color", required: true, defaultValue: "#DC2626" },
    { key: "accentColor", label: "暴击金光", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7F1D1D" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#17080A" },
    {
      key: "gloveImage",
      label: "拳套图标",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-boxing-glove.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/boxing-punch-stage-bg.jpg",
    },
  ],
};
