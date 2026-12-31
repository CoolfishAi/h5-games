import {
  bindSkinCssVars,
  createSafeImage,
  type DomLotteryState,
} from "@h5-games/dom-kit";
import type {
  PropTapAnimPreset,
  PropTapLotterySkinConfig,
} from "./manifest.js";

export interface AnimPresetVisual {
  readonly animatingTransform: string;
  readonly defaultAlt: string;
  readonly defaultIdleHint: string;
  readonly defaultAnimatingHint: string;
  readonly imgAnimation?: string;
  readonly fxMode?: "amber" | "perfume" | "kite" | "river" | "jade";
}

export const ANIM_PRESET_TABLE: Readonly<
  Record<PropTapAnimPreset, AnimPresetVisual>
> = {
  shake: {
    animatingTransform: "scale(1.09) rotate(8deg)",
    defaultAlt: "糖果盲罐抽礼",
    defaultIdleHint: "摇晃盲罐 · 甜糖涌出即揭晓奖品",
    defaultAnimatingHint: "啵！满满甜蜜惊喜弹开",
  },
  fuse: {
    animatingTransform: "scale(1.12) rotate(-6deg)",
    defaultAlt: "新春点鞭炮",
    defaultIdleHint: "轻点引线 · 爆竹连响揭晓好礼",
    defaultAnimatingHint: "噼啪连响！新春福运爆开",
  },
  magic: {
    animatingTransform: "scale(1.1) translateY(-8px) rotate(-4deg)",
    defaultAlt: "魔法礼帽变奖",
    defaultIdleHint: "挥动魔术棒 · 丝绒礼帽变出大奖",
    defaultAnimatingHint: "星光闪耀！惊喜从礼帽飞出",
  },
  bloom: {
    animatingTransform: "scale(1.16) translateY(-6px)",
    defaultAlt: "浇水开好运花",
    defaultIdleHint: "轻触花苞浇水 · 花开即得专属礼",
    defaultAnimatingHint: "绽放啦！花瓣中藏着好礼",
  },
  bash: {
    animatingTransform: "scale(1.14) rotate(10deg)",
    defaultAlt: "派对皮纳塔",
    defaultIdleHint: "挥棒击打彩罐 · 彩纸飞舞赢好礼",
    defaultAnimatingHint: "砰！星光彩纸四溅开奖",
  },
  unlock: {
    animatingTransform: "scale(1.08) rotate(36deg)",
    defaultAlt: "金库密码开锁",
    defaultIdleHint: "旋转金库转盘 · 解锁重磅大奖",
    defaultAnimatingHint: "咔哒解锁！金库大门开启",
  },
  pour: {
    animatingTransform: "scale(1.1) rotate(-12deg)",
    defaultAlt: "摇茶兑盲杯",
    defaultIdleHint: "轻摇盲杯倾倒 · 奶盖揭晓免单礼",
    defaultAnimatingHint: "咕噜倒满！潮饮盲杯开奖",
  },
  crack: {
    animatingTransform: "scale(1.12) rotate(-8deg)",
    defaultAlt: "幸运饼干",
    defaultIdleHint: "轻掰幸运饼干 · 抽出鎏金福签",
    defaultAnimatingHint: "咔嚓！鎏金签文展开",
  },
  oyster: {
    animatingTransform: "scale(1.15) translateY(-6px)",
    defaultAlt: "深海开贝",
    defaultIdleHint: "轻启深海珠贝 · 珠光闪耀开礼",
    defaultAnimatingHint: "贝壳轻启！夜明珠流光显现",
  },
  vinyl: {
    animatingTransform: "scale(1.06) rotate(45deg)",
    defaultAlt: "黑胶点唱机",
    defaultIdleHint: "轻放唱针旋转 · 播报惊喜奖品",
    defaultAnimatingHint: "黑胶飞旋！幸运音轨开奖",
  },
  globe: {
    animatingTransform: "scale(1.1) rotate(10deg)",
    defaultAlt: "水晶雪球",
    defaultIdleHint: "摇动水晶雪球 · 金雪旋舞送礼",
    defaultAnimatingHint: "雪花漫舞！节日好礼浮现",
  },
  prism: {
    animatingTransform: "scale(1.18) rotate(8deg)",
    defaultAlt: "全息钻石水晶棱镜",
    defaultIdleHint: "发射极光束穿透棱镜 · 折射虹光开大奖",
    defaultAnimatingHint: "六色虹光折射全开 · 幻彩光谱解锁大奖...",
  },
  ribbon: {
    animatingTransform: "scale(1.08) translateY(-6px)",
    defaultAlt: "丝绒鎏金礼盒",
    defaultIdleHint: "轻拉鎏金缎带 · 打开尊享丝绒礼盒",
    defaultAnimatingHint: "缎带松开彩带纷飞 · 正在揭晓尊享好礼...",
  },
  pot: {
    animatingTransform: "scale(1.14) rotate(-7deg)",
    defaultAlt: "招财金灿聚宝盆",
    defaultIdleHint: "轻摇聚宝盆 · 金元宝满溢飞溅送厚礼",
    defaultAnimatingHint: "金元宝漫天飞溅 · 财源滚滚开奖中...",
  },
  seal: {
    animatingTransform: "scale(1.12) translateY(4px)",
    defaultAlt: "黄铜鎏金火漆印章",
    defaultIdleHint: "轻按黄铜印章 · 压印红蜡皇冠启封礼遇",
    defaultAnimatingHint: "红蜡压印成型 · 皇冠金辉启封典藏好礼...",
  },
  compass: {
    animatingTransform: "scale(1.08) rotate(180deg)",
    defaultAlt: "天宫星象黄铜罗盘",
    defaultIdleHint: "轻拨星辰磁针 · 定格十二星宫吉运",
    defaultAnimatingHint: "天宫星盘疾转中 · 锁定幸运星宫...",
  },
  lantern: {
    animatingTransform: "scale(1.11) translateY(-16px) rotate(3deg)",
    defaultAlt: "鎏金祈福天灯",
    defaultIdleHint: "轻点祈福天灯 · 放飞星夜揭晓好礼",
    defaultAnimatingHint: "天灯腾空升起 · 满载星辉祈愿开奖中...",
  },
  musicbox: {
    animatingTransform: "scale(1.09) rotate(24deg) translateY(-4px)",
    defaultAlt: "水晶发条八音盒",
    defaultIdleHint: "轻旋黄金发条 · 奏响水晶旋乐抽奖",
    defaultAnimatingHint: "清脆乐音流淌 · 水晶盒盖旋启开奖中...",
  },
  bottle: {
    animatingTransform: "scale(1.13) rotate(-14deg) translateY(-5px)",
    defaultAlt: "星海奇遇漂流瓶",
    defaultIdleHint: "轻拔软木瓶塞 · 拆阅星砂奇遇礼签",
    defaultAnimatingHint: "星砂漫出瓶口 · 蔚蓝奇遇礼笺展开中...",
  },
  drum: {
    animatingTransform: "scale(1.17) translateY(5px) rotate(-3deg)",
    defaultAlt: "国潮祥龙大鼓",
    defaultIdleHint: "挥槌击响祥龙鼓 · 鼓声震天赢重磅好礼",
    defaultAnimatingHint: "咚咚龙鼓雷鸣 · 金光四射揭晓好礼中...",
  },
  crane: {
    animatingTransform: "scale(1.14) translateY(-12px) rotate(-6deg)",
    defaultAlt: "金箔折纸千纸鹤",
    defaultIdleHint: "轻展金箔纸鹤 · 振翅拆开福运盲礼",
    defaultAnimatingHint: "金鹤展翅翱翔 · 福运折纸揭晓好礼中...",
  },
  amber: {
    animatingTransform: "scale(1.15) rotate(-5deg) translateY(-4px)",
    defaultAlt: "远古寻宝琥珀",
    defaultIdleHint: "轻敲远古金珀 · 裂纹绽光开宝礼",
    defaultAnimatingHint: "金珀裂纹流光震颤 · 远古秘宝显现中...",
    imgAnimation:
      "ptl-amber-shatter var(--ptl-duration, 1350ms) cubic-bezier(0.22,1,0.36,1) both",
    fxMode: "amber",
  },
  perfume: {
    animatingTransform: "scale(1.12) translateY(5px) rotate(-4deg)",
    defaultAlt: "星夜雾化香氛瓶",
    defaultIdleHint: "轻按星夜喷头 · 幽香雾漫揭好礼",
    defaultAnimatingHint: "星尘香雾喷涌弥漫 · 浪漫盲礼绽放中...",
    imgAnimation:
      "ptl-perfume-press var(--ptl-duration, 1350ms) cubic-bezier(0.22,1,0.36,1) both",
    fxMode: "perfume",
  },
  kite: {
    animatingTransform: "scale(1.13) translateY(-18px) rotate(9deg)",
    defaultAlt: "春日祈福纸鸢",
    defaultIdleHint: "轻牵春日纸鸢 · 乘风扶摇获福礼",
    defaultAnimatingHint: "纸鸢乘风扶摇直上 · 春风彩带送吉运...",
    imgAnimation: "ptl-kite-soar var(--ptl-duration, 1350ms) ease-in-out both",
    fxMode: "kite",
  },
  river: {
    animatingTransform: "scale(1.11) translateY(-8px) rotate(-3deg)",
    defaultAlt: "荷塘莲花河灯",
    defaultIdleHint: "轻点荷塘莲灯 · 烛影生辉许愿开礼",
    defaultAnimatingHint: "荷灯随波荡漾 · 暖烛金辉绽放好礼...",
    imgAnimation: "ptl-river-bob var(--ptl-duration, 1350ms) ease-in-out both",
    fxMode: "river",
  },
  jade: {
    animatingTransform: "scale(1.14) rotate(18deg) translateY(-6px)",
    defaultAlt: "御赐流光玉佩",
    defaultIdleHint: "轻触祥云玉佩 · 翠芒流转启福礼",
    defaultAnimatingHint: "翠玉流光御韵旋启 · 祥瑞金环降好礼...",
    imgAnimation:
      "ptl-jade-spin var(--ptl-duration, 1350ms) cubic-bezier(0.22,1,0.36,1) both",
    fxMode: "jade",
  },
};

