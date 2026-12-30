import type { VinylSpinPhaseState } from "./controller.js";
import type { VinylSpinSkinConfig } from "./manifest.js";

export interface VinylSpinViewHandle {
  readonly root: HTMLDivElement;
  sync(state: VinylSpinPhaseState, skin: VinylSpinSkinConfig): void;
  destroy(): void;
}

const VIEW_STYLES = `
@keyframes vs2EqIdle {
  0%, 100% { transform: scaleY(0.28); }
  50% { transform: scaleY(0.55); }
}
@keyframes vs2EqPulse {
  0%, 100% { transform: scaleY(0.32); }
  40% { transform: scaleY(1); }
  70% { transform: scaleY(0.58); }
}
.vs2-eq-idle { animation: vs2EqIdle 1.6s ease-in-out infinite; }
.vs2-eq-active { animation: vs2EqPulse 0.48s ease-in-out infinite; }
`;

const EQ_BARS: readonly { readonly height: number; readonly delay: string }[] = [
  { height: 18, delay: "0s" },
  { height: 28, delay: "0.08s" },
  { height: 34, delay: "0.16s" },
  { height: 24, delay: "0.04s" },
  { height: 36, delay: "0.12s" },
  { height: 26, delay: "0.2s" },
  { height: 32, delay: "0.06s" },
  { height: 22, delay: "0.14s" },
  { height: 16, delay: "0.22s" },
];

