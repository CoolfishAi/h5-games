export interface Batch8SkinPreset {
  readonly label: string;
  readonly swatch: string;
  readonly skin: Readonly<Record<string, string>>;
}

/**
 * Batch 8 (Games 121–140) live Workbench skin presets sidecar.
 */
export const BATCH8_ENGINE_PRESETS: Readonly<
  Record<string, readonly Batch8SkinPreset[]>
> = {
  // Wave 21 (121–125 · prop-tap-lottery)
  "lantern-sky": [
    { label: "星夜明灯", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#1E1B4B", themeBgBottom: "#070B1E", centerButtonText: "放飞孔明灯祈福" } },
    { label: "朱砂灯海", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FEF08A", themeBgTop: "#7F1D1D", themeBgBottom: "#1E0608", centerButtonText: "点亮祈愿天灯" } },
    { label: "琥珀暖夜", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE68A", themeBgTop: "#451A03", themeBgBottom: "#120904", centerButtonText: "寄愿升空开奖" } },
  ],
  "music-box": [
    { label: "紫晶星乐", swatch: "#7C3AED", skin: { themePrimary: "#7C3AED", accentColor: "#FCD34D", themeBgTop: "#3B0764", themeBgBottom: "#0F0722", centerButtonText: "旋紧发条启礼" } },
    { label: "瑰粉芭蕾", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FEF08A", themeBgTop: "#831843", themeBgBottom: "#220718", centerButtonText: "聆听幸运八音" } },
    { label: "皇家金匣", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#451A03", themeBgBottom: "#170B04", centerButtonText: "开启臻选音盒" } },
  ],
  "bottle-drift": [
    { label: "碧海星砂", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#67E8F9", themeBgTop: "#0C4A6E", themeBgBottom: "#061829", centerButtonText: "拔塞开启漂流瓶" } },
    { label: "深海极光", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#FDE047", themeBgTop: "#164E63", themeBgBottom: "#051924", centerButtonText: "拾取星海奇遇" } },
    { label: "暮海珊瑚", swatch: "#F43F5E", skin: { themePrimary: "#F43F5E", accentColor: "#FEF08A", themeBgTop: "#4C0519", themeBgBottom: "#16071A", centerButtonText: "拆封海韵好礼" } },
  ],
  "dragon-drum": [
    { label: "御红金龙", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#220608", centerButtonText: "擂鼓震出头奖" } },
    { label: "赤焰欢腾", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#1F0A05", centerButtonText: "击响祥龙大鼓" } },
    { label: "青龙锦绣", swatch: "#0D9488", skin: { themePrimary: "#0D9488", accentColor: "#FCD34D", themeBgTop: "#134E4A", themeBgBottom: "#041B1A", centerButtonText: "一鼓作气开礼" } },
  ],
  "origami-crane": [
    { label: "樱绯金箔", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FEF08A", themeBgTop: "#831843", themeBgBottom: "#24081B", centerButtonText: "展开千纸鹤拆福" } },
    { label: "流光暖橘", swatch: "#F97316", skin: { themePrimary: "#F97316", accentColor: "#FDE68A", themeBgTop: "#7C2D12", themeBgBottom: "#220A07", centerButtonText: "放飞折纸仙鹤" } },
    { label: "紫霞千鹤", swatch: "#8B5CF6", skin: { themePrimary: "#8B5CF6", accentColor: "#FDE047", themeBgTop: "#3B0764", themeBgBottom: "#100622", centerButtonText: "启翼揭晓惊喜" } },
  ],
  // Wave 22 (126–130 · Physics & Arcade)
  "coin-pusher": [
    { label: "皇家金殿", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#1E1B4B", themeBgBottom: "#07091A" } },
    { label: "霓虹电玩", swatch: "#7C3AED", skin: { themePrimary: "#7C3AED", accentColor: "#22D3EE", themeBgTop: "#3B0764", themeBgBottom: "#09061E" } },
  ],
  "slingshot-star": [
    { label: "星际极光", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#22D3EE", themeBgTop: "#1E1B4B", themeBgBottom: "#060918" } },
    { label: "烈焰星核", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#180807" } },
  ],
  "curling-slide": [
    { label: "冰川竞技", swatch: "#0284C7", skin: { themePrimary: "#0284C7", accentColor: "#F43F5E", themeBgTop: "#0C4A6E", themeBgBottom: "#071726" } },
    { label: "极夜雪场", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#38BDF8", themeBgTop: "#1E1B4B", themeBgBottom: "#070B1E" } },
  ],
  "boxing-punch": [
    { label: "冠军红毯", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#17080A" } },
    { label: "暗金擂台", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "drone-delivery": [
    { label: "赛博霓青", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#FACC15", themeBgTop: "#1E293B", themeBgBottom: "#060D1E" } },
    { label: "暮光快递", swatch: "#F97316", skin: { themePrimary: "#F97316", accentColor: "#FEF08A", themeBgTop: "#7C2D12", themeBgBottom: "#160A18" } },
  ],
  // Wave 23 (131–135 · Lifestyle, Culinary & Rhythm)
  "boba-shake": [
    { label: "黑糖波霸", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#78350F", themeBgBottom: "#231109" } },
    { label: "草莓芝士", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE68A", themeBgTop: "#831843", themeBgBottom: "#24081A" } },
  ],
  "ramen-chef": [
    { label: "深夜赤汤", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#1F0908" } },
    { label: "暖木味噌", swatch: "#B45309", skin: { themePrimary: "#B45309", accentColor: "#FEF08A", themeBgTop: "#451A03", themeBgBottom: "#170A05" } },
  ],
  "flower-bouquet": [
    { label: "粉玫瑰语", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE68A", themeBgTop: "#831843", themeBgBottom: "#1F0A1B" } },
    { label: "森系花房", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FEF08A", themeBgTop: "#064E3B", themeBgBottom: "#051B14" } },
  ],
  "claw-bbq": [
    { label: "炭火焦香", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#1A0A06" } },
    { label: "霓虹大排档", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FACC15", themeBgTop: "#4C0519", themeBgBottom: "#140712" } },
  ],
  "guitar-hero": [
    { label: "电音摇滚", swatch: "#A855F7", skin: { themePrimary: "#A855F7", accentColor: "#22D3EE", themeBgTop: "#3B0764", themeBgBottom: "#0A051C" } },
    { label: "烈焰巡演", swatch: "#F43F5E", skin: { themePrimary: "#F43F5E", accentColor: "#FACC15", themeBgTop: "#881337", themeBgBottom: "#140614" } },
  ],
  // Wave 24 (136–140 · Brain, Board & Spatial Puzzles)
  "hex-merge": [
    { label: "琥珀蜂巢", swatch: "#F59E0B", skin: { themePrimary: "#F59E0B", accentColor: "#38BDF8", themeBgTop: "#451A03", themeBgBottom: "#120905" } },
    { label: "星际晶格", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#22D3EE", themeBgTop: "#1E1B4B", themeBgBottom: "#07091C" } },
  ],
  "park-escape": [
    { label: "超跑出击", swatch: "#EF4444", skin: { themePrimary: "#EF4444", accentColor: "#FACC15", themeBgTop: "#1E293B", themeBgBottom: "#090E1A" } },
    { label: "霓虹地库", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#FDE047", themeBgTop: "#0C4A6E", themeBgBottom: "#061426" } },
  ],
  "laser-mirror": [
    { label: "光棱赛博", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#F472B6", themeBgTop: "#1E1B4B", themeBgBottom: "#07091C" } },
    { label: "翡翠光束", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FDE047", themeBgTop: "#064E3B", themeBgBottom: "#041816" } },
  ],
  "mahjong-pair": [
    { label: "国潮翠玉", swatch: "#059669", skin: { themePrimary: "#059669", accentColor: "#FDE047", themeBgTop: "#064E3B", themeBgBottom: "#051914" } },
    { label: "朱红雀神", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#220608" } },
  ],
  "gomoku-blitz": [
    { label: "星曜棋局", swatch: "#7C3AED", skin: { themePrimary: "#7C3AED", accentColor: "#FACC15", themeBgTop: "#2E1065", themeBgBottom: "#0B071D" } },
    { label: "雅韵檀木", swatch: "#B45309", skin: { themePrimary: "#B45309", accentColor: "#FEF08A", themeBgTop: "#451A03", themeBgBottom: "#170B04" } },
  ],
};
