import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { MoleKind, WhackMoleState } from "./controller.js";
import type { WhackMoleSkinConfig } from "./manifest.js";

const WHACK_MOLE_CSS = `
.wm-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 12px 10px 16px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.wm-grid {
  width: 100%;
  max-width: 344px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}
.wm-hole-btn {
  position: relative;
  aspect-ratio: 1 / 1;
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  touch-action: manipulation;
}
.wm-burrow {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 22px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  overflow: hidden;
}
.wm-pit {
  position: absolute;
  bottom: 8px;
  left: 8%;
  right: 8%;
  height: 36%;
  border-radius: 50%;
  background: radial-gradient(ellipse at 50% 45%, #3f210d 0%, #1f1006 85%);
  border: 3px solid #65a30d;
  box-shadow: inset 0 6px 12px rgba(0, 0, 0, 0.72), 0 4px 10px rgba(0, 0, 0, 0.25);
}
.wm-mole-slot {
  position: relative;
  z-index: 2;
  width: 78%;
  height: 78%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  transform: translateY(105%);
  opacity: 0;
  transition: transform 0.12s cubic-bezier(0.22, 1.35, 0.36, 1), opacity 0.1s ease;
  pointer-events: none;
}
.wm-hole-active .wm-mole-slot {
  transform: translateY(-6%);
  opacity: 1;
}
.wm-mole-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35));
}
.wm-mole-fallback {
  width: 68px;
  height: 68px;
  border-radius: 50%;
  display: none;
  align-items: center;
  justify-content: center;
  font-size: 38px;
  background: radial-gradient(circle at 35% 30%, #fde68a, #d97706);
  border: 3px solid #fef08a;
  box-shadow: 0 6px 12px rgba(0, 0, 0, 0.35);
}
.wm-mole-hazard .wm-mole-fallback {
  background: radial-gradient(circle at 35% 30%, #fca5a5, #991b1b);
  border-color: #fecaca;
}
.wm-pop-score {
  position: absolute;
  top: 4px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 4;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 900;
  color: #fef08a;
  background: rgba(20, 83, 45, 0.9);
  border: 1px solid #fde047;
  display: none;
  pointer-events: none;
}
.wm-pop-neg {
  color: #fecaca;
  background: rgba(153, 27, 27, 0.92);
  border-color: #f87171;
}
.wm-mallet-img {
  width: 28px;
  height: 28px;
  object-fit: contain;
  display: none;
}
.wm-legend {
  margin-top: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}
.wm-legend-pill {
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(20, 83, 45, 0.82);
  border: 1px solid rgba(254, 240, 138, 0.48);
  color: #fef9c3;
  font-size: 11px;
  font-weight: 800;
}
`;

export interface WhackMoleView {
  applySkin(skin: WhackMoleSkinConfig): void;
  renderState(state: WhackMoleState): void;
  destroy(): void;
}

interface HoleRef {
  readonly index: number;
  readonly btn: HTMLButtonElement;
  readonly img: HTMLImageElement;
  readonly fallback: HTMLSpanElement;
  readonly popup: HTMLSpanElement;
  readonly onClick: () => void;
  readonly onImgError: () => void;
}

function resolveSpriteForKind(
  skin: WhackMoleSkinConfig,
  kind: MoleKind,
): { readonly url: string; readonly emoji: string } {
  if (kind === "golden") {
    return { url: skin.goldenMoleImage || skin.moleImage, emoji: "👑" };
  }
  if (kind === "hazard") {
    return { url: skin.hazardMoleImage, emoji: "💣" };
  }
  return { url: skin.moleImage, emoji: "🐹" };
}

