import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const engineParamsSchema = z
  .object({
    drawDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const capsuleVendingEngineParamsSchema = engineParamsSchema;
export type CapsuleVendingEngineParams = z.infer<typeof engineParamsSchema>;

export interface CapsuleVendingSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly machineImage: string;
  readonly bgImage: string;
}

export const DEFAULT_CAPSULE_VENDING_SKIN: CapsuleVendingSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#22D3EE",
  themeBgTop: "#31105E",
  themeBgBottom: "#0B0822",
  centerButtonText: "立即出货拆盒",
  machineImage: "/assets/nano-banana/prop-vending-machine.png",
  bgImage: "/assets/nano-banana/capsule-vending-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveCapsuleVendingSkin(
  skin: Readonly<Record<string, string>>,
): CapsuleVendingSkinConfig {
  const rawMachineImage = skin["machineImage"];
  const rawBgImage = skin["bgImage"];
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_CAPSULE_VENDING_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_CAPSULE_VENDING_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_CAPSULE_VENDING_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_CAPSULE_VENDING_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_CAPSULE_VENDING_SKIN.centerButtonText),
    machineImage:
      rawMachineImage !== undefined
        ? rawMachineImage.trim()
        : DEFAULT_CAPSULE_VENDING_SKIN.machineImage,
    bgImage: rawBgImage !== undefined ? rawBgImage.trim() : DEFAULT_CAPSULE_VENDING_SKIN.bgImage,
  };
}

export const capsuleVendingManifest: GameEngineManifest = {
  engineId: parseEngineId("capsule-vending"),
  name: "潮流盲盒贩卖机",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "点选霓虹潮玩货道 A1–B3，出货口掉落限定惊喜盲盒",
  display: { badgeLabel: "盲盒贩卖" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EC4899" },
    { key: "accentColor", label: "霓虹青", type: "color", required: true, defaultValue: "#22D3EE" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#31105E" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B0822" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "立即出货拆盒" },
    {
      key: "machineImage",
      label: "贩卖机图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-vending-machine.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/capsule-vending-stage-bg.jpg",
    },
  ],
};
