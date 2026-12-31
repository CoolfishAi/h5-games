import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  COCKTAIL_POURS,
  COCKTAIL_POUR_MAP,
  COCKTAIL_SHAKES_REQUIRED,
  CocktailMixController,
  type CocktailPourId,
} from "./controller.js";
import {
  cocktailMixManifest,
  resolveCocktailMixSkin,
  type CocktailMixSkinConfig,
} from "./manifest.js";

const KEY_TO_POUR: Readonly<Record<string, CocktailPourId>> = {
  Digit1: "curacao",
  Digit2: "peach",
  Digit3: "gin",
  Digit4: "grenadine",
  Digit5: "lime-fizz",
};

function buildLayeredLiquidGradient(layers: readonly CocktailPourId[]): string {
  if (layers.length === 0) return "transparent";
  if (layers.length === 1) {
    const c0 = COCKTAIL_POUR_MAP[layers[0]!].liquidColor;
    return `linear-gradient(0deg, ${c0} 0%, ${c0} 100%)`;
  }
  if (layers.length === 2) {
    const c0 = COCKTAIL_POUR_MAP[layers[0]!].liquidColor;
    const c1 = COCKTAIL_POUR_MAP[layers[1]!].liquidColor;
    return `linear-gradient(0deg, ${c0} 0%, ${c0} 48%, ${c1} 54%, ${c1} 100%)`;
  }
  const c0 = COCKTAIL_POUR_MAP[layers[0]!].liquidColor;
  const c1 = COCKTAIL_POUR_MAP[layers[1]!].liquidColor;
  const c2 = COCKTAIL_POUR_MAP[layers[2]!].liquidColor;
  return `linear-gradient(0deg, ${c0} 0%, ${c0} 31%, ${c1} 37%, ${c1} 64%, ${c2} 70%, ${c2} 100%)`;
}

