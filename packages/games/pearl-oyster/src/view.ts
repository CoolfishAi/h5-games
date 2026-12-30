import type { PearlOysterPhaseState } from "./controller.js";
import type { PearlOysterSkinConfig } from "./manifest.js";

export interface PearlOysterViewHandle {
  readonly root: HTMLDivElement;
  sync(state: PearlOysterPhaseState, skin: PearlOysterSkinConfig): void;
  destroy(): void;
}

const VIEW_STYLES = `
@keyframes po2ClamFloat {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-7px); }
}
@keyframes po2RaySpin {
  0% { transform: rotate(0deg) scale(1); }
  50% { transform: rotate(180deg) scale(1.08); }
  100% { transform: rotate(360deg) scale(1); }
}
@keyframes po2BubbleRise {
  0% { transform: translateY(28px) scale(0.5); opacity: 0; }
  25% { opacity: 0.85; }
  85% { opacity: 0.6; }
  100% { transform: translateY(-130px) scale(1.15); opacity: 0; }
}
@keyframes po2PearlPulse {
  0%, 100% { transform: translate(-50%, -50%) scale(0.92); opacity: 0.78; }
  50% { transform: translate(-50%, -50%) scale(1.18); opacity: 1; }
}
.po2-clam-float { animation: po2ClamFloat 3.4s ease-in-out infinite; }
.po2-ray-spin { animation: po2RaySpin 12s linear infinite; }
.po2-bubble-idle { animation: po2BubbleRise 3.2s ease-in infinite; }
.po2-bubble-surge { animation: po2BubbleRise 1.15s ease-out infinite; }
.po2-pearl-glow { animation: po2PearlPulse 1.1s ease-in-out infinite; }
`;

const BUBBLES: readonly {
  readonly left: string;
  readonly size: number;
  readonly delay: string;
}[] = [
  { left: "16%", size: 8, delay: "0s" },
  { left: "26%", size: 12, delay: "0.4s" },
  { left: "38%", size: 7, delay: "0.9s" },
  { left: "50%", size: 11, delay: "0.2s" },
  { left: "62%", size: 9, delay: "0.7s" },
  { left: "73%", size: 13, delay: "0.35s" },
  { left: "82%", size: 7, delay: "1.05s" },
  { left: "44%", size: 6, delay: "0.55s" },
];

