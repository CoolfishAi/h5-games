import type { SnowGlobePhaseState } from "./controller.js";
import type { SnowGlobeSkinConfig } from "./manifest.js";

export interface SnowGlobeViewHandle {
  readonly root: HTMLDivElement;
  sync(state: SnowGlobePhaseState, skin: SnowGlobeSkinConfig): void;
  destroy(): void;
}

const VIEW_STYLES = `
@keyframes sg2Shake {
  0%, 100% { transform: rotate(0deg) scale(1.04); }
  20% { transform: rotate(-10deg) translateX(-5px) scale(1.07); }
  45% { transform: rotate(10deg) translateX(5px) scale(1.08); }
  70% { transform: rotate(-7deg) translateX(-3px) scale(1.06); }
  88% { transform: rotate(5deg) translateX(2px) scale(1.05); }
}
@keyframes sg2SnowDrift {
  0% { transform: translate(0px, -16px) rotate(0deg); opacity: 0; }
  20% { opacity: 0.85; }
  80% { opacity: 0.75; }
  100% { transform: translate(12px, 98px) rotate(180deg); opacity: 0; }
}
@keyframes sg2SnowSwirl {
  0% { transform: rotate(0deg) translateX(18px) scale(0.75); opacity: 0.35; }
  50% { transform: rotate(180deg) translateX(34px) scale(1.22); opacity: 1; }
  100% { transform: rotate(360deg) translateX(18px) scale(0.75); opacity: 0.35; }
}
@keyframes sg2Shimmer {
  0%, 100% { opacity: 0.45; transform: scale(0.96); }
  50% { opacity: 0.95; transform: scale(1.1); }
}
.sg2-globe-shake { animation: sg2Shake 0.56s ease-in-out infinite; }
.sg2-flake-idle { animation: sg2SnowDrift 3.4s linear infinite; }
.sg2-flake-swirl { animation: sg2SnowSwirl 1.1s linear infinite; }
.sg2-dome-shimmer { animation: sg2Shimmer 0.9s ease-in-out infinite; }
`;

const SNOWFLAKES: readonly {
  readonly glyph: string;
  readonly left: string;
  readonly top: string;
  readonly size: number;
  readonly delay: string;
}[] = [
  { glyph: "✦", left: "22%", top: "18%", size: 12, delay: "0s" },
  { glyph: "❄", left: "54%", top: "12%", size: 13, delay: "0.25s" },
  { glyph: "✦", left: "74%", top: "24%", size: 10, delay: "0.5s" },
  { glyph: "❄", left: "34%", top: "36%", size: 11, delay: "0.15s" },
  { glyph: "✦", left: "64%", top: "40%", size: 14, delay: "0.4s" },
  { glyph: "❄", left: "18%", top: "52%", size: 10, delay: "0.7s" },
  { glyph: "✦", left: "48%", top: "46%", size: 12, delay: "0.1s" },
  { glyph: "❄", left: "78%", top: "50%", size: 11, delay: "0.6s" },
  { glyph: "✦", left: "28%", top: "64%", size: 9, delay: "0.35s" },
  { glyph: "❄", left: "58%", top: "62%", size: 12, delay: "0.8s" },
  { glyph: "✦", left: "42%", top: "24%", size: 9, delay: "0.95s" },
  { glyph: "✦", left: "68%", top: "30%", size: 10, delay: "0.2s" },
];

