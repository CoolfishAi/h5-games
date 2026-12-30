import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const engineParamsSchema = z
  .object({
    drawDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const fortuneCookieEngineParamsSchema = engineParamsSchema;
export type FortuneCookieEngineParams = z.infer<typeof engineParamsSchema>;

export interface FortuneCookieSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly cookieImage: string;
  readonly bgImage: string;
}

export const DEFAULT_FORTUNE_COOKIE_SKIN: FortuneCookieSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#FDE047",
  themeBgTop: "#7C2D12",
  themeBgBottom: "#270A04",
  centerButtonText: "掰开幸运饼干",
  cookieImage: "/assets/nano-banana/prop-fortune-cookie.png",
  bgImage: "/assets/nano-banana/fortune-cookie-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveFortuneCookieSkin(
  skin: Readonly<Record<string, string>>,
): FortuneCookieSkinConfig {
  const rawCookieImage = skin["cookieImage"];
  const rawBgImage = skin["bgImage"];
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_FORTUNE_COOKIE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_FORTUNE_COOKIE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_FORTUNE_COOKIE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_FORTUNE_COOKIE_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_FORTUNE_COOKIE_SKIN.centerButtonText),
    cookieImage:
      rawCookieImage !== undefined ? rawCookieImage.trim() : DEFAULT_FORTUNE_COOKIE_SKIN.cookieImage,
    bgImage: rawBgImage !== undefined ? rawBgImage.trim() : DEFAULT_FORTUNE_COOKIE_SKIN.bgImage,
  };
}

export const fortuneCookieManifest: GameEngineManifest = {
  engineId: parseEngineId("fortune-cookie"),
  name: "幸运饼干掰签",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "掰开香脆鎏金幸运饼干，抽出专属祝福签文赢惊喜好礼",
  display: { badgeLabel: "掰签抽奖" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7C2D12" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#270A04" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "掰开幸运饼干" },
    {
      key: "cookieImage",
      label: "幸运饼干图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-fortune-cookie.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/fortune-cookie-stage-bg.jpg",
    },
  ],
};
