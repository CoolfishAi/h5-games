import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const hamsterRunEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = hamsterRunEngineParamsSchema;
export type HamsterRunEngineParams = z.infer<typeof hamsterRunEngineParamsSchema>;

export interface HamsterRunSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly runnerImage: string;
  readonly bgImage: string;
}

export const DEFAULT_HAMSTER_RUN_SKIN: HamsterRunSkinConfig = {
  themePrimary: "#F59E0B",
  accentColor: "#FEF08A",
  themeBgTop: "#B45309",
  themeBgBottom: "#451A03",
  runnerImage: "/assets/nano-banana/sprite-hamster-runner.png",
  bgImage: "/assets/nano-banana/hamster-run-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveHamsterRunSkin(skin: Readonly<Record<string, string>>): HamsterRunSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_HAMSTER_RUN_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_HAMSTER_RUN_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_HAMSTER_RUN_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_HAMSTER_RUN_SKIN.themeBgBottom),
    runnerImage: skin["runnerImage"] !== undefined ? skin["runnerImage"]!.trim() : DEFAULT_HAMSTER_RUN_SKIN.runnerImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_HAMSTER_RUN_SKIN.bgImage,
  };
}

export const hamsterRunManifest: GameEngineManifest = {
  engineId: parseEngineId("hamster-run"),
  name: "仓鼠快跑",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "轻触或空格跳跃躲避木栅栏，收集金瓜子满 55 分抽奖",
  display: { badgeLabel: "萌宠跑酷" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#F59E0B" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FEF08A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#B45309" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#451A03" },
    { key: "runnerImage", label: "仓鼠图", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-hamster-runner.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/hamster-run-stage-bg.jpg" },
  ],
};
