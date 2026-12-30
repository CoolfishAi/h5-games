export interface Batch5SkinPreset {
  readonly label: string;
  readonly swatch: string;
  readonly skin: Readonly<Record<string, string>>;
}

/**
 * Batch 5 (Games 51–80) live Workbench skin presets sidecar.
 */
export const BATCH5_ENGINE_PRESETS: Readonly<
  Record<string, readonly Batch5SkinPreset[]>
> = {
  "firecracker-pop": [
    {
      label: "新春红金",
      swatch: "#DC2626",
      skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#2A0708", centerButtonText: "点燃迎好运" },
    },
    {
      label: "元宵灯火",
      swatch: "#EA580C",
      skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#1C0A05", centerButtonText: "点亮开好运" },
    },
    {
      label: "紫气东来",
      swatch: "#7C3AED",
      skin: { themePrimary: "#7C3AED", accentColor: "#FCD34D", themeBgTop: "#3B0764", themeBgBottom: "#0F0728", centerButtonText: "爆竹送福礼" },
    },
  ],
  "koi-pond": [
    {
      label: "翡翠荷池",
      swatch: "#0D9488",
      skin: { themePrimary: "#0D9488", accentColor: "#FACC15", themeBgTop: "#0F4C5C", themeBgBottom: "#062A33", waterColor: "#0E7490", centerButtonText: "投币唤锦鲤" },
    },
    {
      label: "绯红御池",
      swatch: "#E11D48",
      skin: { themePrimary: "#E11D48", accentColor: "#FDE68A", themeBgTop: "#4C0519", themeBgBottom: "#1F020B", waterColor: "#9F1239", centerButtonText: "祈福跃龙门" },
    },
    {
      label: "月夜琉璃",
      swatch: "#2563EB",
      skin: { themePrimary: "#2563EB", accentColor: "#FCD34D", themeBgTop: "#1E3A8A", themeBgBottom: "#091538", waterColor: "#1D4ED8", centerButtonText: "锦鲤送好礼" },
    },
  ],
  "candy-jar": [
    {
      label: "草莓甜心",
      swatch: "#EC4899",
      skin: { themePrimary: "#EC4899", accentColor: "#FDE047", themeBgTop: "#9D174D", themeBgBottom: "#3B0726", centerButtonText: "摇开糖果罐" },
    },
    {
      label: "晴空薄荷",
      swatch: "#06B6D4",
      skin: { themePrimary: "#06B6D4", accentColor: "#FBBF24", themeBgTop: "#0E7490", themeBgBottom: "#083344", centerButtonText: "开启马卡龙" },
    },
    {
      label: "香芋气泡",
      swatch: "#8B5CF6",
      skin: { themePrimary: "#8B5CF6", accentColor: "#FCD34D", themeBgTop: "#5B21B6", themeBgBottom: "#2E1065", centerButtonText: "摇出甜蜜礼" },
    },
  ],
  "tarot-oracle": [
    {
      label: "暗夜星辰",
      swatch: "#7C3AED",
      skin: { themePrimary: "#7C3AED", accentColor: "#FACC15", themeBgTop: "#2E1065", themeBgBottom: "#0B061D", foilColor: "#FACC15", centerButtonText: "抽取星运牌" },
    },
    {
      label: "深海预言",
      swatch: "#0284C7",
      skin: { themePrimary: "#0284C7", accentColor: "#FDE68A", themeBgTop: "#0C4A6E", themeBgBottom: "#061E31", foilColor: "#E0F2FE", centerButtonText: "翻开命运牌" },
    },
    {
      label: "绯月蔷薇",
      swatch: "#BE123C",
      skin: { themePrimary: "#BE123C", accentColor: "#FCD34D", themeBgTop: "#4C0519", themeBgBottom: "#1B030A", foilColor: "#FDE68A", centerButtonText: "占卜今日运" },
    },
  ],
  "magic-hat": [
    {
      label: "紫绒魔术",
      swatch: "#9333EA",
      skin: { themePrimary: "#9333EA", accentColor: "#FACC15", themeBgTop: "#3B0764", themeBgBottom: "#0F0728", centerButtonText: "挥棒变大奖" },
    },
    {
      label: "黑金剧场",
      swatch: "#D97706",
      skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#451A03", themeBgBottom: "#140801", centerButtonText: "开启魔术秀" },
    },
    {
      label: "幻蓝星光",
      swatch: "#2563EB",
      skin: { themePrimary: "#2563EB", accentColor: "#67E8F9", themeBgTop: "#1E1B4B", themeBgBottom: "#090D1F", centerButtonText: "礼帽送惊喜" },
    },
  ],
};