const BESPOKE_KEYFRAMES_CSS = `
@keyframes ptl-amber-shatter {
  0% { transform: scale(1) rotate(0deg); filter: brightness(1); }
  18% { transform: scale(0.95) rotate(-6deg); filter: brightness(1.18) drop-shadow(0 0 14px var(--h5-accent-color, #FDE047)); }
  34% { transform: scale(1.08) rotate(7deg); filter: brightness(1.36) drop-shadow(0 0 22px var(--h5-accent-color, #FDE047)); }
  50% { transform: scale(1.01) rotate(-8deg); filter: brightness(1.28) drop-shadow(0 0 18px var(--h5-theme-primary, #D97706)); }
  68% { transform: scale(1.2) rotate(4deg) translateY(-6px); filter: brightness(1.52) drop-shadow(0 0 28px var(--h5-accent-color, #FDE047)); }
  100% { transform: scale(1.15) rotate(-5deg) translateY(-4px); filter: brightness(1.24) drop-shadow(0 0 20px var(--h5-accent-color, #FDE047)); }
}
@keyframes ptl-amber-fissure {
  0% { opacity: 0.15; transform: scale(0.68) rotate(0deg); }
  45% { opacity: 0.95; transform: scale(1.18) rotate(22deg); }
  72% { opacity: 1; transform: scale(1.32) rotate(-12deg); }
  100% { opacity: 0.72; transform: scale(1.22) rotate(8deg); }
}
@keyframes ptl-amber-shard {
  0% { opacity: 0; transform: translate(0, 0) scale(0.35) rotate(45deg); }
  22% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--ptl-dx, 48px), var(--ptl-dy, -48px)) scale(1.15) rotate(135deg); }
}
@keyframes ptl-perfume-press {
  0% { transform: scale(1) translateY(0) rotate(0deg); filter: brightness(1); }
  22% { transform: scale(0.96, 1.03) translateY(10px) rotate(-2deg); filter: brightness(1.12); }
  46% { transform: scale(1.08, 0.98) translateY(-4px) rotate(3deg); filter: brightness(1.34) drop-shadow(0 0 22px var(--h5-accent-color, #F9A8D4)); }
  74% { transform: scale(1.14) translateY(2px) rotate(-5deg); filter: brightness(1.26) drop-shadow(0 0 26px var(--h5-theme-primary, #9333EA)); }
  100% { transform: scale(1.12) translateY(5px) rotate(-4deg); filter: brightness(1.18) drop-shadow(0 0 18px var(--h5-accent-color, #F9A8D4)); }
}
@keyframes ptl-perfume-plume {
  0% { opacity: 0; transform: translateY(18px) scale(0.45); }
  30% { opacity: 0.92; transform: translateY(-16px) scale(1.08); }
  70% { opacity: 0.84; transform: translateY(-30px) scale(1.34); }
  100% { opacity: 0.48; transform: translateY(-36px) scale(1.42); }
}
@keyframes ptl-perfume-mist {
  0% { opacity: 0; transform: translate(0, 12px) scale(0.4); }
  28% { opacity: 0.95; }
  100% { opacity: 0; transform: translate(var(--ptl-dx, 32px), var(--ptl-dy, -88px)) scale(1.65); }
}
@keyframes ptl-kite-soar {
  0% { transform: scale(1) translateY(0) rotate(0deg); }
  20% { transform: scale(0.97) translateY(7px) rotate(-7deg); }
  48% { transform: scale(1.1) translateY(-14px) rotate(11deg); filter: drop-shadow(0 12px 18px var(--h5-accent-color, #FDE047)); }
  74% { transform: scale(1.14) translateY(-22px) rotate(-4deg); }
  100% { transform: scale(1.13) translateY(-18px) rotate(9deg); filter: drop-shadow(0 10px 18px var(--h5-accent-color, #FDE047)); }
}
@keyframes ptl-kite-breeze {
  0% { opacity: 0; transform: translate(-24px, 18px) scale(0.75) rotate(-18deg); }
  42% { opacity: 0.92; transform: translate(4px, -10px) scale(1.15) rotate(-6deg); }
  100% { opacity: 0.56; transform: translate(18px, -24px) scale(1.26) rotate(4deg); }
}
@keyframes ptl-kite-ribbon {
  0% { opacity: 0; transform: translate(-18px, 16px) scaleX(0.6) rotate(-16deg); }
  30% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--ptl-dx, 64px), var(--ptl-dy, -68px)) scaleX(1.3) rotate(12deg); }
}
@keyframes ptl-river-bob {
  0% { transform: scale(1) translateY(0) rotate(0deg); filter: brightness(1); }
  28% { transform: scale(1.06) translateY(-9px) rotate(3deg); filter: brightness(1.22) drop-shadow(0 0 18px var(--h5-accent-color, #FDE047)); }
  58% { transform: scale(1.09) translateY(-3px) rotate(-4deg); filter: brightness(1.34) drop-shadow(0 0 24px var(--h5-accent-color, #FDE047)); }
  82% { transform: scale(1.12) translateY(-11px) rotate(2deg); filter: brightness(1.38) drop-shadow(0 0 26px var(--h5-theme-primary, #EC4899)); }
  100% { transform: scale(1.11) translateY(-8px) rotate(-3deg); filter: brightness(1.24) drop-shadow(0 0 20px var(--h5-accent-color, #FDE047)); }
}
@keyframes ptl-river-ripple {
  0% { opacity: 0.2; transform: translateY(28px) scale(0.55, 0.28); }
  55% { opacity: 0.92; transform: translateY(34px) scale(1.26, 0.48); }
  100% { opacity: 0.42; transform: translateY(36px) scale(1.42, 0.54); }
}
@keyframes ptl-river-candle {
  0% { opacity: 0; transform: translate(0, 10px) scale(0.45); }
  32% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--ptl-dx, 26px), var(--ptl-dy, -78px)) scale(1.15); }
}
@keyframes ptl-jade-spin {
  0% { transform: scale(1) rotate(0deg) translateY(0); filter: brightness(1); }
  30% { transform: scale(1.08) rotate(120deg) translateY(-5px); filter: brightness(1.26) drop-shadow(0 0 22px var(--h5-accent-color, #FACC15)); }
  66% { transform: scale(1.17) rotate(340deg) translateY(-9px); filter: brightness(1.44) drop-shadow(0 0 28px var(--h5-accent-color, #FACC15)); }
  100% { transform: scale(1.14) rotate(378deg) translateY(-6px); filter: brightness(1.26) drop-shadow(0 0 20px var(--h5-accent-color, #FACC15)); }
}
@keyframes ptl-jade-aura {
  0% { opacity: 0.2; transform: scale(0.72) rotate(0deg); }
  50% { opacity: 1; transform: scale(1.18) rotate(180deg); }
  100% { opacity: 0.78; transform: scale(1.24) rotate(360deg); }
}
@keyframes ptl-jade-spark {
  0% { opacity: 0; transform: translate(0, 0) scale(0.3) rotate(0deg); }
  30% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--ptl-dx, 56px), var(--ptl-dy, -56px)) scale(1.25) rotate(180deg); }
}
`;

