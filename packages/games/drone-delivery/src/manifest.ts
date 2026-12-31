import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const droneDeliveryEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = droneDeliveryEngineParamsSchema;
export type DroneDeliveryEngineParams = z.infer<typeof droneDeliveryEngineParamsSchema>;

export interface DroneDeliverySkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly droneImage: string;
  readonly bgImage: string;
}

export const DEFAULT_DRONE_DELIVERY_SKIN: DroneDeliverySkinConfig = {
  themePrimary: "#06B6D4",
  accentColor: "#FACC15",
  themeBgTop: "#1E293B",
  themeBgBottom: "#060D1E",
  droneImage: "/assets/nano-banana/sprite-neon-drone.png",
  bgImage: "/assets/nano-banana/drone-delivery-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveDroneDeliverySkin(
  skin: Readonly<Record<string, string>>,
): DroneDeliverySkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_DRONE_DELIVERY_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_DRONE_DELIVERY_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_DRONE_DELIVERY_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_DRONE_DELIVERY_SKIN.themeBgBottom),
    droneImage:
      skin["droneImage"] !== undefined
        ? skin["droneImage"].trim()
        : DEFAULT_DRONE_DELIVERY_SKIN.droneImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_DRONE_DELIVERY_SKIN.bgImage,
  };
}

export const droneDeliveryManifest: GameEngineManifest = {
  engineId: parseEngineId("drone-delivery"),
  name: "无人机空投",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "左右操控霓虹无人机对抗侧风，精准投放礼盒落入移动靶区满 60 分抽奖",
  display: { badgeLabel: "空投60fps" },
  skinSlots: [
    { key: "themePrimary", label: "赛博青", type: "color", required: true, defaultValue: "#06B6D4" },
    { key: "accentColor", label: "靶标金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部夜空色", type: "color", required: true, defaultValue: "#1E293B" },
    { key: "themeBgBottom", label: "底部夜空色", type: "color", required: true, defaultValue: "#060D1E" },
    {
      key: "droneImage",
      label: "无人机精灵图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/sprite-neon-drone.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/drone-delivery-stage-bg.jpg",
    },
  ],
};
