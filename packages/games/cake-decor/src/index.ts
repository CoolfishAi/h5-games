import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  CAKE_SLOT_COUNT,
  CAKE_TARGET_COUNT,
  CakeDecorController,
} from "./controller.js";
import {
  cakeDecorManifest,
  resolveCakeDecorSkin,
  type CakeDecorSkinConfig,
} from "./manifest.js";

export const cakeDecorModule: GameModule = {
  manifest: cakeDecorManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: CakeDecorSkinConfig = resolveCakeDecorSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:10px 14px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top patisserie order card
    const headerCard = doc.createElement("div");
    headerCard.style.cssText =
      "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border-radius:16px;background:rgba(45,10,24,0.8);border:1.5px solid rgba(254,240,138,0.45);color:#FFFBEB;";

    const orderInfo = doc.createElement("div");
    orderInfo.style.cssText = "display:flex;flex-direction:column;gap:2px;";
    const orderName = doc.createElement("strong");
    orderName.style.cssText = "font-size:15px;font-weight:900;letter-spacing:0.2px;";
    const cakesBadge = doc.createElement("span");
    cakesBadge.style.cssText = "font-size:11px;color:rgba(255,228,230,0.86);";
    orderInfo.append(orderName, cakesBadge);

    const progressPill = doc.createElement("div");
    progressPill.style.cssText =
      "padding:4px 10px;border-radius:999px;font-size:12px;font-weight:900;white-space:nowrap;";
    headerCard.append(orderInfo, progressPill);

    // Center rotating cream cake turntable
    const stageWrap = doc.createElement("div");
    stageWrap.style.cssText =
      "position:relative;flex:1;min-height:230px;display:flex;align-items:center;justify-content:center;";

    const turntableRing = doc.createElement("div");
    turntableRing.setAttribute("data-role", "cake-turntable");
    turntableRing.style.cssText =
      "position:relative;width:240px;height:240px;border-radius:999px;display:flex;align-items:center;justify-content:center;box-shadow:0 16px 36px rgba(0,0,0,0.45);cursor:pointer;transition:border-color 0.2s;";

    const cakeArtwork = doc.createElement("img");
    cakeArtwork.alt = "";
    cakeArtwork.draggable = false;
    cakeArtwork.style.cssText =
      "position:absolute;width:128px;height:128px;object-fit:contain;pointer-events:none;opacity:0.9;filter:drop-shadow(0 6px 14px rgba(0,0,0,0.35));border-radius:999px;";
    cakeArtwork.addEventListener("error", () => {
      cakeArtwork.style.display = "none";
    });
    cakeArtwork.addEventListener("load", () => {
      if (skin.cakeImage) cakeArtwork.style.display = "block";
    });

    const creamPlate = doc.createElement("div");
    creamPlate.style.cssText =
      "position:relative;width:210px;height:210px;border-radius:999px;background:radial-gradient(circle at 38% 35%, #FFFBEB 0%, #FFE4E6 56%, #FECDD3 100%);border:5px solid #FFFBEB;box-shadow:inset 0 6px 16px rgba(136,19,55,0.25);display:flex;align-items:center;justify-content:center;";

    // Rotating piping arm indicator
    const nozzleArm = doc.createElement("div");
    nozzleArm.style.cssText =
      "position:absolute;left:50%;top:50%;width:4px;height:82px;margin-left:-2px;margin-top:-82px;transform-origin:50% 100%;border-radius:999px;pointer-events:none;z-index:2;";

    const centerBadge = doc.createElement("div");
    centerBadge.style.cssText =
      "position:relative;z-index:3;width:62px;height:62px;border-radius:999px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:24px;box-shadow:0 4px 12px rgba(0,0,0,0.28);pointer-events:none;";

    const slotNodes: HTMLDivElement[] = [];
    for (let i = 0; i < CAKE_SLOT_COUNT; i += 1) {
      const angleRad = ((i * 360) / CAKE_SLOT_COUNT - 90) * (Math.PI / 180);
      const radiusPct = 39;
      const xPct = 50 + Math.cos(angleRad) * radiusPct;
      const yPct = 50 + Math.sin(angleRad) * radiusPct;

      const node = doc.createElement("div");
      node.setAttribute("data-slot-index", String(i));
      node.style.cssText = `position:absolute;left:${xPct.toFixed(1)}%;top:${yPct.toFixed(1)}%;width:38px;height:38px;margin-left:-19px;margin-top:-19px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:900;z-index:4;pointer-events:none;transition:transform 0.1s,box-shadow 0.1s,border-color 0.15s;`;
      slotNodes.push(node);
      creamPlate.appendChild(node);
    }

    creamPlate.append(cakeArtwork, nozzleArm, centerBadge);
    turntableRing.appendChild(creamPlate);
    stageWrap.appendChild(turntableRing);

    // Status line
    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "text-align:center;font-size:12px;font-weight:800;padding:7px 10px;border-radius:12px;background:rgba(45,10,24,0.78);border:1px solid rgba(255,255,255,0.18);color:#FFFBEB;";

    // Bottom action controls
    const controlsWrap = doc.createElement("div");
    controlsWrap.style.cssText =
      "display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:18px;background:rgba(45,10,24,0.82);border:1.5px solid rgba(254,240,138,0.36);";

    const pipeBtn = doc.createElement("button");
    pipeBtn.type = "button";
    pipeBtn.setAttribute("data-action", "pipe-decor");
    pipeBtn.style.cssText =
      "width:100%;height:48px;border:none;border-radius:999px;font-size:16px;font-weight:900;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,0.36);transition:transform 0.1s,opacity 0.15s;";

    controlsWrap.appendChild(pipeBtn);
    root.append(headerCard, stageWrap, statusBar, controlsWrap);

    const applySkinToDom = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      headerCard.style.borderColor = skin.accentColor;
      controlsWrap.style.borderColor = skin.accentColor;
      turntableRing.style.border = `4px solid ${skin.accentColor}`;
      turntableRing.style.background = `radial-gradient(circle, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
      progressPill.style.background = skin.accentColor;
      progressPill.style.color = skin.themeBgBottom;
      nozzleArm.style.background = `linear-gradient(180deg, ${skin.accentColor}, ${skin.themePrimary})`;
      centerBadge.style.background = `radial-gradient(circle, ${skin.themePrimary}, ${skin.themeBgTop})`;
      centerBadge.style.border = `2.5px solid ${skin.accentColor}`;
      pipeBtn.style.background = `linear-gradient(135deg, ${skin.accentColor}, ${skin.themePrimary})`;
      pipeBtn.style.color = skin.themeBgBottom;

      if (skin.cakeImage) {
        cakeArtwork.src = skin.cakeImage;
        cakeArtwork.style.display = "block";
      } else {
        cakeArtwork.removeAttribute("src");
        cakeArtwork.style.display = "none";
      }
    };

    const syncView = (): void => {
      if (destroyed) return;
      orderName.textContent = `当前甜点：${ctrl.currentOrder.name}`;
      cakesBadge.textContent = `已出炉 ${ctrl.cakesServed} 个 · 连击 ${ctrl.combo}`;
      progressPill.textContent = `${ctrl.filledTargetCount}/${CAKE_TARGET_COUNT} 裱花`;
      centerBadge.textContent = ctrl.nextTopping;

      const slotDeg = (ctrl.nozzleIndex * 360) / CAKE_SLOT_COUNT;
      nozzleArm.style.transform = `rotate(${slotDeg}deg)`;

      ctrl.slots.forEach((slot, idx) => {
        const node = slotNodes[idx];
        if (!node) return;
        const isCursor = idx === ctrl.nozzleIndex && ctrl.phase === "playing";
        if (slot.topping) {
          node.textContent = slot.topping;
          node.style.background = "#FFFBEB";
          node.style.border = isCursor
            ? "3px solid #FB7185"
            : `2.5px solid ${skin.themePrimary}`;
          node.style.boxShadow = isCursor
            ? "0 0 14px rgba(251,113,133,0.8)"
            : "0 2px 6px rgba(0,0,0,0.22)";
          node.style.transform = isCursor ? "scale(1.16)" : "scale(1)";
        } else if (slot.isTarget) {
          node.textContent = isCursor ? "✦" : "•";
          node.style.color = isCursor ? skin.themeBgBottom : skin.themePrimary;
          node.style.background = isCursor ? skin.accentColor : "rgba(254, 240, 138, 0.45)";
          node.style.border = isCursor
            ? `3px solid ${skin.themePrimary}`
            : `2px dashed ${skin.themePrimary}`;
          node.style.boxShadow = isCursor
            ? `0 0 18px ${skin.accentColor}`
            : `0 0 10px ${skin.accentColor}`;
          node.style.transform = isCursor ? "scale(1.2)" : "scale(1)";
        } else {
          node.textContent = "";
          node.style.background = "rgba(136, 19, 55, 0.14)";
          node.style.border = isCursor
            ? "2.5px solid rgba(251,113,133,0.75)"
            : "1.5px solid rgba(136,19,55,0.22)";
          node.style.boxShadow = "none";
          node.style.transform = isCursor ? "scale(1.08)" : "scale(0.86)";
        }
      });

      statusBar.textContent = ctrl.statusText;
      statusBar.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.18)";
      statusBar.style.color = ctrl.statusTone === "bad" ? "#FECDD3" : "#FFFBEB";

      const canPipe = ctrl.phase === "playing";
      pipeBtn.disabled = !canPipe;
      pipeBtn.style.opacity = canPipe ? "1" : "0.55";
      pipeBtn.textContent = canPipe
        ? `点缀装饰 ${ctrl.nextTopping}（空格 / 轻点）`
        : "准备裱花";
    };

    const ctrl = new CakeDecorController(
      context.snapshot.rules.gameDurationSec ?? 35,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const onPipeClick = (): void => {
      if (!destroyed) ctrl.pipeCurrentSlot();
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing" || e.repeat) return;
      const target = e.target;
      const tag =
        target !== null && typeof target === "object" && "tagName" in target
          ? String(target.tagName).toUpperCase()
          : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        ctrl.pipeCurrentSlot();
      }
    };

    pipeBtn.addEventListener("click", onPipeClick);
    turntableRing.addEventListener("click", onPipeClick);
    win?.addEventListener("keydown", onKeyDown);

    context.container.textContent = "";
    context.container.appendChild(root);
    applySkinToDom();
    syncView();

    return {
      start(): void {
        if (!destroyed) ctrl.start();
      },
      pause(): void {
        ctrl.pause();
      },
      resume(): void {
        if (!destroyed) ctrl.resume();
      },
      reset(): void {
        if (!destroyed) ctrl.reset();
      },
      setMuted(_muted: boolean): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveCakeDecorSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        pipeBtn.removeEventListener("click", onPipeClick);
        turntableRing.removeEventListener("click", onPipeClick);
        win?.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_CAKE_DECOR_SKIN,
  cakeDecorEngineParamsSchema,
  engineParamsSchema,
  cakeDecorManifest,
  resolveCakeDecorSkin,
  type CakeDecorEngineParams,
  type CakeDecorSkinConfig,
} from "./manifest.js";
export {
  CAKE_ORDERS,
  CAKE_SLOT_COUNT,
  CAKE_TARGET_COUNT,
  CakeDecorController,
  DELUXE_CAKE_BONUS,
  PIPE_BASE_POINTS,
  type CakeOrderTemplate,
  type CakeSlotState,
  type CakeTopping,
  type PipeDecorOutcome,
} from "./controller.js";