interface ParticleVector {
  readonly dx: string;
  readonly dy: string;
  readonly delayMs: number;
  readonly size: number;
  readonly usePrimary: boolean;
}

const FX_PARTICLES: Readonly<
  Record<
    NonNullable<AnimPresetVisual["fxMode"]>,
    readonly ParticleVector[]
  >
> = {
  amber: [
    { dx: "-68px", dy: "-52px", delayMs: 60, size: 10, usePrimary: false },
    { dx: "72px", dy: "-48px", delayMs: 110, size: 9, usePrimary: true },
    { dx: "-78px", dy: "20px", delayMs: 160, size: 8, usePrimary: true },
    { dx: "76px", dy: "26px", delayMs: 90, size: 10, usePrimary: false },
    { dx: "-22px", dy: "-80px", delayMs: 140, size: 7, usePrimary: false },
    { dx: "30px", dy: "64px", delayMs: 190, size: 8, usePrimary: false },
  ],
  perfume: [
    { dx: "-44px", dy: "-88px", delayMs: 40, size: 12, usePrimary: false },
    { dx: "-14px", dy: "-102px", delayMs: 110, size: 14, usePrimary: true },
    { dx: "18px", dy: "-98px", delayMs: 80, size: 12, usePrimary: false },
    { dx: "48px", dy: "-82px", delayMs: 150, size: 11, usePrimary: true },
    { dx: "-28px", dy: "-74px", delayMs: 200, size: 9, usePrimary: false },
    { dx: "34px", dy: "-72px", delayMs: 230, size: 10, usePrimary: false },
  ],
  kite: [
    { dx: "68px", dy: "-74px", delayMs: 50, size: 16, usePrimary: false },
    { dx: "-64px", dy: "-62px", delayMs: 120, size: 14, usePrimary: true },
    { dx: "82px", dy: "-28px", delayMs: 90, size: 15, usePrimary: true },
    { dx: "-52px", dy: "-86px", delayMs: 170, size: 12, usePrimary: false },
    { dx: "44px", dy: "-94px", delayMs: 210, size: 14, usePrimary: false },
    { dx: "-74px", dy: "-14px", delayMs: 150, size: 13, usePrimary: true },
  ],
  river: [
    { dx: "-42px", dy: "-78px", delayMs: 70, size: 8, usePrimary: false },
    { dx: "38px", dy: "-86px", delayMs: 140, size: 9, usePrimary: false },
    { dx: "-18px", dy: "-96px", delayMs: 210, size: 7, usePrimary: true },
    { dx: "16px", dy: "-82px", delayMs: 110, size: 8, usePrimary: false },
    { dx: "-56px", dy: "-58px", delayMs: 180, size: 7, usePrimary: true },
    { dx: "54px", dy: "-62px", delayMs: 240, size: 8, usePrimary: false },
  ],
  jade: [
    { dx: "0px", dy: "-84px", delayMs: 40, size: 11, usePrimary: false },
    { dx: "74px", dy: "-42px", delayMs: 90, size: 10, usePrimary: true },
    { dx: "74px", dy: "42px", delayMs: 140, size: 11, usePrimary: false },
    { dx: "0px", dy: "80px", delayMs: 190, size: 10, usePrimary: true },
    { dx: "-74px", dy: "42px", delayMs: 120, size: 11, usePrimary: false },
    { dx: "-74px", dy: "-42px", delayMs: 170, size: 10, usePrimary: true },
  ],
};

