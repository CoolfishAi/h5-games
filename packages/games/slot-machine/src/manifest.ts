import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const slotMachineEngineParamsSchema = z
  .object({
    spinDurationMs: z.number().int().min(1200).max(4500).optional(),
  })
  .strict();

export const engineParamsSchema = slotMachineEngineParamsSchema;

export type SlotMachineEngineParams = z.infer<
  typeof slotMachineEngineParamsSchema
>;

export interface SlotMachineSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly cabinetAccent: string;
  readonly bgImage: string;
}

export const DEFAULT_SLOT_MACHINE_SKIN: SlotMachineSkinConfig = {
  themePrimary: "#7C3AED",
  accentColor: "#FACC15",
  themeBgTop: "#2E1065",
  themeBgBottom: "#0F0728",
  centerButtonText: "拉杆赢大奖",
  cabinetAccent: "#E11D48",
  bgImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof SlotMachineSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_SLOT_MACHINE_SKIN[key];
}

export function resolveSlotMachineSkin(
  skin: Readonly<Record<string, string>>,
): SlotMachineSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    centerButtonText: pickStr(skin, "centerButtonText"),
    cabinetAccent: pickStr(skin, "cabinetAccent"),
    bgImage:
      "bgImage" in skin ? (skin["bgImage"]?.trim() ?? "") : DEFAULT_SLOT_MACHINE_SKIN.bgImage,
  };
}

export const slotMachineManifest: GameEngineManifest = {
  engineId: parseEngineId("slot-machine"),
  name: "幸运老虎机",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 900,
  skinSlots: [
    {
      key: "themePrimary",
      label: "机台主色调",
      type: "color",
      required: false,
      defaultValue: DEFAULT_SLOT_MACHINE_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "霓虹金边色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_SLOT_MACHINE_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_SLOT_MACHINE_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_SLOT_MACHINE_SKIN.themeBgBottom,
    },
    {
      key: "centerButtonText",
      label: "拉杆按钮文案",
      type: "text",
      required: false,
      defaultValue: DEFAULT_SLOT_MACHINE_SKIN.centerButtonText,
    },
    {
      key: "cabinetAccent",
      label: "拉杆亮红色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_SLOT_MACHINE_SKIN.cabinetAccent,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_SLOT_MACHINE_SKIN.bgImage,
    },
  ],
};
