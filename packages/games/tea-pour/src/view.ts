import type { TeaPourPhaseState } from "./controller.js";
import type { TeaPourSkinConfig } from "./manifest.js";

export interface TeaPourViewHandle {
  readonly root: HTMLDivElement;
  sync(state: TeaPourPhaseState, skin: TeaPourSkinConfig): void;
  destroy(): void;
}

export function createTeaPourView(container: HTMLElement, onTrigger: (index?: number) => void): TeaPourViewHandle {
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.style.cssText = "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;user-select:none;";
  const stageBtn = doc.createElement("button");
  stageBtn.type = "button";
  stageBtn.setAttribute("aria-label", "摇茶抽免单");
  stageBtn.style.cssText = "position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:240px;height:260px;border:none;background:transparent;cursor:pointer;padding:0;";
  const glow = doc.createElement("div");
  glow.style.cssText = "position:absolute;width:200px;height:200px;border-radius:999px;pointer-events:none;transition:transform 0.4s ease;";
  stageBtn.appendChild(glow);
  const propImg = doc.createElement("img");
  propImg.alt = "摇茶兑盲杯";
  propImg.draggable = false;
  propImg.style.cssText = "position:relative;width:196px;height:196px;object-fit:contain;transition:transform 0.36s cubic-bezier(0.22,1,0.36,1);";
  propImg.onerror = () => { propImg.style.display = "none"; fallback.style.display = "flex"; };
  stageBtn.appendChild(propImg);
  const fallback = doc.createElement("div");
  fallback.textContent = "摇茶兑盲杯";
  fallback.style.cssText = "position:relative;display:none;align-items:center;justify-content:center;width:144px;height:144px;border-radius:28px;font-weight:900;font-size:18px;color:#fffbeb;border:3px solid #facc15;";
  stageBtn.appendChild(fallback);
  const hint = doc.createElement("div");
  hint.textContent = "摇一摇盲杯 · 满杯揭晓免单好礼";
  hint.style.cssText = "position:relative;padding:6px 14px;border-radius:999px;background:rgba(15,10,24,0.68);border:1px solid rgba(250,204,21,0.55);color:#fef08a;font-size:11px;font-weight:700;white-space:nowrap;";
  stageBtn.appendChild(hint);
  stageBtn.addEventListener("click", () => onTrigger());
  root.appendChild(stageBtn);
  const sync = (state: TeaPourPhaseState, skin: TeaPourSkinConfig): void => {
    glow.style.background = `radial-gradient(circle, ${skin.accentColor}66 0%, rgba(0,0,0,0) 70%)`;
    fallback.style.background = skin.themePrimary;
    fallback.style.borderColor = skin.accentColor;
    if (skin.cupImage) {
      propImg.style.display = "block";
      fallback.style.display = "none";
      if (propImg.getAttribute("src") !== skin.cupImage) propImg.src = skin.cupImage;
    } else {
      propImg.style.display = "none";
      fallback.style.display = "flex";
    }
    if (state.kind === "animating") {
      propImg.style.transform = "scale(1.08) rotate(12deg) translateY(-6px)";
      glow.style.transform = "scale(1.25)";
      hint.textContent = "摇好啦！满杯惊喜揭晓";
    } else if (state.kind === "revealed") {
      propImg.style.transform = "scale(1.06)";
      glow.style.transform = "scale(1.15)";
      hint.textContent = state.outcome.kind === "win" ? "恭喜中奖 · 正在开启礼单" : "摇一摇盲杯 · 满杯揭晓免单好礼";
    } else if (state.kind === "requesting") {
      propImg.style.transform = "scale(0.95)";
      hint.textContent = "正在开启好运...";
    } else {
      propImg.style.transform = "scale(1)";
      glow.style.transform = "scale(1)";
      hint.textContent = "摇一摇盲杯 · 满杯揭晓免单好礼";
    }
  };
  container.textContent = "";
  container.appendChild(root);
  return { root, sync, destroy(): void { if (root.parentElement === container) container.removeChild(root); } };
}