export function createSnowGlobeView(
  container: HTMLElement,
  onTrigger: (index?: number) => void,
): SnowGlobeViewHandle {
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.style.cssText =
    "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;user-select:none;";

  const styleEl = doc.createElement("style");
  styleEl.textContent = VIEW_STYLES;
  root.appendChild(styleEl);

  const stageBtn = doc.createElement("button");
  stageBtn.type = "button";
  stageBtn.setAttribute("aria-label", "摇动梦幻水晶雪球");
  stageBtn.style.cssText =
    "position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;width:270px;height:276px;border:none;background:transparent;cursor:pointer;padding:0;";

  const glow = doc.createElement("div");
  glow.style.cssText =
    "position:absolute;top:16px;width:214px;height:214px;border-radius:999px;pointer-events:none;transition:transform 0.45s ease,opacity 0.45s ease;";
  stageBtn.appendChild(glow);

  const globeWrap = doc.createElement("div");
  globeWrap.style.cssText =
    "position:relative;z-index:2;width:206px;height:206px;display:flex;align-items:center;justify-content:center;transform-origin:50% 82%;transition:transform 0.4s cubic-bezier(0.22,1,0.36,1);";
  stageBtn.appendChild(globeWrap);

  const propImg = doc.createElement("img");
  propImg.alt = "梦幻水晶雪球";
  propImg.draggable = false;
  propImg.style.cssText =
    "position:relative;z-index:2;width:200px;height:200px;object-fit:contain;filter:drop-shadow(0 12px 24px rgba(9,19,50,0.75));";

  const fallbackBadge = doc.createElement("div");
  fallbackBadge.style.cssText =
    "position:relative;z-index:2;display:none;align-items:center;justify-content:center;width:154px;height:154px;border-radius:999px;font-weight:900;font-size:17px;color:#fffbeb;border:3px solid #fef08a;box-shadow:inset 0 0 24px rgba(254,240,138,0.45),0 10px 26px rgba(37,99,235,0.45);";
  fallbackBadge.textContent = "水晶雪球";

  let imageBroken = false;
  propImg.onerror = () => {
    imageBroken = true;
    propImg.style.display = "none";
    fallbackBadge.style.display = "flex";
  };
  globeWrap.appendChild(propImg);
  globeWrap.appendChild(fallbackBadge);

  const domeOverlay = doc.createElement("div");
  domeOverlay.style.cssText =
    "position:absolute;z-index:3;top:14px;left:50%;transform:translateX(-50%);width:150px;height:150px;border-radius:999px;overflow:hidden;pointer-events:none;";

  const domeShimmer = doc.createElement("div");
  domeShimmer.style.cssText =
    "position:absolute;inset:0;border-radius:999px;pointer-events:none;opacity:0;transition:opacity 0.35s ease;";
  domeOverlay.appendChild(domeShimmer);

  const flakeEls: HTMLSpanElement[] = [];
  for (const cfg of SNOWFLAKES) {
    const flake = doc.createElement("span");
    flake.textContent = cfg.glyph;
    flake.className = "sg2-flake-idle";
    flake.style.cssText = `position:absolute;left:${cfg.left};top:${cfg.top};font-size:${cfg.size}px;line-height:1;color:#fef08a;text-shadow:0 0 8px rgba(254,240,138,0.9);pointer-events:none;animation-delay:${cfg.delay};`;
    domeOverlay.appendChild(flake);
    flakeEls.push(flake);
  }
  globeWrap.appendChild(domeOverlay);

  const hint = doc.createElement("div");
  hint.textContent = "轻摇水晶雪球 · 漫天金雪点亮城堡好礼";
  hint.style.cssText =
    "position:relative;z-index:4;padding:5px 14px;border-radius:999px;background:rgba(9,19,50,0.78);border:1px solid rgba(254,240,138,0.58);color:#fef08a;font-size:11px;font-weight:700;white-space:nowrap;";
  stageBtn.appendChild(hint);

  stageBtn.addEventListener("click", () => {
    onTrigger();
  });

  root.appendChild(stageBtn);
  container.textContent = "";
  container.appendChild(root);

  let currentSrc = "";

  const sync = (state: SnowGlobePhaseState, skin: SnowGlobeSkinConfig): void => {
    glow.style.background = `radial-gradient(circle, ${skin.accentColor}77 0%, ${skin.themePrimary}55 48%, rgba(0,0,0,0) 74%)`;
    fallbackBadge.style.background = `radial-gradient(circle at 35% 28%, rgba(255,255,255,0.35), ${skin.themePrimary}cc 55%, ${skin.themeBgTop})`;
    fallbackBadge.style.borderColor = skin.accentColor;
    domeShimmer.style.background = `radial-gradient(circle at 50% 45%, ${skin.accentColor}66 0%, rgba(255,255,255,0.16) 46%, transparent 74%)`;
    hint.style.borderColor = `${skin.accentColor}99`;

    if (skin.globeImage) {
      if (currentSrc !== skin.globeImage) {
        currentSrc = skin.globeImage;
        imageBroken = false;
        propImg.src = skin.globeImage;
      }
      if (!imageBroken) {
        propImg.style.display = "block";
        fallbackBadge.style.display = "none";
      }
    } else {
      currentSrc = "";
      propImg.style.display = "none";
      fallbackBadge.style.display = "flex";
    }

    const swirling = state.kind === "animating";
    for (let i = 0; i < flakeEls.length; i += 1) {
      const flake = flakeEls[i]!;
      flake.style.color = i % 2 === 0 ? skin.accentColor : "#ffffff";
      flake.className = swirling ? "sg2-flake-swirl" : "sg2-flake-idle";
    }

    if (state.kind === "animating") {
      globeWrap.className = "sg2-globe-shake";
      glow.style.transform = "scale(1.3)";
      glow.style.opacity = "1";
      domeShimmer.className = "sg2-dome-shimmer";
      domeShimmer.style.opacity = "1";
      hint.textContent = "金雪纷飞旋舞 · 城堡星光正在揭晓好礼";
    } else if (state.kind === "revealed") {
      globeWrap.className = "";
      globeWrap.style.transform = "scale(1.04)";
      glow.style.transform = "scale(1.2)";
      glow.style.opacity = "0.92";
      domeShimmer.className = "";
      domeShimmer.style.opacity = "0.65";
      hint.textContent =
        state.outcome.kind === "win"
          ? "星雪奇遇达成 · 恭喜点亮专属大奖"
          : "金雪缓缓飘落 · 再摇一次祈愿好礼";
    } else if (state.kind === "requesting") {
      globeWrap.className = "";
      globeWrap.style.transform = "rotate(-6deg) scale(0.95)";
      glow.style.transform = "scale(1.06)";
      glow.style.opacity = "0.85";
      domeShimmer.className = "";
      domeShimmer.style.opacity = "0.35";
      hint.textContent = "正在摇动水晶雪球...";
    } else {
      globeWrap.className = "";
      globeWrap.style.transform = "scale(1)";
      glow.style.transform = "scale(1)";
      glow.style.opacity = "0.75";
      domeShimmer.className = "";
      domeShimmer.style.opacity = "0";
      hint.textContent = "轻摇水晶雪球 · 漫天金雪点亮城堡好礼";
    }
  };

  return {
    root,
    sync,
    destroy(): void {
      if (root.parentElement === container) container.removeChild(root);
    },
  };
}