export function createWhackMoleView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: WhackMoleSkinConfig;
  readonly initialState: WhackMoleState;
  readonly onWhackHole: (holeIndex: number) => void;
}): WhackMoleView {
  const doc = options.container.ownerDocument;
  let skin = options.initialSkin;
  let state = options.initialState;
  const brokenMalletUrls = new Set<string>();

  const stage = doc.createElement("div");
  stage.className = "wm-stage";
  stage.dataset["role"] = "whack-mole-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = WHACK_MOLE_CSS;
  stage.appendChild(styleEl);

  const grid = doc.createElement("div");
  grid.className = "wm-grid";

  const holes: HoleRef[] = [];
  for (let i = 0; i < 9; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "wm-hole-btn";
    btn.dataset["role"] = "whack-mole-hole";
    btn.dataset["holeIndex"] = String(i);
    btn.setAttribute("aria-label", `敲击第 ${i + 1} 号地鼠洞`);

    const burrow = doc.createElement("div");
    burrow.className = "wm-burrow";
    const pit = doc.createElement("div");
    pit.className = "wm-pit";

    const moleSlot = doc.createElement("div");
    moleSlot.className = "wm-mole-slot";

    const img = doc.createElement("img");
    img.className = "wm-mole-img";
    img.alt = "";
    img.draggable = false;

    const fallback = doc.createElement("span");
    fallback.className = "wm-mole-fallback";
    fallback.textContent = "🐹";

    const onImgError = (): void => {
      img.style.display = "none";
      fallback.style.display = "inline-flex";
    };
    img.addEventListener("error", onImgError);

    moleSlot.append(img, fallback);

    const popup = doc.createElement("span");
    popup.className = "wm-pop-score";

    burrow.append(pit, moleSlot);
    btn.append(burrow, popup);

    const onClick = (): void => {
      options.onWhackHole(i);
    };
    btn.addEventListener("click", onClick);
    grid.appendChild(btn);

    holes.push({ index: i, btn, img, fallback, popup, onClick, onImgError });
  }

  const legend = doc.createElement("div");
  legend.className = "wm-legend";
  const malletImg = doc.createElement("img");
  malletImg.className = "wm-mallet-img";
  malletImg.alt = "";
  malletImg.draggable = false;
  const onMalletError = (): void => {
    const failedUrl = malletImg.getAttribute("src") ?? malletImg.src;
    if (failedUrl) {
      brokenMalletUrls.add(failedUrl);
    }
    malletImg.style.display = "none";
  };
  malletImg.addEventListener("error", onMalletError);
  legend.appendChild(malletImg);
  for (const text of ["萌鼠 +10", "皇冠金鼠 +25", "尖刺头盔 -15"]) {
    const pill = doc.createElement("span");
    pill.className = "wm-legend-pill";
    pill.textContent = text;
    legend.appendChild(pill);
  }

  stage.append(grid, legend);

  options.container.textContent = "";
  options.container.appendChild(stage);

  const paint = (): void => {
    bindSkinCssVars(stage, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    const hasBg = skin.bgImage.trim().length > 0;
    stage.style.background = hasBg
      ? "transparent"
      : `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
    stage.style.setProperty("--wm-primary", skin.themePrimary);
    stage.style.setProperty("--wm-accent", skin.accentColor);

    if (skin.malletImage && !brokenMalletUrls.has(skin.malletImage)) {
      if (malletImg.getAttribute("src") !== skin.malletImage) {
        malletImg.style.display = "inline-block";
        malletImg.src = skin.malletImage;
      }
    } else {
      malletImg.style.display = "none";
    }

    for (const ref of holes) {
      const hole = state.holes[ref.index];
      const kind = hole?.moleKind ?? null;
      const cls = ["wm-hole-btn"];
      if (kind !== null) {
        cls.push("wm-hole-active");
        if (kind === "hazard") {
          cls.push("wm-mole-hazard");
        }
        const sprite = resolveSpriteForKind(skin, kind);
        ref.fallback.textContent = sprite.emoji;
        if (sprite.url.length > 0) {
          if (ref.img.getAttribute("src") !== sprite.url) {
            ref.img.style.display = "block";
            ref.fallback.style.display = "none";
            ref.img.src = sprite.url;
          }
        } else {
          ref.img.style.display = "none";
          ref.fallback.style.display = "inline-flex";
        }
      }
      ref.btn.className = cls.join(" ");

      const feedback = hole?.hitFeedback ?? null;
      if (feedback) {
        ref.popup.textContent = feedback;
        ref.popup.className = feedback.startsWith("-")
          ? "wm-pop-score wm-pop-neg"
          : "wm-pop-score";
        ref.popup.style.display = "inline-block";
      } else {
        ref.popup.style.display = "none";
      }
    }
  };

  paint();

  return {
    applySkin(nextSkin: WhackMoleSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: WhackMoleState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      malletImg.removeEventListener("error", onMalletError);
      for (const ref of holes) {
        ref.btn.removeEventListener("click", ref.onClick);
        ref.img.removeEventListener("error", ref.onImgError);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
