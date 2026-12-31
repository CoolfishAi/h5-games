import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const laserMirrorEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = laserMirrorEngineParamsSchema;
export type LaserMirrorEngineParams = z.infer<typeof laserMirrorEngineParamsSchema>;

export interface LaserMirrorSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_LASER_MIRROR_SKIN: LaserMirrorSkinConfig = {
  themePrimary: "#06B6D4",
  accentColor: "#F472B6",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#07091C",
  bgImage: "/assets/nano-banana/laser-mirror-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveLaserMirrorSkin(
  skin: Readonly<Record<string, string>>,
): LaserMirrorSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_LASER_MIRROR_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_LASER_MIRROR_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_LASER_MIRROR_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_LASER_MIRROR_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_LASER_MIRROR_SKIN.bgImage,
  };
}

export const laserMirrorManifest: GameEngineManifest = {
  engineId: parseEngineId("laser-mirror"),
  name: "光束折射迷阵",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "5×5 光学网格点击翻转 45° 棱镜，避障折射激光直击水晶靶，满 50 分抽奖",
  display: { badgeLabel: "光束折射" },
  skinSlots: [
    { key: "themePrimary", label: "激光青霓虹", type: "color", required: true, defaultValue: "#06B6D4" },
    { key: "accentColor", label: "棱镜霓虹粉", type: "color", required: true, defaultValue: "#F472B6" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E1B4B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#07091C" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/laser-mirror-stage-bg.jpg" },
  ],
};
