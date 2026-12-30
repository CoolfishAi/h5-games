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
  "safe-vault": [
    { label: "黑金奢华", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FACC15", themeBgTop: "#292524", themeBgBottom: "#0C0A09", centerButtonText: "旋转开金库" } },
    { label: "曜石冰蓝", swatch: "#0284C7", skin: { themePrimary: "#0284C7", accentColor: "#7DD3FC", themeBgTop: "#0F172A", themeBgBottom: "#020617", centerButtonText: "解锁宝藏" } },
  ],
  "pinata-bash": [
    { label: "派对星光", swatch: "#F59E0B", skin: { themePrimary: "#F59E0B", accentColor: "#FDE047", themeBgTop: "#7E22CE", themeBgBottom: "#2E1065", centerButtonText: "挥棒砸彩罐" } },
    { label: "霓虹珊瑚", swatch: "#F43F5E", skin: { themePrimary: "#F43F5E", accentColor: "#22D3EE", themeBgTop: "#831843", themeBgBottom: "#1E1B4B", centerButtonText: "敲破赢大奖" } },
  ],
  "tea-pour": [
    { label: "焦糖波霸", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE68A", themeBgTop: "#7C2D12", themeBgBottom: "#2A0F05", centerButtonText: "摇茶抽免单" } },
    { label: "宇治抹茶", swatch: "#16A34A", skin: { themePrimary: "#16A34A", accentColor: "#FEF08A", themeBgTop: "#14532D", themeBgBottom: "#052E16", centerButtonText: "摇出好茶礼" } },
  ],
  "flower-bloom": [
    { label: "翡翠花房", swatch: "#0D9488", skin: { themePrimary: "#0D9488", accentColor: "#FDE047", themeBgTop: "#065F46", themeBgBottom: "#052E16", centerButtonText: "浇水绽好运" } },
    { label: "蔷薇晨露", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE68A", themeBgTop: "#831843", themeBgBottom: "#2E1065", centerButtonText: "唤醒幸运花" } },
  ],
  "lucky-envelope-wall": [
    { label: "御红金封", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#991B1B", themeBgBottom: "#3B0708", sealColor: "#FACC15", centerButtonText: "拆封锦鲤包" } },
    { label: "绯紫迎福", swatch: "#9333EA", skin: { themePrimary: "#9333EA", accentColor: "#FCD34D", themeBgTop: "#581C87", themeBgBottom: "#1E1B4B", sealColor: "#FCD34D", centerButtonText: "开启福运袋" } },
  ],
  "bubble-shooter": [
    { label: "霓虹水池", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#FDE047", themeBgTop: "#082F49", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "flappy-bird": [
    { label: "晴空飞翔", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FACC15", themeBgTop: "#065F46", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "bowling-strike": [
    { label: "霓虹球道", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#22D3EE", themeBgTop: "#0F172A", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "golf-putt": [
    { label: "翠绿果岭", swatch: "#16A34A", skin: { themePrimary: "#16A34A", accentColor: "#FACC15", themeBgTop: "#052E16", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "hamster-run": [
    { label: "阳光草坪", swatch: "#F59E0B", skin: { themePrimary: "#F59E0B", accentColor: "#FEF08A", themeBgTop: "#451A03", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "snake-feast": [
    { label: "复古街机", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FACC15", themeBgTop: "#022C22", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "duck-shoot": [
    { label: "夜市摊位", swatch: "#EAB308", skin: { themePrimary: "#EAB308", accentColor: "#FB7185", themeBgTop: "#0F172A", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "ice-hockey": [
    { label: "凛冬冰场", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#FDE047", themeBgTop: "#082F49", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "sushi-conveyor": [
    { label: "深夜食堂", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#290F06", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "rocket-dodge": [
    { label: "星际探险", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#38BDF8", themeBgTop: "#020617", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "simon-beats": [
    { label: "电音霓虹", swatch: "#8B5CF6", skin: { themePrimary: "#8B5CF6", accentColor: "#22D3EE", themeBgTop: "#0F172A", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "cup-shuffle": [
    { label: "魔术吧台", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#1C0A00", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "stop-watch": [
    { label: "精准卡点", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#FACC15", themeBgTop: "#020617", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "word-scramble": [
    { label: "书香雅集", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FDE68A", themeBgTop: "#2D0614", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "emoji-equation": [
    { label: "脑洞学院", swatch: "#2563EB", skin: { themePrimary: "#2563EB", accentColor: "#FDE047", themeBgTop: "#0B1120", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "water-sort": [
    { label: "炼金实验室", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#A78BFA", themeBgTop: "#0F172A", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "mines-sweep": [
    { label: "地心秘境", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FACC15", themeBgTop: "#022C22", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "tetris-drop": [
    { label: "复古电玩", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#22D3EE", themeBgTop: "#0F172A", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "trash-sort": [
    { label: "绿意家园", swatch: "#16A34A", skin: { themePrimary: "#16A34A", accentColor: "#FDE047", themeBgTop: "#052E16", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "flag-quiz": [
    { label: "环游世界", swatch: "#2563EB", skin: { themePrimary: "#2563EB", accentColor: "#FACC15", themeBgTop: "#0B1120", themeBgBottom: "#090D16" } },
    { label: "曜金主题", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
};
