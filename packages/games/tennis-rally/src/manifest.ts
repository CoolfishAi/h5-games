import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const tennisRallyEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = tennisRallyEngineParamsSchema;
export type TennisRallyEngineParams = z.infer<typeof tennisRallyEngineParamsSchema>;

export interface TennisRallySkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_TENNIS_RALLY_SKIN: TennisRallySkinConfig = {
  themePrimary: "#10B981",
  accentColor: "#D9F99D",
  themeBgTop: "#132043",
  themeBgBottom: "#070D1F",
  propImage: "/assets/nano-banana/prop-tennis-ball.png",
  bgImage: "/assets/nano-banana/tennis-rally-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveTennisRallySkin(
  skin: Readonly<Record<string, string>>,
): TennisRallySkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_TENNIS_RALLY_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_TENNIS_RALLY_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_TENNIS_RALLY_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_TENNIS_RALLY_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_TENNIS_RALLY_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_TENNIS_RALLY_SKIN.bgImage,
  };
}

export const tennisRallyManifest: GameEngineManifest = {
  engineId: parseEngineId("tennis-rally"),
  name: "霓虹网球",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "左右移动球拍与对手高速对拉，点击甜点扣杀冲击发光底角赢满 55 分抽奖",
  display: { badgeLabel: "网球60fps" },
  skinSlots: [
    { key: "themePrimary", label: "霓虹球场绿", type: "color", required: true, defaultValue: "#10B981" },
    { key: "accentColor", label: "荧光网球黄", type: "color", required: true, defaultValue: "#D9F99D" },
    { key: "themeBgTop", label: "顶部夜场蓝", type: "color", required: true, defaultValue: "#132043" },
    { key: "themeBgBottom", label: "底部球场暗蓝", type: "color", required: true, defaultValue: "#070D1F" },
    {
      key: "propImage",
      label: "网球精灵图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-tennis-ball.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/tennis-rally-stage-bg.jpg",
    },
  ],
};
