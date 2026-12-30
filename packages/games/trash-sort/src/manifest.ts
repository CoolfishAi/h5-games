import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const trashSortEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = trashSortEngineParamsSchema;
export type TrashSortEngineParams = z.infer<typeof trashSortEngineParamsSchema>;

export interface TrashSortSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_TRASH_SORT_SKIN: TrashSortSkinConfig = {
  themePrimary: "#16A34A",
  accentColor: "#FDE047",
  themeBgTop: "#14532D",
  themeBgBottom: "#052E16",
  bgImage: "/assets/nano-banana/trash-sort-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveTrashSortSkin(skin: Readonly<Record<string, string>>): TrashSortSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_TRASH_SORT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_TRASH_SORT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_TRASH_SORT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_TRASH_SORT_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_TRASH_SORT_SKIN.bgImage,
  };
}

export const trashSortManifest: GameEngineManifest = {
  engineId: parseEngineId("trash-sort"),
  name: "环保分类大师",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "将物品卡片投进对应环保分类桶，满 60 分赢绿色好礼",
  display: { badgeLabel: "环保分拣" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#16A34A" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#14532D" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#052E16" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/trash-sort-stage-bg.jpg" },
  ],
};
