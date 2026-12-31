import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const badmintonSmashEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = badmintonSmashEngineParamsSchema;
export type BadmintonSmashEngineParams = z.infer<typeof badmintonSmashEngineParamsSchema>;

export interface BadmintonSmashSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly shuttleImage: string;
  readonly bgImage: string;
}

export const DEFAULT_BADMINTON_SMASH_SKIN: BadmintonSmashSkinConfig = {
  themePrimary: "#3B82F6",
  accentColor: "#FACC15",
  themeBgTop: "#1E3A8A",
  themeBgBottom: "#08112B",
  shuttleImage: "/assets/nano-banana/prop-shuttlecock.png",
  bgImage: "/assets/nano-banana/badminton-smash-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveBadmintonSmashSkin(skin: Readonly<Record<string, string>>): BadmintonSmashSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_BADMINTON_SMASH_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_BADMINTON_SMASH_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_BADMINTON_SMASH_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_BADMINTON_SMASH_SKIN.themeBgBottom),
    shuttleImage: skin["shuttleImage"] !== undefined ? skin["shuttleImage"]!.trim() : DEFAULT_BADMINTON_SMASH_SKIN.shuttleImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_BADMINTON_SMASH_SKIN.bgImage,
  };
}

export const badmintonSmashManifest: GameEngineManifest = {
  engineId: parseEngineId("badminton-smash"),
  name: "羽球扣杀王者",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "看准高空黄金扣杀区挥拍暴扣，连击满 60 分解锁抽奖",
  display: { badgeLabel: "羽球60fps" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#3B82F6" },
    { key: "accentColor", label: "强调黄", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E3A8A" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#08112B" },
    { key: "shuttleImage", label: "羽毛球图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-shuttlecock.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/badminton-smash-stage-bg.jpg" },
  ],
};
