import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const safeVaultEngineParamsSchema = z
  .object({
    unlockDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const engineParamsSchema = safeVaultEngineParamsSchema;

export type SafeVaultEngineParams = z.infer<typeof safeVaultEngineParamsSchema>;

export interface SafeVaultSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly vaultImage: string;
  readonly bgImage: string;
}

export const DEFAULT_SAFE_VAULT_SKIN: SafeVaultSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#FACC15",
  themeBgTop: "#292524",
  themeBgBottom: "#0C0A09",
  centerButtonText: "旋转开金库",
  vaultImage: "/assets/nano-banana/prop-safe-vault.png",
  bgImage: "/assets/nano-banana/safe-vault-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveSafeVaultSkin(skin: Readonly<Record<string, string>>): SafeVaultSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SAFE_VAULT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SAFE_VAULT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SAFE_VAULT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SAFE_VAULT_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_SAFE_VAULT_SKIN.centerButtonText),
    vaultImage: skin["vaultImage"] !== undefined && "image" === "image" ? skin["vaultImage"]!.trim() : pick(skin, "vaultImage", DEFAULT_SAFE_VAULT_SKIN.vaultImage),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_SAFE_VAULT_SKIN.bgImage,
  };
}

export const safeVaultManifest: GameEngineManifest = {
  engineId: parseEngineId("safe-vault"),
  name: "金库密码开锁",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "旋转金属密码转盘拉动轮栓，开启金库大门赢重磅大奖",
  display: { badgeLabel: "黑金金库" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#292524" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0C0A09" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "旋转开金库" },
    { key: "vaultImage", label: "金库图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-safe-vault.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/safe-vault-stage-bg.jpg" },
  ],
};
