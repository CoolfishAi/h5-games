export interface Batch7SkinPreset {
  readonly label: string;
  readonly swatch: string;
  readonly skin: Readonly<Record<string, string>>;
}

/**
 * Batch 7 (Games 101–120) live Workbench skin presets sidecar.
 */
export const BATCH7_ENGINE_PRESETS: Readonly<
  Record<string, readonly Batch7SkinPreset[]>
> = {
  // Wave 17 (101–105 · Lottery)
  "gift-ribbon": [
    { label: "尊享红金", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#240609", centerButtonText: "拉开丝带拆礼盒" } },
    { label: "蜜桃礼遇", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FEF08A", themeBgTop: "#831843", themeBgBottom: "#26081A", centerButtonText: "解开甜心丝带" } },
    { label: "翡翠奢盒", swatch: "#059669", skin: { themePrimary: "#059669", accentColor: "#FDE68A", themeBgTop: "#064E3B", themeBgBottom: "#031C16", centerButtonText: "开启臻选礼盒" } },
  ],
  "zodiac-compass": [
    { label: "星夜蓝金", swatch: "#2563EB", skin: { themePrimary: "#2563EB", accentColor: "#FDE047", themeBgTop: "#1E1B4B", themeBgBottom: "#060B1E", centerButtonText: "拨动星盘祈福" } },
    { label: "秘境紫星", swatch: "#7C3AED", skin: { themePrimary: "#7C3AED", accentColor: "#67E8F9", themeBgTop: "#3B0764", themeBgBottom: "#0D0620", centerButtonText: "转动星座罗盘" } },
    { label: "琥珀星轨", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#451A03", themeBgBottom: "#140903", centerButtonText: "启运星宫好礼" } },
  ],
  "lucky-pot": [
    { label: "招财红金", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#7F1D1D", themeBgBottom: "#2A0805", centerButtonText: "摇动聚宝盆" } },
    { label: "御红迎财", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#991B1B", themeBgBottom: "#2B0606", centerButtonText: "元宝滚滚来" } },
    { label: "翡翠旺财", swatch: "#0D9488", skin: { themePrimary: "#0D9488", accentColor: "#FEF08A", themeBgTop: "#134E4A", themeBgBottom: "#051F1E", centerButtonText: "聚宝送鸿运" } },
  ],
  "wax-seal": [
    { label: "典藏朱蜡", swatch: "#BE123C", skin: { themePrimary: "#BE123C", accentColor: "#FCD34D", themeBgTop: "#451A03", themeBgBottom: "#1A0806", centerButtonText: "压印火漆开礼" } },
    { label: "皇家墨绿", swatch: "#059669", skin: { themePrimary: "#059669", accentColor: "#FDE68A", themeBgTop: "#064E3B", themeBgBottom: "#041A14", centerButtonText: "启封专属礼函" } },
    { label: "星曜蓝印", swatch: "#1D4ED8", skin: { themePrimary: "#1D4ED8", accentColor: "#FEF08A", themeBgTop: "#1E3A8A", themeBgBottom: "#09122B", centerButtonText: "盖章揭晓惊喜" } },
  ],
  "crystal-prism": [
    { label: "全息紫青", swatch: "#7C3AED", skin: { themePrimary: "#7C3AED", accentColor: "#22D3EE", themeBgTop: "#1E1B4B", themeBgBottom: "#07081C", centerButtonText: "发射虹光抽奖" } },
    { label: "霓虹魅粉", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE047", themeBgTop: "#581C87", themeBgBottom: "#120624", centerButtonText: "折射幸运光谱" } },
    { label: "冰蓝钻石", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#A78BFA", themeBgTop: "#0C4A6E", themeBgBottom: "#051326", centerButtonText: "点亮棱镜大奖" } },
  ],
  // Wave 18 (106–110 · Canvas 2D)
  "ski-slalom": [
    { label: "阿尔卑斯", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#F97316", themeBgTop: "#0C4A6E", themeBgBottom: "#071626" } },
    { label: "极光雪道", swatch: "#8B5CF6", skin: { themePrimary: "#8B5CF6", accentColor: "#22D3EE", themeBgTop: "#312E81", themeBgBottom: "#090D1F" } },
  ],
  "surf-wave": [
    { label: "热带碧海", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#FDE047", themeBgTop: "#0E7490", themeBgBottom: "#062030" } },
    { label: "落日珊瑚", swatch: "#F43F5E", skin: { themePrimary: "#F43F5E", accentColor: "#FACC15", themeBgTop: "#9F1239", themeBgBottom: "#1F0A24" } },
  ],
  "badminton-smash": [
    { label: "蓝光球馆", swatch: "#3B82F6", skin: { themePrimary: "#3B82F6", accentColor: "#FACC15", themeBgTop: "#1E3A8A", themeBgBottom: "#08112B" } },
    { label: "翡翠赛场", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FDE047", themeBgTop: "#065F46", themeBgBottom: "#041C16" } },
  ],
  "frog-cross": [
    { label: "星光荷塘", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FDE047", themeBgTop: "#065F46", themeBgBottom: "#031D1A" } },
    { label: "粉荷月夜", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#67E8F9", themeBgTop: "#4C1D95", themeBgBottom: "#091529" } },
  ],
  "cannon-blast": [
    { label: "嘉年华紫", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#FACC15", themeBgTop: "#312E81", themeBgBottom: "#0B0A24" } },
    { label: "炽焰炮台", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#1E0907" } },
  ],
  // Wave 19 (111–115 · Lifestyle & Rhythm)
  "icecream-scoop": [
    { label: "草莓甜筒", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE047", themeBgTop: "#831843", themeBgBottom: "#280B24" } },
    { label: "薄荷海盐", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#FEF08A", themeBgTop: "#0E7490", themeBgBottom: "#082230" } },
  ],
  "cake-decor": [
    { label: "法式莓果", swatch: "#F43F5E", skin: { themePrimary: "#F43F5E", accentColor: "#FEF08A", themeBgTop: "#881337", themeBgBottom: "#2D0A18" } },
    { label: "香草焦糖", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE68A", themeBgTop: "#78350F", themeBgBottom: "#240E05" } },
  ],
  "popcorn-pop": [
    { label: "焦糖影院", swatch: "#F59E0B", skin: { themePrimary: "#F59E0B", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#1F080A" } },
    { label: "霓虹红毯", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FEF08A", themeBgTop: "#7F1D1D", themeBgBottom: "#1A0508" } },
  ],
  "luggage-pack": [
    { label: "蔚蓝航旅", swatch: "#0284C7", skin: { themePrimary: "#0284C7", accentColor: "#FACC15", themeBgTop: "#0C4A6E", themeBgBottom: "#07162A" } },
    { label: "蜜橘度假", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#200C06" } },
  ],
  "dj-scratch": [
    { label: "赛博电音", swatch: "#A855F7", skin: { themePrimary: "#A855F7", accentColor: "#22D3EE", themeBgTop: "#3B0764", themeBgBottom: "#09061E" } },
    { label: "魅红夜场", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FACC15", themeBgTop: "#4C0519", themeBgBottom: "#120618" } },
  ],
  // Wave 20 (116–120 · Brain & Board)
  "lights-out": [
    { label: "霓虹琥珀", swatch: "#F59E0B", skin: { themePrimary: "#F59E0B", accentColor: "#38BDF8", themeBgTop: "#1E1B4B", themeBgBottom: "#070B1E" } },
    { label: "翡翠激光", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FDE047", themeBgTop: "#064E3B", themeBgBottom: "#041815" } },
  ],
  "reversi-blitz": [
    { label: "星耀翡翠", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FACC15", themeBgTop: "#064E3B", themeBgBottom: "#06181A" } },
    { label: "深蓝棋社", swatch: "#2563EB", skin: { themePrimary: "#2563EB", accentColor: "#FDE047", themeBgTop: "#1E3A8A", themeBgBottom: "#09122B" } },
  ],
  "tangram-fit": [
    { label: "国潮朱红", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FDE047", themeBgTop: "#4C0519", themeBgBottom: "#170718" } },
    { label: "青花雅韵", swatch: "#2563EB", skin: { themePrimary: "#2563EB", accentColor: "#67E8F9", themeBgTop: "#1E3A8A", themeBgBottom: "#09132E" } },
  ],
  "word-link": [
    { label: "古韵竹简", swatch: "#B45309", skin: { themePrimary: "#B45309", accentColor: "#FEF08A", themeBgTop: "#451A03", themeBgBottom: "#190B04" } },
    { label: "松烟墨翠", swatch: "#0F766E", skin: { themePrimary: "#0F766E", accentColor: "#FDE68A", themeBgTop: "#134E4A", themeBgBottom: "#061E1D" } },
  ],
  "chess-knight": [
    { label: "皇家紫金", swatch: "#7C3AED", skin: { themePrimary: "#7C3AED", accentColor: "#FACC15", themeBgTop: "#2E1065", themeBgBottom: "#0B071E" } },
    { label: "曜石金冠", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
};