export function createPearlOysterView(
  container: HTMLElement,
  onTrigger: (index?: number) => void,
): PearlOysterViewHandle {
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.style.cssText =
    "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;user-select:none;overflow:hidden;";

  const styleEl = doc.createElement("style");
  styleEl.textContent = VIEW_STYLES;
  root.appendChild(styleEl);

  const stageBtn = doc.createElement("button");
  stageBtn.type = "button";
  stageBtn.setAttribute("aria-label", "轻启深海幸运珠贝");
  stageBtn.style.cssText =
    "position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;width:274px;height:276px;border:none;background:transparent;cursor:pointer;padding:0;";

  const rayHalo = doc.createElement("div");
  rayHalo.className = "po2-ray-spin";
  rayHalo.style.cssText =
    "position:absolute;top:14px;width:228px;height:228px;border-radius:999px;pointer-events:none;opacity:0.55;filter:blur(2px);transition:opacity 0.4s ease;";
  stageBtn.appendChild(rayHalo);

  const oceanAura = doc.createElement("div");
  oceanAura.style.cssText =
    "position:absolute;top:24px;width:206px;height:206px;border-radius:999px;pointer-events:none;transition:transform 0.45s ease,opacity 0.45s ease;";
  stageBtn.appendChild(oceanAura);

  const bubbleLayer = doc.createElement("div");
  bubbleLayer.style.cssText =
    "position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:4;";
  const bubbleEls: HTMLSpanElement[] = [];
  for (const cfg of BUBBLES) {
    const dot = doc.createElement("span");
    dot.className = "po2-bubble-idle";
    dot.style.cssText = `position:absolute;bottom:54px;left:${cfg.left};width:${cfg.size}px;height:${cfg.size}px;border-radius:999px;border:1px solid rgba(254,243,199,0.75);background:radial-gradient(circle at 30% 30%, rgba(255,255,255,0.9), rgba(14,165,233,0.28));box-shadow:0 0 8px rgba(125,211,252,0.55);animation-delay:${cfg.delay};`;
    bubbleLayer.appendChild(dot);
    bubbleEls.push(dot);
  }
  stageBtn.appendChild(bubbleLayer);

  const clamWrap = doc.createElement("div");
  clamWrap.className = "po2-clam-float";
  clamWrap.style.cssText =
    "position:relative;z-index:2;width:204px;height:196px;display:flex;align-items:center;justify-content:center;transition:transform 0.45s cubic-bezier(0.22,1,0.36,1);";
  stageBtn.appendChild(clamWrap);

  const propImg = doc.createElement("img");
  propImg.alt = "深海珠光大贝壳";
  propImg.draggable = false;
  propImg.style.cssText =
    "position:relative;z-index:2;width:196px;height:196px;object-fit:contain;filter:drop-shadow(0 12px 24px rgba(6,30,43,0.75));transition:transform 0.45s cubic-bezier(0.22,1,0.36,1);";

  const fallbackBadge = doc.createElement("div");
  fallbackBadge.style.cssText =
    "position:relative;z-index:2;display:none;align-items:center;justify-content:center;width:152px;height:152px;border-radius:999px;font-weight:900;font-size:17px;color:#fffbeb;border:3px solid #fde68a;box-shadow:0 10px 28px rgba(14,165,233,0.45);";
  fallbackBadge.textContent = "深海琉璃贝";

  let imageBroken = false;
  propImg.onerror = () => {
    imageBroken = true;
    propImg.style.display = "none";
    fallbackBadge.style.display = "flex";
  };
  clamWrap.appendChild(propImg);
  clamWrap.appendChild(fallbackBadge);

  const pearlBurst = doc.createElement("div");
  pearlBurst.style.cssText =
    "position:absolute;z-index:3;top:48%;left:50%;width:58px;height:58px;border-radius:999px;pointer-events:none;opacity:0;transform:translate(-50%,-50%) scale(0.25);transition:transform 0.5s cubic-bezier(0.22,1,0.36,1),opacity 0.35s ease;";
  clamWrap.appendChild(pearlBurst);

  const hint = doc.createElement("div");
  hint.textContent = "轻触深海珠贝 · 气泡涌动绽放夜明珠";
  hint.style.cssText =
    "position:relative;z-index:5;margin-top:6px;padding:6px 14px;border-radius:999px;background:rgba(6,30,43,0.78);border:1px solid rgba(253,230,138,0.58);color:#fef3c7;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.35);";
  stageBtn.appendChild(hint);

  stageBtn.addEventListener("click", () => {
    onTrigger();
  });

  root.appendChild(stageBtn);
  container.textContent = "";
  container.appendChild(root);

  let currentSrc = "";

  const sync = (state: PearlOysterPhaseState, skin: PearlOysterSkinConfig): void => {
    rayHalo.style.background = `repeating-conic-gradient(from 0deg, ${skin.accentColor}38 0deg 14deg, transparent 14deg 36deg)`;
    oceanAura.style.background = `radial-gradient(circle, ${skin.accentColor}77 0%, ${skin.themePrimary}55 48%, rgba(0,0,0,0) 74%)`;
    fallbackBadge.style.background = `radial-gradient(circle at 35% 30%, ${skin.themePrimary}, ${skin.themeBgTop})`;
    fallbackBadge.style.borderColor = skin.accentColor;
    pearlBurst.style.background = `radial-gradient(circle at 35% 30%, #ffffff 0%, ${skin.accentColor} 48%, ${skin.themePrimary}88 85%, transparent 100%)`;
    pearlBurst.style.boxShadow = `0 0 28px ${skin.accentColor}, 0 0 54px ${skin.themePrimary}`;
    hint.style.borderColor = `${skin.accentColor}99`;

    if (skin.oysterImage) {
      if (currentSrc !== skin.oysterImage) {
        currentSrc = skin.oysterImage;
        imageBroken = false;
        propImg.src = skin.oysterImage;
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

    const surge = state.kind === "animating" || state.kind === "revealed";
    for (const dot of bubbleEls) {
      dot.className = surge ? "po2-bubble-surge" : "po2-bubble-idle";
    }

    if (state.kind === "animating") {
      clamWrap.className = "";
      clamWrap.style.transform = "scale(1.08) translateY(-6px)";
      propImg.style.transform = "scale(1.05)";
      rayHalo.style.opacity = "0.95";
      oceanAura.style.transform = "scale(1.32)";
      pearlBurst.className = "po2-pearl-glow";
      pearlBurst.style.opacity = "1";
      pearlBurst.style.transform = "translate(-50%,-50%) scale(1.22)";
      hint.textContent = "夜明珠光华绽放 · 正在揭晓深海厚礼";
    } else if (state.kind === "revealed") {
      clamWrap.className = "";
      clamWrap.style.transform = "scale(1.05) translateY(-4px)";
      propImg.style.transform = "scale(1.02)";
      rayHalo.style.opacity = "0.85";
      oceanAura.style.transform = "scale(1.22)";
      pearlBurst.className = "po2-pearl-glow";
      pearlBurst.style.opacity = "0.96";
      pearlBurst.style.transform = "translate(-50%,-50%) scale(1.08)";
      hint.textContent =
        state.outcome.kind === "win"
          ? "琉璃明珠现世 · 恭喜赢得深海好礼"
          : "珠贝合拢蓄力 · 轻触再次寻珠";
    } else if (state.kind === "requesting") {
      clamWrap.className = "";
      clamWrap.style.transform = "scale(0.94)";
      propImg.style.transform = "scale(0.96)";
      rayHalo.style.opacity = "0.7";
      oceanAura.style.transform = "scale(1.06)";
      pearlBurst.className = "";
      pearlBurst.style.opacity = "0.45";
      pearlBurst.style.transform = "translate(-50%,-50%) scale(0.55)";
      hint.textContent = "深海气泡涌动 · 贝壳正在轻启...";
    } else {
      clamWrap.className = "po2-clam-float";
      clamWrap.style.transform = "scale(1)";
      propImg.style.transform = "scale(1)";
      rayHalo.style.opacity = "0.52";
      oceanAura.style.transform = "scale(1)";
      pearlBurst.className = "";
      pearlBurst.style.opacity = "0";
      pearlBurst.style.transform = "translate(-50%,-50%) scale(0.25)";
      hint.textContent = "轻触深海珠贝 · 气泡涌动绽放夜明珠";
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
