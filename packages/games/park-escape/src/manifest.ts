import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const parkEscapeEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = parkEscapeEngineParamsSchema;
export type ParkEscapeEngineParams = z.infer<typeof parkEscapeEngineParamsSchema>;

export interface ParkEscapeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_PARK_ESCAPE_SKIN: ParkEscapeSkinConfig = {
  themePrimary: "#EF4444",
  accentColor: "#FACC15",
  themeBgTop: "#1E293B",
  themeBgBottom: "#090E1A",
  bgImage: "/assets/nano-banana/park-escape-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveParkEscapeSkin(
  skin: Readonly<Record<string, string>>,
): ParkEscapeSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_PARK_ESCAPE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_PARK_ESCAPE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_PARK_ESCAPE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_PARK_ESCAPE_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_PARK_ESCAPE_SKIN.bgImage,
  };
}

export const parkEscapeManifest: GameEngineManifest = {
  engineId: parseEngineId("park-escape"),
  name: "停车场挪车王",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "6×6 华容道停车场滑移阻挡车辆，将红跑车驶出右侧出口，满 50 分抽奖",
  display: { badgeLabel: "挪车解谜" },
  skinSlots: [
    { key: "themePrimary", label: "跑车烈焰红", type: "color", required: true, defaultValue: "#EF4444" },
    { key: "accentColor", label: "出口警示黄", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E293B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#090E1A" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/park-escape-stage-bg.jpg" },
  ],
};
