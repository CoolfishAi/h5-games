import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const goCaptureEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = goCaptureEngineParamsSchema;
export type GoCaptureEngineParams = z.infer<typeof goCaptureEngineParamsSchema>;

export interface GoCaptureSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_GO_CAPTURE_SKIN: GoCaptureSkinConfig = {
  themePrimary: "#7C3AED",
  accentColor: "#FACC15",
  themeBgTop: "#2E1065",
  themeBgBottom: "#0B071D",
  bgImage: "/assets/nano-banana/go-capture-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveGoCaptureSkin(
  skin: Readonly<Record<string, string>>,
): GoCaptureSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_GO_CAPTURE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_GO_CAPTURE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_GO_CAPTURE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_GO_CAPTURE_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_GO_CAPTURE_SKIN.bgImage,
  };
}

export const goCaptureManifest: GameEngineManifest = {
  engineId: parseEngineId("go-capture"),
  name: "围棋极速提子",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "7×7 围棋实战打吃提子压轴巅峰，实时气数标示、禁着点校验与白棋逃逸应手，满 60 分抽奖",
  display: { badgeLabel: "围棋提子" },
  skinSlots: [
    { key: "themePrimary", label: "紫气星曜纹", type: "color", required: true, defaultValue: "#7C3AED" },
    { key: "accentColor", label: "打吃鎏金色", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#2E1065" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B071D" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/go-capture-stage-bg.jpg" },
  ],
};