interface BespokeFxRig {
  readonly aura: HTMLElement;
  readonly particles: readonly {
    readonly el: HTMLElement;
    readonly vec: ParticleVector;
  }[];
  readonly mode: NonNullable<AnimPresetVisual["fxMode"]>;
}

function buildBespokeFxRig(
  doc: Document,
  mode: NonNullable<AnimPresetVisual["fxMode"]>,
  stageBtn: HTMLElement,
): BespokeFxRig {
  const aura = doc.createElement("div");
  aura.setAttribute("data-fx-ring", mode);
  aura.setAttribute("aria-hidden", "true");
  aura.style.cssText =
    "position:absolute;width:208px;height:208px;border-radius:999px;pointer-events:none;opacity:0;transition:opacity 0.3s ease;";
  stageBtn.appendChild(aura);

  const layer = doc.createElement("div");
  layer.setAttribute("data-fx-layer", mode);
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText =
    "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;overflow:visible;";
  stageBtn.appendChild(layer);

  const particles = FX_PARTICLES[mode].map((vec, index) => {
    const el = doc.createElement("span");
    el.setAttribute("data-fx-particle", String(index));
    const shapeCss =
      mode === "kite"
        ? `width:${vec.size}px;height:4px;border-radius:999px;`
        : mode === "amber"
          ? `width:${vec.size}px;height:${vec.size}px;border-radius:2px;`
          : mode === "jade"
            ? `width:${vec.size}px;height:${vec.size}px;border-radius:2px;clip-path:polygon(50% 0%,65% 35%,100% 50%,65% 65%,50% 100%,35% 65%,0% 50%,35% 35%);`
            : `width:${vec.size}px;height:${vec.size}px;border-radius:999px;`;
    el.style.cssText = `position:absolute;${shapeCss}opacity:0;pointer-events:none;`;
    el.style.setProperty("--ptl-dx", vec.dx);
    el.style.setProperty("--ptl-dy", vec.dy);
    layer.appendChild(el);
    return { el, vec };
  });

  return { aura, particles, mode };
}

