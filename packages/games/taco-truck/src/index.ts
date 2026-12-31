import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  TACO_INGREDIENTS,
  TACO_INGREDIENT_MAP,
  TacoTruckController,
  type TacoIngredientId,
} from "./controller.js";
import {
  resolveTacoTruckSkin,
  tacoTruckManifest,
  type TacoTruckSkinConfig,
} from "./manifest.js";

const KEY_TO_INGREDIENT: Readonly<Record<string, TacoIngredientId>> = {
  Digit1: "beef",
  Digit2: "guac",
  Digit3: "salsa",
  Digit4: "cheese",
  Digit5: "lime",
};

export const tacoTruckModule: GameModule = {
  manifest: tacoTruckManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: TacoTruckSkinConfig = resolveTacoTruckSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:10px 14px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top fiesta order ticket
    const orderCard = doc.createElement("div");
    orderCard.style.cssText =
      "display:flex;flex-direction:column;gap:7px;padding:9px 12px;border-radius:16px;background:rgba(28,15,10,0.86);border:1.5px solid rgba(253,224,71,0.45);color:#FFFBEB;";

    const orderTop = doc.createElement("div");
    orderTop.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;";
    const orderTitle = doc.createElement("strong");
    orderTitle.style.cssText = "font-size:13px;font-weight:900;";
    const badgeGroup = doc.createElement("div");
    badgeGroup.style.cssText = "display:flex;align-items:center;gap:5px;";
    const rushBadge = doc.createElement("span");
    rushBadge.style.cssText =
      "display:none;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:900;background:#DC2626;color:#FFFBEB;white-space:nowrap;";
    const servedBadge = doc.createElement("span");
    servedBadge.style.cssText =
      "padding:3px 9px;border-radius:999px;font-size:11px;font-weight:900;white-space:nowrap;";
    badgeGroup.append(rushBadge, servedBadge);
    orderTop.append(orderTitle, badgeGroup);

    const recipeRow = doc.createElement("div");
    recipeRow.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;";
    const recipeSlots: {
      readonly wrap: HTMLDivElement;
      readonly dot: HTMLSpanElement;
      readonly text: HTMLSpanElement;
    }[] = [];

    for (let i = 0; i < 3; i += 1) {
      const wrap = doc.createElement("div");
      wrap.setAttribute("data-recipe-layer", String(i));
      wrap.style.cssText =
        "display:flex;align-items:center;justify-content:center;gap:4px;padding:6px 4px;border-radius:10px;font-size:11px;font-weight:800;transition:transform 0.12s,border-color 0.15s,background 0.15s;";
      const dot = doc.createElement("span");
      dot.style.cssText =
        "width:18px;height:18px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;flex-shrink:0;";
      const text = doc.createElement("span");
      text.style.cssText = "white-space:nowrap;";
      wrap.append(dot, text);
      recipeSlots.push({ wrap, dot, text });
      recipeRow.appendChild(wrap);
    }
    orderCard.append(orderTop, recipeRow);

    // Center taco shell prep plate & stacked filling visual
    const stageWrap = doc.createElement("div");
    stageWrap.style.cssText =
      "position:relative;flex:1;min-height:190px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;";

    const tacoPlate = doc.createElement("div");
    tacoPlate.setAttribute("data-role", "taco-plate");
    tacoPlate.style.cssText =
      "position:relative;width:214px;height:142px;border-radius:26px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:8px 12px;box-sizing:border-box;box-shadow:0 14px 32px rgba(0,0,0,0.44);transition:transform 0.12s,box-shadow 0.18s;";

    const propImg = doc.createElement("img");
    propImg.alt = "";
    propImg.draggable = false;
    propImg.style.cssText =
      "width:82px;height:66px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 6px 12px rgba(0,0,0,0.42));";
    propImg.addEventListener("error", () => {
      propImg.style.display = "none";
      propFallback.style.display = "flex";
    });
    propImg.addEventListener("load", () => {
      if (skin.propImage) {
        propImg.style.display = "block";
        propFallback.style.display = "none";
      }
    });

    const propFallback = doc.createElement("div");
    propFallback.textContent = "玉米饼";
    propFallback.style.cssText =
      "display:none;padding:8px 18px;border-radius:999px;align-items:center;justify-content:center;font-size:15px;font-weight:900;background:#FDE047;color:#422006;pointer-events:none;";

    const layerStack = doc.createElement("div");
    layerStack.style.cssText =
      "display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:28px;";
    const layerPills: HTMLSpanElement[] = [];
    for (let i = 0; i < 3; i += 1) {
      const pill = doc.createElement("span");
      pill.setAttribute("data-taco-layer", String(i));
      pill.style.cssText =
        "flex:1;height:24px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;white-space:nowrap;transition:transform 0.12s,background 0.15s;";
      layerPills.push(pill);
      layerStack.appendChild(pill);
    }

    tacoPlate.append(propImg, propFallback, layerStack);

    const serveBtn = doc.createElement("button");
    serveBtn.type = "button";
    serveBtn.setAttribute("data-action", "serve-taco");
    serveBtn.style.cssText =
      "width:220px;height:42px;border-radius:999px;border:none;font-size:14px;font-weight:900;cursor:pointer;letter-spacing:0.5px;box-shadow:0 8px 20px rgba(0,0,0,0.36);transition:transform 0.1s,opacity 0.15s,box-shadow 0.15s;";
    stageWrap.append(tacoPlate, serveBtn);

    // Status line
    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "text-align:center;font-size:12px;font-weight:800;padding:7px 10px;border-radius:12px;background:rgba(28,15,10,0.84);border:1px solid rgba(255,255,255,0.18);color:#FFFBEB;";

    // Bottom 5 vibrant color-coded ingredient chips
    const controlsWrap = doc.createElement("div");
    controlsWrap.style.cssText =
      "display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:9px;border-radius:18px;background:rgba(28,15,10,0.88);border:1.5px solid rgba(253,224,71,0.36);";

    const ingredientButtons: {
      readonly id: TacoIngredientId;
      readonly button: HTMLButtonElement;
      readonly handler: () => void;
    }[] = [];

    TACO_INGREDIENTS.forEach((meta, idx) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-ingredient", meta.id);
      btn.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:7px 2px;border-radius:12px;border:1.5px solid rgba(255,255,255,0.24);color:#FFFBEB;font-weight:800;cursor:pointer;transition:transform 0.08s,opacity 0.15s,border-color 0.15s;";

      const chip = doc.createElement("span");
      chip.textContent = meta.badgeChar;
      chip.style.cssText = `width:28px;height:28px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;background:${meta.chipBg};color:${meta.chipColor};box-shadow:0 3px 8px rgba(0,0,0,0.34);`;

      const labelSpan = doc.createElement("span");
      labelSpan.textContent = meta.label;
      labelSpan.style.cssText = "font-size:10px;white-space:nowrap;";

      const keySpan = doc.createElement("span");
      keySpan.textContent = String(idx + 1);
      keySpan.style.cssText = "font-size:9px;opacity:0.7;";

      btn.append(chip, labelSpan, keySpan);

      const handler = (): void => {
        if (!destroyed) ctrl.addIngredient(meta.id);
      };
      btn.addEventListener("click", handler);
      ingredientButtons.push({ id: meta.id, button: btn, handler });
      controlsWrap.appendChild(btn);
    });

    root.append(orderCard, stageWrap, statusBar, controlsWrap);

    const applySkinToDom = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      orderCard.style.borderColor = skin.accentColor;
      controlsWrap.style.borderColor = skin.accentColor;
      servedBadge.style.background = skin.accentColor;
      servedBadge.style.color = skin.themeBgBottom;
      tacoPlate.style.background = `radial-gradient(circle at 35% 28%, ${skin.themePrimary} 0%, ${skin.themeBgTop} 62%, ${skin.themeBgBottom} 100%)`;
      tacoPlate.style.border = `2.5px solid ${skin.accentColor}`;
      serveBtn.style.background = `linear-gradient(135deg, ${skin.accentColor}, ${skin.themePrimary})`;
      serveBtn.style.color = skin.themeBgBottom;

      for (const item of ingredientButtons) {
        item.button.style.background = `linear-gradient(180deg, ${skin.themeBgTop}, ${skin.themeBgBottom})`;
        item.button.style.borderColor = skin.themePrimary;
      }

      if (skin.propImage) {
        propImg.src = skin.propImage;
        propImg.style.display = "block";
        propFallback.style.display = "none";
      } else {
        propImg.removeAttribute("src");
        propImg.style.display = "none";
        propFallback.style.display = "flex";
      }
    };

    const syncView = (): void => {
      if (destroyed) return;
      const order = ctrl.currentOrder;
      const playing = ctrl.phase === "playing";
      const readyServe = ctrl.isReadyToServe;
      const expected = ctrl.expectedIngredient;

      orderTitle.textContent = `客单：${order.name}`;
      servedBadge.textContent = `已出 ${ctrl.tacosServed} 份 · ${ctrl.combo} 连击`;

      if (order.isRush && ctrl.rushRemainingMs > 0) {
        rushBadge.style.display = "inline-block";
        rushBadge.textContent = `加急 ${(ctrl.rushRemainingMs / 1000).toFixed(1)}s`;
      } else {
        rushBadge.style.display = "none";
      }

      order.layers.forEach((ingId, idx) => {
        const slot = recipeSlots[idx];
        if (!slot) return;
        const meta = TACO_INGREDIENT_MAP[ingId];
        const done = idx < ctrl.addedLayers.length;
        const isNext = idx === ctrl.addedLayers.length && playing;
        slot.dot.textContent = done ? "✓" : String(idx + 1);
        slot.dot.style.background = done ? "#4ADE80" : meta.chipBg;
        slot.dot.style.color = done ? "#052E16" : meta.chipColor;
        slot.text.textContent = meta.label;
        slot.wrap.style.background = done
          ? "rgba(74, 222, 128, 0.2)"
          : isNext
            ? skin.accentColor
            : "rgba(255,255,255,0.08)";
        slot.wrap.style.color = isNext ? skin.themeBgBottom : "#FFFBEB";
        slot.wrap.style.border = done
          ? "1.5px solid #4ADE80"
          : isNext
            ? `2px solid ${skin.themePrimary}`
            : "1px dashed rgba(255,255,255,0.28)";
        slot.wrap.style.transform = isNext ? "scale(1.04)" : "scale(1)";
      });

      layerPills.forEach((pill, idx) => {
        const addedId = ctrl.addedLayers[idx];
        if (addedId) {
          const meta = TACO_INGREDIENT_MAP[addedId];
          pill.textContent = meta.label;
          pill.style.background = meta.chipBg;
          pill.style.color = meta.chipColor;
          pill.style.border = "1.5px solid #FFFBEB";
          pill.style.transform = "scale(1.03)";
        } else {
          pill.textContent = `第${idx + 1}层`;
          pill.style.background = "rgba(28,15,10,0.52)";
          pill.style.color = "rgba(253,224,71,0.62)";
          pill.style.border = "1px dashed rgba(253,224,71,0.42)";
          pill.style.transform = "scale(1)";
        }
      });

      tacoPlate.style.transform = readyServe ? "scale(1.04)" : "scale(1)";
      tacoPlate.style.boxShadow = readyServe
        ? `0 0 28px ${skin.accentColor}`
        : "0 14px 32px rgba(0,0,0,0.44)";

      serveBtn.textContent = readyServe
        ? "热辣出餐（递送顾客）"
        : `热辣出餐（已铺 ${ctrl.addedLayers.length}/3）`;
      serveBtn.disabled = !playing;
      serveBtn.style.opacity = playing ? (readyServe ? "1" : "0.7") : "0.5";
      serveBtn.style.boxShadow =
        playing && readyServe ? `0 0 20px ${skin.accentColor}` : "0 8px 20px rgba(0,0,0,0.36)";

      statusBar.textContent = ctrl.statusText;
      statusBar.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.18)";
      statusBar.style.color = ctrl.statusTone === "bad" ? "#FECDD3" : "#FFFBEB";

      for (const item of ingredientButtons) {
        const highlight = playing && expected === item.id;
        item.button.disabled = !playing;
        item.button.style.opacity = playing ? (readyServe ? "0.55" : "1") : "0.5";
        item.button.style.borderColor = highlight ? skin.accentColor : skin.themePrimary;
        item.button.style.boxShadow = highlight ? `0 0 10px ${skin.accentColor}` : "none";
      }
    };

    const ctrl = new TacoTruckController(
      context.snapshot.rules.gameDurationSec ?? 35,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const onServeClick = (): void => {
      if (!destroyed) ctrl.serveTaco();
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const mapped = KEY_TO_INGREDIENT[e.code];
      if (mapped) {
        e.preventDefault();
        ctrl.addIngredient(mapped);
      } else if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        ctrl.serveTaco();
      }
    };

    serveBtn.addEventListener("click", onServeClick);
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
      setMuted(_muted: boolean): void {
        if (destroyed) return;
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveTacoTruckSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        serveBtn.removeEventListener("click", onServeClick);
        for (const item of ingredientButtons) {
          item.button.removeEventListener("click", item.handler);
        }
        win?.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_TACO_TRUCK_SKIN,
  tacoTruckEngineParamsSchema,
  engineParamsSchema,
  tacoTruckManifest,
  resolveTacoTruckSkin,
  type TacoTruckEngineParams,
  type TacoTruckSkinConfig,
} from "./manifest.js";
export {
  TACO_BASE_POINTS,
  TACO_COMBO_STEP,
  TACO_INGREDIENTS,
  TACO_INGREDIENT_MAP,
  TACO_MAX_COMBO_BONUS,
  TACO_ORDERS,
  TACO_RUSH_BONUS,
  TACO_RUSH_WINDOW_MS,
  TacoTruckController,
  type TacoIngredientId,
  type TacoIngredientMeta,
  type TacoLayerOutcome,
  type TacoOrderTemplate,
  type TacoServeOutcome,
} from "./controller.js";
