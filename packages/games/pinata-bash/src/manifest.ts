import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const pinataBashEngineParamsSchema = z
  .object({
    bashDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const engineParamsSchema = pinataBashEngineParamsSchema;

export type PinataBashEngineParams = z.infer<typeof pinataBashEngineParamsSchema>;

export interface PinataBashSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly pinataImage: string;
  readonly bgImage: string;
}

export const DEFAULT_PINATA_BASH_SKIN: PinataBashSkinConfig = {
  themePrimary: "#F59E0B",
  accentColor: "#FDE047",
  themeBgTop: "#7E22CE",
  themeBgBottom: "#2E1065",
  centerButtonText: "挥棒砸彩罐",
  pinataImage: "/assets/nano-banana/prop-pinata-star.png",
  bgImage: "/assets/nano-banana/pinata-bash-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolvePinataBashSkin(skin: Readonly<Record<string, string>>): PinataBashSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_PINATA_BASH_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_PINATA_BASH_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_PINATA_BASH_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_PINATA_BASH_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_PINATA_BASH_SKIN.centerButtonText),
    pinataImage: skin["pinataImage"] !== undefined && "image" === "image" ? skin["pinataImage"]!.trim() : pick(skin, "pinataImage", DEFAULT_PINATA_BASH_SKIN.pinataImage),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_PINATA_BASH_SKIN.bgImage,
  };
}

export const pinataBashManifest: GameEngineManifest = {
  engineId: parseEngineId("pinata-bash"),
  name: "派对皮纳塔",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "挥棒击打摇摆星光皮纳塔，破壳彩纸飞舞掉落惊喜好礼",
  display: { badgeLabel: "派对狂欢" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#F59E0B" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7E22CE" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#2E1065" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "挥棒砸彩罐" },
    { key: "pinataImage", label: "皮纳塔图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-pinata-star.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/pinata-bash-stage-bg.jpg" },
  ],
};
