export interface Batch9SkinPreset {
  readonly label: string;
  readonly swatch: string;
  readonly skin: Readonly<Record<string, string>>;
}

/**
 * Batch 9 (Games 141–160) live Workbench skin presets sidecar.
 */
export const BATCH9_ENGINE_PRESETS: Readonly<
  Record<string, readonly Batch9SkinPreset[]>
> = {
  // Wave 25 (141–145 · prop-tap-lottery)
  "amber-fossil": [
    { label: "蜜蜡金珀", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#78350F", themeBgBottom: "#271205", centerButtonText: "敲开远古琥珀" } },
    { label: "红茶血珀", swatch: "#B91C1C", skin: { themePrimary: "#B91C1C", accentColor: "#FCD34D", themeBgTop: "#7F1D1D", themeBgBottom: "#240808", centerButtonText: "探寻秘宝奇珀" } },
  ],
  "perfume-mist": [
    { label: "星夜紫晶", swatch: "#9333EA", skin: { themePrimary: "#9333EA", accentColor: "#F9A8D4", themeBgTop: "#3B0764", themeBgBottom: "#140426", centerButtonText: "按压喷香开礼" } },
    { label: "玫瑰鎏金", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE68A", themeBgTop: "#831843", themeBgBottom: "#240717", centerButtonText: "解锁限定香氛" } },
  ],
  "kite-fly": [
    { label: "晴空燕鸢", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FDE047", themeBgTop: "#0284C7", themeBgBottom: "#082F49", centerButtonText: "放飞纸鸢祈福" } },
    { label: "青翠踏青", swatch: "#059669", skin: { themePrimary: "#059669", accentColor: "#FEF08A", themeBgTop: "#0D9488", themeBgBottom: "#042F2E", centerButtonText: "春风送礼启运" } },
  ],
  "river-lantern": [
    { label: "荷塘粉莲", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE047", themeBgTop: "#0F766E", themeBgBottom: "#042F2E", centerButtonText: "点亮河灯许愿" } },
    { label: "金莲祈月", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#1E3A8A", themeBgBottom: "#090D1F", centerButtonText: "放灯纳福开奖" } },
  ],
  "jade-pendant": [
    { label: "帝王翡翠", swatch: "#059669", skin: { themePrimary: "#059669", accentColor: "#FACC15", themeBgTop: "#064E3B", themeBgBottom: "#022C22", centerButtonText: "御玉流光启福" } },
    { label: "朱砂祥玉", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FDE047", themeBgTop: "#7F1D1D", themeBgBottom: "#1E0608", centerButtonText: "启佩迎大吉" } },
  ],
  // Wave 26 (146–150 · L3a Matter.js + L2 Canvas 2D)
  "marble-maze": [
    { label: "胡桃铜韵", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#38BDF8", themeBgTop: "#451A03", themeBgBottom: "#120905" } },
    { label: "深海迷宫", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#FACC15", themeBgTop: "#0C4A6E", themeBgBottom: "#061526" } },
  ],
  "domino-chain": [
    { label: "霓虹骨牌", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#FACC15", themeBgTop: "#1E1B4B", themeBgBottom: "#07091C" } },
    { label: "珊瑚风暴", swatch: "#F43F5E", skin: { themePrimary: "#F43F5E", accentColor: "#22D3EE", themeBgTop: "#4C0519", themeBgBottom: "#14071A" } },
  ],
  "tennis-rally": [
    { label: "霓虹夜赛", swatch: "#22D3EE", skin: { themePrimary: "#22D3EE", accentColor: "#BEF264", themeBgTop: "#1E1B4B", themeBgBottom: "#090D1F" } },
    { label: "红土大满贯", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#1C0A05" } },
  ],
  "kayak-rapids": [
    { label: "碧峡冲浪", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#F97316", themeBgTop: "#0C4A6E", themeBgBottom: "#041E2B" } },
    { label: "翡翠漂流", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FACC15", themeBgTop: "#064E3B", themeBgBottom: "#031B16" } },
  ],
  "trampoline-flip": [
    { label: "星际跃动", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#22D3EE", themeBgTop: "#3B0764", themeBgBottom: "#0D0520" } },
    { label: "日落嘉年华", swatch: "#F97316", skin: { themePrimary: "#F97316", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#1A0814" } },
  ],
  // Wave 27 (151–155 · Lifestyle, Craft & Rhythm)
  "dimsum-steam": [
    { label: "金笼早茶", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#78350F", themeBgBottom: "#231109" } },
    { label: "红绸茶楼", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#210708" } },
  ],
  "taco-truck": [
    { label: "热辣嘉年华", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#1D0906" } },
    { label: "青柠夜市", swatch: "#16A34A", skin: { themePrimary: "#16A34A", accentColor: "#FACC15", themeBgTop: "#14532D", themeBgBottom: "#071E12" } },
  ],
  "pottery-wheel": [
    { label: "青花雅韵", swatch: "#2563EB", skin: { themePrimary: "#2563EB", accentColor: "#FDE047", themeBgTop: "#1E3A8A", themeBgBottom: "#0A1432" } },
    { label: "钧窑绯釉", swatch: "#9333EA", skin: { themePrimary: "#9333EA", accentColor: "#F9A8D4", themeBgTop: "#4C1D95", themeBgBottom: "#140826" } },
  ],
  "cocktail-mix": [
    { label: "星夜特调", swatch: "#A855F7", skin: { themePrimary: "#A855F7", accentColor: "#F59E0B", themeBgTop: "#3B0764", themeBgBottom: "#0E0520" } },
    { label: "珊瑚日落", swatch: "#F43F5E", skin: { themePrimary: "#F43F5E", accentColor: "#FDE047", themeBgTop: "#881337", themeBgBottom: "#1B0714" } },
  ],
  "violin-bow": [
    { label: "金色交响", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#2E1065", themeBgBottom: "#0A051A" } },
    { label: "霓虹弦乐", swatch: "#8B5CF6", skin: { themePrimary: "#8B5CF6", accentColor: "#22D3EE", themeBgTop: "#3B0764", themeBgBottom: "#0A061C" } },
  ],
  // Wave 28 (156–160 · Brain, Board & Spatial Puzzles)
  "xiangqi-endgame": [
    { label: "楚汉赤金", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#1F0708" } },
    { label: "檀木残局", swatch: "#B45309", skin: { themePrimary: "#B45309", accentColor: "#FEF08A", themeBgTop: "#451A03", themeBgBottom: "#170A04" } },
  ],
  "bridges-hashi": [
    { label: "碧海群岛", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#FACC15", themeBgTop: "#0C4A6E", themeBgBottom: "#06192C" } },
    { label: "珊瑚星礁", swatch: "#14B8A6", skin: { themePrimary: "#14B8A6", accentColor: "#FDE047", themeBgTop: "#134E4A", themeBgBottom: "#041D1D" } },
  ],
  "sokoban-mini": [
    { label: "暖木仓库", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#4ADE80", themeBgTop: "#451A03", themeBgBottom: "#170B04" } },
    { label: "星港货栈", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#22D3EE", themeBgTop: "#1E1B4B", themeBgBottom: "#080A1C" } },
  ],
  "tile-triple": [
    { label: "翠玉国潮", swatch: "#059669", skin: { themePrimary: "#059669", accentColor: "#FDE047", themeBgTop: "#064E3B", themeBgBottom: "#041C16" } },
    { label: "绯红锦鲤", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FEF08A", themeBgTop: "#881337", themeBgBottom: "#220612" } },
  ],
  "go-capture": [
    { label: "紫气手谈", swatch: "#7C3AED", skin: { themePrimary: "#7C3AED", accentColor: "#FACC15", themeBgTop: "#2E1065", themeBgBottom: "#0B071D" } },
    { label: "榧木清雅", swatch: "#B45309", skin: { themePrimary: "#B45309", accentColor: "#FDE68A", themeBgTop: "#451A03", themeBgBottom: "#180B04" } },
  ],
};
