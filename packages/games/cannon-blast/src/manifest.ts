import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const cannonBlastEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = cannonBlastEngineParamsSchema;
export type CannonBlastEngineParams = z.infer<typeof cannonBlastEngineParamsSchema>;

export interface CannonBlastSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly cannonImage: string;
  readonly bgImage: string;
}

export const DEFAULT_CANNON_BLAST_SKIN: CannonBlastSkinConfig = {
  themePrimary: "#6366F1",
  accentColor: "#FACC15",
  themeBgTop: "#312E81",
  themeBgBottom: "#0B0A24",
  cannonImage: "/assets/nano-banana/prop-arcade-cannon.png",
  bgImage: "/assets/nano-banana/cannon-blast-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveCannonBlastSkin(skin: Readonly<Record<string, string>>): CannonBlastSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_CANNON_BLAST_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_CANNON_BLAST_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_CANNON_BLAST_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_CANNON_BLAST_SKIN.themeBgBottom),
    cannonImage: skin["cannonImage"] !== undefined ? skin["cannonImage"]!.trim() : DEFAULT_CANNON_BLAST_SKIN.cannonImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_CANNON_BLAST_SKIN.bgImage,
  };
}

export const cannonBlastManifest: GameEngineManifest = {
  engineId: parseEngineId("cannon-blast"),
  name: "彩虹大炮轰砖块",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "瞄准发射彩虹炮弹撞碎悬空宝箱，连爆满 60 分解锁抽奖",
  display: { badgeLabel: "弹射炮击" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#6366F1" },
    { key: "accentColor", label: "强调黄", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#312E81" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B0A24" },
    { key: "cannonImage", label: "彩虹大炮图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-arcade-cannon.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/cannon-blast-stage-bg.jpg" },
  ],
};