function syncBespokeFxRig(
  rig: BespokeFxRig,
  state: DomLotteryState,
  skin: PropTapLotterySkinConfig,
): void {
  const { aura, particles, mode } = rig;
  if (mode === "amber") {
    aura.style.background = `conic-gradient(from 15deg, ${skin.accentColor}00 0deg, ${skin.accentColor}88 22deg, ${skin.themePrimary}00 48deg, ${skin.accentColor}77 125deg, ${skin.themePrimary}00 155deg, ${skin.accentColor}88 240deg, ${skin.themePrimary}00 280deg, ${skin.accentColor}66 330deg, ${skin.accentColor}00 360deg)`;
    aura.style.border = `2px solid ${skin.accentColor}aa`;
    aura.style.boxShadow = `0 0 28px ${skin.themePrimary}99`;
  } else if (mode === "perfume") {
    aura.style.background = `radial-gradient(ellipse at 50% 62%, ${skin.accentColor}99 0%, ${skin.themePrimary}55 44%, rgba(0,0,0,0) 74%)`;
    aura.style.border = `1px solid ${skin.accentColor}55`;
    aura.style.boxShadow = `0 -14px 32px ${skin.accentColor}66`;
  } else if (mode === "kite") {
    aura.style.background = `radial-gradient(circle at 50% 50%, ${skin.accentColor}38 0%, rgba(0,0,0,0) 68%)`;
    aura.style.border = `2px dashed ${skin.accentColor}aa`;
    aura.style.boxShadow = `0 0 24px ${skin.themePrimary}66`;
  } else if (mode === "river") {
    aura.style.background = `radial-gradient(circle at 50% 50%, ${skin.accentColor}66 0%, ${skin.themePrimary}33 48%, rgba(0,0,0,0) 74%)`;
    aura.style.border = `2px solid ${skin.accentColor}99`;
    aura.style.boxShadow = `0 0 22px ${skin.accentColor}88, inset 0 0 18px ${skin.themePrimary}66`;
  } else {
    aura.style.background = `conic-gradient(from 0deg, ${skin.accentColor}55 0deg, rgba(0,0,0,0) 60deg, ${skin.themePrimary}66 120deg, rgba(0,0,0,0) 180deg, ${skin.accentColor}55 240deg, rgba(0,0,0,0) 300deg, ${skin.accentColor}55 360deg)`;
    aura.style.border = `2.5px double ${skin.accentColor}cc`;
    aura.style.boxShadow = `0 0 30px ${skin.themePrimary}99`;
  }

  for (const { el, vec } of particles) {
    const color = vec.usePrimary ? skin.themePrimary : skin.accentColor;
    el.style.background = color;
    el.style.boxShadow = `0 0 10px ${color}`;
  }

  if (state.kind === "animating") {
    const auraKey =
      mode === "amber"
        ? "ptl-amber-fissure"
        : mode === "perfume"
          ? "ptl-perfume-plume"
          : mode === "kite"
            ? "ptl-kite-breeze"
            : mode === "river"
              ? "ptl-river-ripple"
              : "ptl-jade-aura";
    const particleKey =
      mode === "amber"
        ? "ptl-amber-shard"
        : mode === "perfume"
          ? "ptl-perfume-mist"
          : mode === "kite"
            ? "ptl-kite-ribbon"
            : mode === "river"
              ? "ptl-river-candle"
              : "ptl-jade-spark";
    aura.style.opacity = "1";
    aura.style.animation = `${auraKey} var(--ptl-duration, 1350ms) ease-out both`;
    for (const { el, vec } of particles) {
      el.style.opacity = "1";
      el.style.animation = `${particleKey} calc(var(--ptl-duration, 1350ms) * 0.85) ease-out ${vec.delayMs}ms both`;
    }
  } else if (state.kind === "revealed") {
    aura.style.opacity = "0.55";
    aura.style.animation = "";
    for (const { el } of particles) {
      el.style.opacity = "0";
      el.style.animation = "";
    }
  } else {
    aura.style.opacity = "0";
    aura.style.animation = "";
    for (const { el } of particles) {
      el.style.opacity = "0";
      el.style.animation = "";
    }
  }
}

