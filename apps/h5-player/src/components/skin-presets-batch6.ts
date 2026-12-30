export interface Batch6SkinPreset {
  readonly label: string;
  readonly swatch: string;
  readonly skin: Readonly<Record<string, string>>;
}

/**
 * Batch 6 (Games 81–100) live Workbench skin presets sidecar.
 */
export const BATCH6_ENGINE_PRESETS: Readonly<
  Record<string, readonly Batch6SkinPreset[]>
> = {
  // Wave 13 (81–85 · Lottery)
  "fortune-cookie": [
    {
      label: "鎏金朱红",
      swatch: "#D97706",
      skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#270A04", centerButtonText: "掰开幸运饼干" },
    },
    {
      label: "新春锦鲤",
      swatch: "#DC2626",
      skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#240707", centerButtonText: "拆开福运金签" },
    },
    {
      label: "焦糖奶咖",
      swatch: "#B45309",
      skin: { themePrimary: "#B45309", accentColor: "#FEF08A", themeBgTop: "#451A03", themeBgBottom: "#170902", centerButtonText: "轻掰赢好礼" },
    },
  ],
  "capsule-vending": [
    {
      label: "赛博霓虹",
      swatch: "#EC4899",
      skin: { themePrimary: "#EC4899", accentColor: "#22D3EE", themeBgTop: "#31105E", themeBgBottom: "#0B0822", centerButtonText: "立即出货拆盒" },
    },
    {
      label: "星曜蓝金",
      swatch: "#2563EB",
      skin: { themePrimary: "#2563EB", accentColor: "#FACC15", themeBgTop: "#1E1B4B", themeBgBottom: "#090D1F", centerButtonText: "解锁限定盲盒" },
    },
    {
      label: "薄荷电玩",
      swatch: "#06B6D4",
      skin: { themePrimary: "#06B6D4", accentColor: "#FDE047", themeBgTop: "#0E4D64", themeBgBottom: "#061D2B", centerButtonText: "掉落潮玩礼盒" },
    },
  ],
  "pearl-oyster": [
    {
      label: "深海琉璃",
      swatch: "#0EA5E9",
      skin: { themePrimary: "#0EA5E9", accentColor: "#FDE68A", themeBgTop: "#0E4D64", themeBgBottom: "#061E2B", centerButtonText: "轻启幸运珠贝" },
    },
    {
      label: "珊瑚蜜桃",
      swatch: "#F43F5E",
      skin: { themePrimary: "#F43F5E", accentColor: "#FEF08A", themeBgTop: "#881337", themeBgBottom: "#250614", centerButtonText: "开启夜明珠礼" },
    },
    {
      label: "秘境紫海",
      swatch: "#7C3AED",
      skin: { themePrimary: "#7C3AED", accentColor: "#67E8F9", themeBgTop: "#3B0764", themeBgBottom: "#0E0726", centerButtonText: "探秘深海好礼" },
    },
  ],
  "vinyl-spin": [
    {
      label: "霓虹紫金",
      swatch: "#9333EA",
      skin: { themePrimary: "#9333EA", accentColor: "#FACC15", themeBgTop: "#3B0764", themeBgBottom: "#0F0728", centerButtonText: "落针旋转开奖" },
    },
    {
      label: "黑金爵士",
      swatch: "#D97706",
      skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#292524", themeBgBottom: "#0C0A09", centerButtonText: "点播好运金曲" },
    },
    {
      label: "电音魅红",
      swatch: "#E11D48",
      skin: { themePrimary: "#E11D48", accentColor: "#22D3EE", themeBgTop: "#4C0519", themeBgBottom: "#140414", centerButtonText: "转动惊喜音轨" },
    },
  ],
  "snow-globe": [
    {
      label: "极光星蓝",
      swatch: "#2563EB",
      skin: { themePrimary: "#2563EB", accentColor: "#FEF08A", themeBgTop: "#1E3A8A", themeBgBottom: "#091332", centerButtonText: "摇动水晶雪球" },
    },
    {
      label: "冬日绯红",
      swatch: "#DC2626",
      skin: { themePrimary: "#DC2626", accentColor: "#FDE047", themeBgTop: "#7F1D1D", themeBgBottom: "#1F070A", centerButtonText: "飘雪送节日礼" },
    },
    {
      label: "幻紫星雪",
      swatch: "#7C3AED",
      skin: { themePrimary: "#7C3AED", accentColor: "#67E8F9", themeBgTop: "#3B0764", themeBgBottom: "#0F0728", centerButtonText: "点亮童话雪球" },
    },
  ],
  // Wave 14 (86–90 · Canvas 2D Arcade)
  "billiards-shot": [
    { label: "翡翠霓虹", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#22D3EE", themeBgTop: "#064E3B", themeBgBottom: "#07151C" } },
    { label: "尊享黑金", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#292524", themeBgBottom: "#0C0A09" } },
  ],
  "skateboard-jump": [
    { label: "落日街区", swatch: "#F97316", skin: { themePrimary: "#F97316", accentColor: "#FACC15", themeBgTop: "#4C1D95", themeBgBottom: "#0F172A" } },
    { label: "赛博极光", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#F472B6", themeBgTop: "#1E1B4B", themeBgBottom: "#020617" } },
  ],
  "pingpong-rally": [
    { label: "竞技蓝红", swatch: "#EF4444", skin: { themePrimary: "#EF4444", accentColor: "#FDE047", themeBgTop: "#1E3A8A", themeBgBottom: "#091538" } },
    { label: "荧光翡翠", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#22D3EE", themeBgTop: "#064E3B", themeBgBottom: "#041A18" } },
  ],
  "melon-merge": [
    { label: "盛夏果园", swatch: "#16A34A", skin: { themePrimary: "#16A34A", accentColor: "#FACC15", themeBgTop: "#92400E", themeBgBottom: "#3B1A06" } },
    { label: "蜜桃甜夏", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE047", themeBgTop: "#831843", themeBgBottom: "#2E091A" } },
  ],
  "baseball-homerun": [
    { label: "夜场满贯", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#065F46", themeBgBottom: "#071625" } },
    { label: "炽焰全垒", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#140808" } },
  ],
  // Wave 15 (91–95 · F&B & Rhythm)
  "burger-stack": [
    { label: "美式炙烤", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FACC15", themeBgTop: "#7C2D12", themeBgBottom: "#240C04" } },
    { label: "芝士金屋", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#78350F", themeBgBottom: "#1C0D04" } },
  ],
  "coffee-latte": [
    { label: "焦糖拿铁", swatch: "#B45309", skin: { themePrimary: "#B45309", accentColor: "#FDE68A", themeBgTop: "#451A03", themeBgBottom: "#180B04" } },
    { label: "翡翠抹茶", swatch: "#059669", skin: { themePrimary: "#059669", accentColor: "#FEF08A", themeBgTop: "#064E3B", themeBgBottom: "#051F19" } },
  ],
  "pizza-slice": [
    { label: "意式窑烤", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#240905" } },
    { label: "罗勒芝士", swatch: "#16A34A", skin: { themePrimary: "#16A34A", accentColor: "#FDE047", themeBgTop: "#14532D", themeBgBottom: "#081C0E" } },
  ],
  "rhythm-drum": [
    { label: "盛世朱红", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#1E0810" } },
    { label: "电音紫鼓", swatch: "#7C3AED", skin: { themePrimary: "#7C3AED", accentColor: "#22D3EE", themeBgTop: "#3B0764", themeBgBottom: "#0F0728" } },
  ],
  "cat-cafe": [
    { label: "草莓猫咖", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE047", themeBgTop: "#831843", themeBgBottom: "#2B0A22" } },
    { label: "暖阳奶猫", swatch: "#F59E0B", skin: { themePrimary: "#F59E0B", accentColor: "#FEF08A", themeBgTop: "#78350F", themeBgBottom: "#241005" } },
  ],
  // Wave 16 (96–100 · Puzzle & Strategy)
  "sudoku-mini": [
    { label: "脑力蓝金", swatch: "#3B82F6", skin: { themePrimary: "#3B82F6", accentColor: "#FACC15", themeBgTop: "#1E3A8A", themeBgBottom: "#0B1120" } },
    { label: "翡翠学堂", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FDE047", themeBgTop: "#064E3B", themeBgBottom: "#051E18" } },
  ],
  "nonogram-pic": [
    { label: "像素星紫", swatch: "#8B5CF6", skin: { themePrimary: "#8B5CF6", accentColor: "#38BDF8", themeBgTop: "#3B0764", themeBgBottom: "#0F0728" } },
    { label: "霓虹珊瑚", swatch: "#F43F5E", skin: { themePrimary: "#F43F5E", accentColor: "#FDE047", themeBgTop: "#881337", themeBgBottom: "#1C0612" } },
  ],
  "maze-runner": [
    { label: "赛博青粉", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#F472B6", themeBgTop: "#083344", themeBgBottom: "#020617" } },
    { label: "黄金地牢", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#451A03", themeBgBottom: "#140A02" } },
  ],
  "pipe-connect": [
    { label: "未来电蓝", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#FDE047", themeBgTop: "#0C4A6E", themeBgBottom: "#020617" } },
    { label: "翡翠能量", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#67E8F9", themeBgTop: "#064E3B", themeBgBottom: "#021814" } },
  ],
  "color-flood": [
    { label: "百款紫金", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FACC15", themeBgTop: "#4C1D95", themeBgBottom: "#0F172A" } },
    { label: "海洋宝石", swatch: "#0284C7", skin: { themePrimary: "#0284C7", accentColor: "#FDE047", themeBgTop: "#0C4A6E", themeBgBottom: "#07182B" } },
  ],
};