export const cocktailMixModule: GameModule = {
  manifest: cocktailMixManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: CocktailMixSkinConfig = resolveCocktailMixSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:10px 14px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top lounge recipe ticket
    const orderCard = doc.createElement("div");
    orderCard.style.cssText =
      "display:flex;flex-direction:column;gap:7px;padding:9px 12px;border-radius:16px;background:rgba(9,7,26,0.86);border:1.5px solid rgba(244,114,182,0.45);color:#F8FAFC;";

    const orderTop = doc.createElement("div");
    orderTop.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;";
    const orderTitle = doc.createElement("strong");
    orderTitle.style.cssText = "font-size:13px;font-weight:900;";
    const badgeGroup = doc.createElement("div");
    badgeGroup.style.cssText = "display:flex;align-items:center;gap:5px;";
    const rushBadge = doc.createElement("span");
    rushBadge.style.cssText =
      "display:none;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:900;background:#E11D48;color:#FFF1F2;white-space:nowrap;";
    const servedBadge = doc.createElement("span");
    servedBadge.style.cssText =
      "padding:3px 9px;border-radius:999px;font-size:11px;font-weight:900;white-space:nowrap;";
    badgeGroup.append(rushBadge, servedBadge);
    orderTop.append(orderTitle, badgeGroup);

    const recipeRow = doc.createElement("div");
    recipeRow.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;";
    const recipeSlots: {
      readonly wrap: HTMLDivElement;
      readonly swatch: HTMLSpanElement;
      readonly label: HTMLSpanElement;
    }[] = [];

    for (let i = 0; i < 3; i += 1) {
      const wrap = doc.createElement("div");
      wrap.setAttribute("data-recipe-step", String(i));
      wrap.style.cssText =
        "display:flex;align-items:center;justify-content:center;gap:4px;padding:6px 4px;border-radius:10px;font-size:11px;font-weight:800;transition:transform 0.12s,border-color 0.15s,background 0.15s;";
      const swatch = doc.createElement("span");
      swatch.style.cssText =
        "width:16px;height:16px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;flex-shrink:0;";
      const label = doc.createElement("span");
      label.style.cssText = "white-space:nowrap;";
      wrap.append(swatch, label);
      recipeSlots.push({ wrap, swatch, label });
      recipeRow.appendChild(wrap);
    }
    orderCard.append(orderTop, recipeRow);

    // Center live stacked cocktail glass + interactive shaker button
    const stageWrap = doc.createElement("div");
    stageWrap.style.cssText =
      "position:relative;flex:1;min-height:190px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;";

    const shakerBtn = doc.createElement("button");
    shakerBtn.type = "button";
    shakerBtn.setAttribute("data-role", "cocktail-shaker");
    shakerBtn.setAttribute("data-action", "shake-cocktail");
    shakerBtn.style.cssText =
      "position:relative;width:214px;height:160px;border-radius:28px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;padding:8px 12px;box-sizing:border-box;cursor:pointer;box-shadow:0 14px 32px rgba(0,0,0,0.48);transition:transform 0.1s,border-color 0.18s,box-shadow 0.18s;";

    const vesselRow = doc.createElement("div");
    vesselRow.style.cssText =
      "display:flex;align-items:flex-end;justify-content:center;gap:14px;pointer-events:none;";

    // Live stacked liquid coupe glass
    const glassShell = doc.createElement("div");
    glassShell.setAttribute("data-role", "liquid-glass");
    glassShell.style.cssText =
      "position:relative;width:68px;height:86px;border-radius:10px 10px 26px 26px;border:2.5px solid rgba(255,255,255,0.72);background:rgba(15,23,42,0.55);overflow:hidden;display:flex;align-items:flex-end;box-shadow:inset 0 0 12px rgba(255,255,255,0.16);";

    const liquidFill = doc.createElement("div");
    liquidFill.setAttribute("data-role", "liquid-stack");
    liquidFill.style.cssText =
      "width:100%;height:0%;transition:height 0.16s ease-out,background 0.18s ease-out;";
    glassShell.appendChild(liquidFill);

    // Shaker prop beside glass
    const propImg = doc.createElement("img");
    propImg.alt = "";
    propImg.draggable = false;
    propImg.style.cssText =
      "width:74px;height:86px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 6px 12px rgba(0,0,0,0.44));";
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
    propFallback.textContent = "摇壶";
    propFallback.style.cssText =
      "display:none;width:58px;height:78px;border-radius:14px;align-items:center;justify-content:center;font-size:14px;font-weight:900;background:rgba(244,114,182,0.22);color:#F8FAFC;border:2px solid #F472B6;";

    vesselRow.append(glassShell, propImg, propFallback);

    const shakePrompt = doc.createElement("span");
    shakePrompt.style.cssText =
      "font-size:12px;font-weight:900;padding:4px 12px;border-radius:999px;pointer-events:none;white-space:nowrap;";

    shakerBtn.append(vesselRow, shakePrompt);

    // 2-step shake progress track
    const shakeTrack = doc.createElement("div");
    shakeTrack.style.cssText =
      "width:214px;height:10px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden;border:1px solid rgba(255,255,255,0.22);";
    const shakeFill = doc.createElement("div");
    shakeFill.style.cssText = "height:100%;width:0%;transition:width 0.12s ease-out;";
    shakeTrack.appendChild(shakeFill);

    stageWrap.append(shakerBtn, shakeTrack);

    // Status line
    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "text-align:center;font-size:12px;font-weight:800;padding:7px 10px;border-radius:12px;background:rgba(9,7,26,0.84);border:1px solid rgba(255,255,255,0.18);color:#F8FAFC;";

    // Bottom 5 pour ingredient buttons
    const controlsWrap = doc.createElement("div");
    controlsWrap.style.cssText =
      "display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:9px;border-radius:18px;background:rgba(9,7,26,0.88);border:1.5px solid rgba(244,114,182,0.36);";

    const pourButtons: {
      readonly id: CocktailPourId;
      readonly button: HTMLButtonElement;
      readonly handler: () => void;
    }[] = [];

    COCKTAIL_POURS.forEach((meta, idx) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-pour", meta.id);
      btn.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:7px 2px;border-radius:12px;border:1.5px solid rgba(255,255,255,0.24);color:#F8FAFC;font-weight:800;cursor:pointer;transition:transform 0.08s,opacity 0.15s,border-color 0.15s;";

      const drop = doc.createElement("span");
      drop.textContent = meta.badgeChar;
      drop.style.cssText = `width:28px;height:28px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;background:${meta.liquidColor};color:${meta.badgeTextColor};box-shadow:0 3px 8px rgba(0,0,0,0.36);`;

      const labelSpan = doc.createElement("span");
      labelSpan.textContent = meta.label;
      labelSpan.style.cssText = "font-size:10px;white-space:nowrap;";

      const keySpan = doc.createElement("span");
      keySpan.textContent = String(idx + 1);
      keySpan.style.cssText = "font-size:9px;opacity:0.7;";

      btn.append(drop, labelSpan, keySpan);

      const handler = (): void => {
        if (!destroyed) ctrl.pourIngredient(meta.id);
      };
      btn.addEventListener("click", handler);
      pourButtons.push({ id: meta.id, button: btn, handler });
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
      shakerBtn.style.background = `radial-gradient(circle at 35% 28%, ${skin.themePrimary} 0%, ${skin.themeBgTop} 62%, ${skin.themeBgBottom} 100%)`;
      shakerBtn.style.border = `2.5px solid ${skin.accentColor}`;
      shakeFill.style.background = `linear-gradient(90deg, ${skin.accentColor}, ${skin.themePrimary})`;

      for (const item of pourButtons) {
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
      const recipe = ctrl.currentRecipe;
      const playing = ctrl.phase === "playing";
      const readyShake = ctrl.isReadyToShake;
      const expected = ctrl.expectedPour;

      orderTitle.textContent = `特调：${recipe.name}`;
      servedBadge.textContent = `已调 ${ctrl.drinksServed} 杯 · ${ctrl.combo} 连击`;

      if (recipe.isRush && ctrl.rushRemainingMs > 0) {
        rushBadge.style.display = "inline-block";
        rushBadge.textContent = `VIP ${(ctrl.rushRemainingMs / 1000).toFixed(1)}s`;
      } else {
        rushBadge.style.display = "none";
      }

      recipe.layers.forEach((pourId, idx) => {
        const slot = recipeSlots[idx];
        if (!slot) return;
        const meta = COCKTAIL_POUR_MAP[pourId];
        const done = idx < ctrl.pouredLayers.length;
        const isNext = idx === ctrl.pouredLayers.length && playing;
        slot.swatch.textContent = done ? "✓" : String(idx + 1);
        slot.swatch.style.background = done ? "#4ADE80" : meta.liquidColor;
        slot.swatch.style.color = done ? "#052E16" : meta.badgeTextColor;
        slot.label.textContent = meta.label;
        slot.wrap.style.background = done
          ? "rgba(74, 222, 128, 0.2)"
          : isNext
            ? skin.accentColor
            : "rgba(255,255,255,0.08)";
        slot.wrap.style.color = isNext ? skin.themeBgBottom : "#F8FAFC";
        slot.wrap.style.border = done
          ? "1.5px solid #4ADE80"
          : isNext
            ? `2px solid ${skin.themePrimary}`
            : "1px dashed rgba(255,255,255,0.28)";
        slot.wrap.style.transform = isNext ? "scale(1.04)" : "scale(1)";
      });

      // Live stacked colorful liquid gradient inside coupe glass
      const fillPct = Math.round((ctrl.pouredLayers.length / 3) * 100);
      liquidFill.style.height = `${fillPct}%`;
      liquidFill.style.background = buildLayeredLiquidGradient(ctrl.pouredLayers);

      const tiltDeg = readyShake ? ctrl.shakeTilt * 9 : 0;
      const scale = readyShake ? 1.04 : 1;
      shakerBtn.style.transform = `rotate(${tiltDeg}deg) scale(${scale})`;
      shakerBtn.style.boxShadow = readyShake
        ? `0 0 28px ${skin.accentColor}`
        : "0 14px 32px rgba(0,0,0,0.48)";
      shakerBtn.disabled = !playing;
      shakerBtn.style.opacity = playing ? "1" : "0.62";

      shakePrompt.textContent = readyShake
        ? `轻摇雪克杯出品 (${ctrl.shakeCount}/${COCKTAIL_SHAKES_REQUIRED})`
        : `已注入 ${ctrl.pouredLayers.length}/3 层酒液`;
      shakePrompt.style.background = readyShake ? skin.accentColor : "rgba(9,7,26,0.74)";
      shakePrompt.style.color = readyShake ? skin.themeBgBottom : "#F8FAFC";

      const shakePct = Math.min(100, (ctrl.shakeCount / COCKTAIL_SHAKES_REQUIRED) * 100);
      shakeFill.style.width = `${shakePct}%`;

      statusBar.textContent = ctrl.statusText;
      statusBar.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.18)";
      statusBar.style.color = ctrl.statusTone === "bad" ? "#FECDD3" : "#F8FAFC";

      for (const item of pourButtons) {
        const highlight = playing && expected === item.id;
        item.button.disabled = !playing;
        item.button.style.opacity = playing ? (readyShake ? "0.55" : "1") : "0.5";
        item.button.style.borderColor = highlight ? skin.accentColor : skin.themePrimary;
        item.button.style.boxShadow = highlight ? `0 0 10px ${skin.accentColor}` : "none";
      }
    };

    const ctrl = new CocktailMixController(
      context.snapshot.rules.gameDurationSec ?? 35,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const onShakeClick = (): void => {
      if (!destroyed) ctrl.shakeCocktail();
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const mapped = KEY_TO_POUR[e.code];
      if (mapped) {
        e.preventDefault();
        ctrl.pourIngredient(mapped);
      } else if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        ctrl.shakeCocktail();
      }
    };

    shakerBtn.addEventListener("click", onShakeClick);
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
        skin = resolveCocktailMixSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        shakerBtn.removeEventListener("click", onShakeClick);
        for (const item of pourButtons) {
          item.button.removeEventListener("click", item.handler);
        }
        win?.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_COCKTAIL_MIX_SKIN,
  cocktailMixEngineParamsSchema,
  engineParamsSchema,
  cocktailMixManifest,
  resolveCocktailMixSkin,
  type CocktailMixEngineParams,
  type CocktailMixSkinConfig,
} from "./manifest.js";
export {
  COCKTAIL_BASE_POINTS,
  COCKTAIL_COMBO_STEP,
  COCKTAIL_MAX_COMBO_BONUS,
  COCKTAIL_POURS,
  COCKTAIL_POUR_MAP,
  COCKTAIL_RECIPES,
  COCKTAIL_RUSH_BONUS,
  COCKTAIL_RUSH_WINDOW_MS,
  COCKTAIL_SHAKES_REQUIRED,
  CocktailMixController,
  type CocktailPourId,
  type CocktailPourMeta,
  type CocktailPourOutcome,
  type CocktailRecipeTemplate,
  type CocktailShakeOutcome,
} from "./controller.js";