export interface PropTapViewOptions {
  readonly container: HTMLElement;
  readonly animPreset: PropTapAnimPreset;
  readonly durationMs: number;
  readonly propAlt?: string;
  readonly idleHint?: string;
  readonly animatingHint?: string;
  readonly onTrigger: () => void;
}

export interface PropTapViewHandle {
  sync(state: DomLotteryState, skin: PropTapLotterySkinConfig): void;
  destroy(): void;
}

export function createPropTapView(
  options: PropTapViewOptions,
): PropTapViewHandle {
  const { container, animPreset, durationMs, onTrigger } = options;
  const doc = container.ownerDocument;
  const presetVisual = ANIM_PRESET_TABLE[animPreset];
  const propAlt = options.propAlt ?? presetVisual.defaultAlt;
  const idleHint = options.idleHint ?? presetVisual.defaultIdleHint;
  const animatingHint =
    options.animatingHint ?? presetVisual.defaultAnimatingHint;

  const root = doc.createElement("div");
  root.setAttribute("data-anim-preset", animPreset);
  root.setAttribute("data-phase", "idle");
  root.style.cssText =
    "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;user-select:none;";
  root.style.setProperty("--ptl-duration", `${durationMs}ms`);

  if (presetVisual.fxMode) {
    const styleEl = doc.createElement("style");
    styleEl.textContent = BESPOKE_KEYFRAMES_CSS;
    root.appendChild(styleEl);
  }

  const stageBtn = doc.createElement("button");
  stageBtn.type = "button";
  stageBtn.style.cssText =
    "position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:240px;height:260px;border:none;background:transparent;cursor:pointer;padding:0;";

  const glow = doc.createElement("div");
  glow.setAttribute("aria-hidden", "true");
  glow.style.cssText =
    "position:absolute;width:200px;height:200px;border-radius:999px;pointer-events:none;transition:transform 0.4s ease,opacity 0.4s ease;";
  stageBtn.appendChild(glow);

  const fxRig = presetVisual.fxMode
    ? buildBespokeFxRig(doc, presetVisual.fxMode, stageBtn)
    : null;

  const safeImg = createSafeImage(doc, {
    alt: propAlt,
    fallbackText: propAlt,
    imgStyle:
      "position:relative;width:196px;height:196px;object-fit:contain;transition:transform 0.36s cubic-bezier(0.22,1,0.36,1);",
    fallbackStyle:
      "position:relative;display:none;align-items:center;justify-content:center;width:144px;height:144px;border-radius:28px;font-weight:900;font-size:18px;color:#fffbeb;border:3px solid #facc15;",
  });
  stageBtn.appendChild(safeImg.img);
  stageBtn.appendChild(safeImg.fallback);

  const hint = doc.createElement("div");
  hint.style.cssText =
    "position:relative;padding:6px 14px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;";
  stageBtn.appendChild(hint);

  stageBtn.addEventListener("click", onTrigger);

  root.appendChild(stageBtn);
  container.textContent = "";
  container.appendChild(root);

  return {
    sync(state: DomLotteryState, currentSkin: PropTapLotterySkinConfig): void {
      root.setAttribute("data-phase", state.kind);
      bindSkinCssVars(root, {
        themePrimary: currentSkin.themePrimary,
        accentColor: currentSkin.accentColor,
        themeBgTop: currentSkin.themeBgTop,
        themeBgBottom: currentSkin.themeBgBottom,
      });
      stageBtn.setAttribute("aria-label", currentSkin.centerButtonText);
      glow.style.background = `radial-gradient(circle, ${currentSkin.accentColor}66 0%, rgba(0,0,0,0) 70%)`;
      safeImg.setFallbackStyle({
        background: currentSkin.themePrimary,
        borderColor: currentSkin.accentColor,
      });
      safeImg.setSrc(currentSkin.propImage);
      hint.style.background = `${currentSkin.themeBgBottom}cc`;
      hint.style.border = `1px solid ${currentSkin.accentColor}99`;
      hint.style.color = currentSkin.accentColor;

      if (fxRig) {
        syncBespokeFxRig(fxRig, state, currentSkin);
      }

      if (state.kind === "animating") {
        safeImg.img.style.transform = presetVisual.animatingTransform;
        safeImg.img.style.animation = presetVisual.imgAnimation ?? "";
        glow.style.transform = "scale(1.28)";
        hint.textContent = animatingHint;
      } else if (state.kind === "revealed") {
        safeImg.img.style.animation = "";
        safeImg.img.style.transform = "scale(1.06)";
        glow.style.transform = "scale(1.18)";
        hint.textContent =
          state.outcome.kind === "win" ? "恭喜中奖 · 正在开启礼单" : idleHint;
      } else if (state.kind === "requesting") {
        safeImg.img.style.animation = "";
        safeImg.img.style.transform = "scale(0.95)";
        glow.style.transform = "scale(1.05)";
        hint.textContent = "正在开启好运...";
      } else {
        safeImg.img.style.animation = "";
        safeImg.img.style.transform = "scale(1)";
        glow.style.transform = "scale(1)";
        hint.textContent = idleHint;
      }
    },
    destroy(): void {
      safeImg.destroy();
      if (root.parentElement === container) {
        container.removeChild(root);
      }
    },
  };
}
