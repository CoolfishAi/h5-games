import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { TarotOraclePhaseState } from "./controller.js";
import type { TarotOracleSkinConfig } from "./manifest.js";

export interface TarotOracleViewHandle {
  readonly root: HTMLDivElement;
  sync(state: TarotOraclePhaseState, skin: TarotOracleSkinConfig): void;
  destroy(): void;
}

interface TarotCardRef {
  readonly btn: HTMLButtonElement;
  readonly img: HTMLImageElement;
  readonly cap: HTMLSpanElement;
  readonly onClick: () => void;
}

export function createTarotOracleView(
  container: HTMLElement,
  onTrigger: (index?: number) => void,
): TarotOracleViewHandle {
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.style.cssText =
    "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;user-select:none;";
  const cards: TarotCardRef[] = [];
  const fan = doc.createElement("div");
  fan.style.cssText =
    "display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:100%;perspective:900px;padding:8px;";
  const labels = ["太阳", "星辰", "命运", "月神", "幸运"] as const;
  for (let i = 0; i < labels.length; i += 1) {
    const labelText = labels[i]!;
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", `抽取${labelText}星运牌`);
    btn.style.cssText =
      "position:relative;width:62px;height:118px;border-radius:10px;border:2px solid #FACC15;background:linear-gradient(160deg,#1e1b4b,#312e81);color:#fef08a;font-weight:800;font-size:12px;cursor:pointer;overflow:hidden;padding:0;transition:transform 0.45s cubic-bezier(0.22,1,0.36,1),box-shadow 0.3s ease;flex-shrink:0;";
    const img = doc.createElement("img");
    img.alt = "";
    img.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:opacity 0.28s ease;";
    img.onerror = () => {
      img.style.opacity = "0";
    };
    btn.appendChild(img);
    const cap = doc.createElement("span");
    cap.textContent = labelText;
    cap.style.cssText =
      "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,7,40,0.46);opacity:0;transition:opacity 0.3s ease;font-weight:900;color:#fef08a;";
    btn.appendChild(cap);
    const cardIdx = i;
    const onClick = (): void => {
      onTrigger(cardIdx);
    };
    btn.addEventListener("click", onClick);
    cards.push({ btn, img, cap, onClick });
    fan.appendChild(btn);
  }
  root.appendChild(fan);
  container.textContent = "";
  container.appendChild(root);

  const sync = (
    state: TarotOraclePhaseState,
    skin: TarotOracleSkinConfig,
  ): void => {
    bindSkinCssVars(root, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
      foilColor: skin.foilColor,
    });
    const active = state.kind === "animating" || state.kind === "revealed";
    for (let i = 0; i < cards.length; i += 1) {
      const { btn, img, cap } = cards[i]!;
      const labelText = labels[i]!;
      const offset = i - 2;
      const isPick = i === state.selectedIndex % labels.length;
      btn.style.borderColor = skin.foilColor;
      btn.style.background = `linear-gradient(160deg,${skin.themeBgTop},${skin.themeBgBottom})`;
      cap.style.color = skin.accentColor;
      if (skin.cardBackImage) {
        if (img.getAttribute("src") !== skin.cardBackImage) {
          img.src = skin.cardBackImage;
        }
      } else {
        img.style.opacity = "0";
      }
      if (active && isPick) {
        btn.style.transform = "translateY(-24px) scale(1.2) rotateY(180deg)";
        btn.style.boxShadow = `0 14px 32px ${skin.accentColor}aa`;
        img.style.opacity = "0";
        cap.style.opacity = "1";
        cap.style.transform = "rotateY(180deg)";
        cap.textContent =
          state.kind === "revealed" && state.outcome.kind === "win"
            ? "中奖!"
            : labelText;
      } else {
        btn.style.transform = `translateY(${Math.abs(offset) * 8}px) rotate(${offset * 6}deg)`;
        btn.style.boxShadow = "0 8px 18px rgba(0,0,0,0.45)";
        if (skin.cardBackImage) {
          img.style.opacity = "1";
        }
        cap.style.opacity = "0";
      }
    }
  };

  return {
    root,
    sync,
    destroy(): void {
      for (const card of cards) {
        card.btn.removeEventListener("click", card.onClick);
        card.img.onerror = null;
      }
      if (root.parentElement === container) {
        container.removeChild(root);
      }
    },
  };
}