export function createVinylSpinView(
  container: HTMLElement,
  onTrigger: (index?: number) => void,
): VinylSpinViewHandle {
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.style.cssText =
    "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;user-select:none;";

  const styleEl = doc.createElement("style");
  styleEl.textContent = VIEW_STYLES;
  root.appendChild(styleEl);

  const stageBtn = doc.createElement("button");
  stageBtn.type = "button";
  stageBtn.setAttribute("aria-label", "拨动黄金唱臂旋转黑胶开奖");
  stageBtn.style.cssText =
    "position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;width:270px;height:278px;border:none;background:transparent;cursor:pointer;padding:0;";

  const bezel = doc.createElement("div");
  bezel.style.cssText =
    "position:relative;width:196px;height:196px;border-radius:999px;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle, rgba(15,7,40,0.88) 54%, rgba(59,7,100,0.72) 100%);border:3px solid #facc15;box-shadow:0 0 26px rgba(147,51,234,0.65),inset 0 0 18px rgba(250,204,21,0.35);transition:box-shadow 0.35s ease,transform 0.35s ease;";
  stageBtn.appendChild(bezel);

  const discWrap = doc.createElement("div");
  discWrap.style.cssText =
    "position:relative;width:176px;height:176px;border-radius:999px;display:flex;align-items:center;justify-content:center;transform:rotate(0deg);transition:transform 1.35s cubic-bezier(0.18,0.88,0.22,1);";
  bezel.appendChild(discWrap);

  const propImg = doc.createElement("img");
  propImg.alt = "复古黑胶唱片";
  propImg.draggable = false;
  propImg.style.cssText =
    "width:176px;height:176px;object-fit:contain;border-radius:999px;filter:drop-shadow(0 6px 14px rgba(0,0,0,0.6));";

  const fallbackDisc = doc.createElement("div");
  fallbackDisc.style.cssText =
    "display:none;align-items:center;justify-content:center;width:166px;height:166px;border-radius:999px;background:repeating-radial-gradient(circle at center, #18181b 0px, #18181b 6px, #27272a 7px, #09090b 9px);border:2px solid rgba(250,204,21,0.5);box-shadow:inset 0 0 16px rgba(0,0,0,0.85);";
  const fallbackLabel = doc.createElement("span");
  fallbackLabel.textContent = "VINYL";
  fallbackLabel.style.cssText =
    "display:flex;align-items:center;justify-content:center;width:58px;height:58px;border-radius:999px;font-size:11px;font-weight:900;letter-spacing:0.12em;color:#0f0728;border:2px solid #fffbeb;";
  fallbackDisc.appendChild(fallbackLabel);

  let imageBroken = false;
  propImg.onerror = () => {
    imageBroken = true;
    propImg.style.display = "none";
    fallbackDisc.style.display = "flex";
  };
  discWrap.appendChild(propImg);
  discWrap.appendChild(fallbackDisc);

  const tonearm = doc.createElement("div");
  tonearm.style.cssText =
    "position:absolute;z-index:4;top:10px;right:-4px;width:12px;height:94px;transform-origin:6px 10px;transform:rotate(12deg);transition:transform 0.45s cubic-bezier(0.22,1,0.36,1);pointer-events:none;";
  const pivot = doc.createElement("div");
  pivot.style.cssText =
    "position:absolute;top:0;left:0;width:20px;height:20px;margin-left:-4px;border-radius:999px;background:radial-gradient(circle at 35% 30%,#fef9c3,#facc15 58%,#a16207 100%);border:2px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.5);";
  const rod = doc.createElement("div");
  rod.style.cssText =
    "position:absolute;top:14px;left:4px;width:4px;height:66px;border-radius:999px;background:linear-gradient(180deg,#fef08a,#eab308);box-shadow:0 2px 6px rgba(0,0,0,0.45);";
  const stylus = doc.createElement("div");
  stylus.style.cssText =
    "position:absolute;bottom:4px;left:0px;width:12px;height:18px;border-radius:4px;background:linear-gradient(135deg,#facc15,#9333ea);border:1.5px solid #fef9c3;transform:rotate(16deg);";
  tonearm.appendChild(rod);
  tonearm.appendChild(stylus);
  tonearm.appendChild(pivot);
  bezel.appendChild(tonearm);

  const eqRow = doc.createElement("div");
  eqRow.style.cssText =
    "display:flex;align-items:flex-end;justify-content:center;gap:6px;height:36px;padding:0 10px;pointer-events:none;";
  const eqBars: HTMLSpanElement[] = [];
  for (const barCfg of EQ_BARS) {
    const bar = doc.createElement("span");
    bar.className = "vs2-eq-idle";
    bar.style.cssText = `display:block;width:7px;height:${barCfg.height}px;border-radius:999px;transform-origin:bottom center;animation-delay:${barCfg.delay};`;
    eqRow.appendChild(bar);
    eqBars.push(bar);
  }
  stageBtn.appendChild(eqRow);

  const hint = doc.createElement("div");
  hint.textContent = "轻触唱片落针 · 霓虹音轨定格金曲大奖";
  hint.style.cssText =
    "padding:5px 14px;border-radius:999px;background:rgba(15,7,40,0.78);border:1px solid rgba(250,204,21,0.58);color:#fef08a;font-size:11px;font-weight:700;white-space:nowrap;";
  stageBtn.appendChild(hint);

  stageBtn.addEventListener("click", () => {
    onTrigger();
  });

  root.appendChild(stageBtn);
  container.textContent = "";
  container.appendChild(root);

  let currentSrc = "";

  const sync = (state: VinylSpinPhaseState, skin: VinylSpinSkinConfig): void => {
    bezel.style.borderColor = skin.accentColor;
    bezel.style.boxShadow =
      state.kind === "animating"
        ? `0 0 38px ${skin.accentColor}aa, 0 0 26px ${skin.themePrimary}, inset 0 0 22px ${skin.accentColor}55`
        : `0 0 26px ${skin.themePrimary}99, inset 0 0 16px ${skin.accentColor}44`;
    fallbackLabel.style.background = `linear-gradient(135deg, ${skin.accentColor}, ${skin.themePrimary})`;
    hint.style.borderColor = `${skin.accentColor}99`;

    if (skin.vinylImage) {
      if (currentSrc !== skin.vinylImage) {
        currentSrc = skin.vinylImage;
        imageBroken = false;
        propImg.src = skin.vinylImage;
      }
      if (!imageBroken) {
        propImg.style.display = "block";
        fallbackDisc.style.display = "none";
      }
    } else {
      currentSrc = "";
      propImg.style.display = "none";
      fallbackDisc.style.display = "flex";
    }

    const activeBeat = state.kind === "animating" || state.kind === "revealed";
    for (const bar of eqBars) {
      bar.style.background = `linear-gradient(180deg, ${skin.accentColor}, ${skin.themePrimary})`;
      bar.style.boxShadow = activeBeat ? `0 0 10px ${skin.accentColor}bb` : "none";
      bar.className = activeBeat ? "vs2-eq-active" : "vs2-eq-idle";
    }

    if (state.kind === "animating") {
      bezel.style.transform = "scale(1.05)";
      discWrap.style.transition = "transform 1.35s cubic-bezier(0.18,0.88,0.22,1)";
      discWrap.style.transform = "rotate(720deg)";
      tonearm.style.transform = "rotate(32deg)";
      hint.textContent = "金曲音轨疾旋中 · 声波锁定大奖...";
    } else if (state.kind === "revealed") {
      bezel.style.transform = "scale(1.02)";
      discWrap.style.transition = "transform 0.45s ease-out";
      discWrap.style.transform = "rotate(765deg)";
      tonearm.style.transform = "rotate(30deg)";
      hint.textContent =
        state.outcome.kind === "win"
          ? "定格金曲大奖 · 正在为您开启礼单"
          : "本曲播放完毕 · 再放一曲赢好礼";
    } else if (state.kind === "requesting") {
      bezel.style.transform = "scale(0.97)";
      discWrap.style.transition = "transform 0.3s ease";
      discWrap.style.transform = "rotate(24deg)";
      tonearm.style.transform = "rotate(26deg)";
      hint.textContent = "黄金唱臂落针中...";
    } else {
      bezel.style.transform = "scale(1)";
      discWrap.style.transition = "transform 0.35s ease";
      discWrap.style.transform = "rotate(0deg)";
      tonearm.style.transform = "rotate(10deg)";
      hint.textContent = "轻触唱片落针 · 霓虹音轨定格金曲大奖";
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
