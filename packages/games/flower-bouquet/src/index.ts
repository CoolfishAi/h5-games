import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  FLOWER_META_MAP,
  FLOWER_TYPES,
  FlowerBouquetController,
  type FlowerTypeId,
} from "./controller.js";
import {
  flowerBouquetManifest,
  resolveFlowerBouquetSkin,
  type FlowerBouquetSkinConfig,
} from "./manifest.js";

const KEY_TO_FLOWER: Readonly<Record<string, FlowerTypeId>> = {
  Digit1: "rose",
  Digit2: "tulip",
  Digit3: "sunflower",
  Digit4: "babysbreath",
  Digit5: "hydrangea",
};

export const flowerBouquetModule: GameModule = {
  manifest: flowerBouquetManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: FlowerBouquetSkinConfig = resolveFlowerBouquetSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:10px 14px 12px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top florist recipe card
    const recipeCard = doc.createElement("div");
    recipeCard.style.cssText =
      "display:flex;flex-direction:column;gap:7px;padding:9px 12px;border-radius:16px;background:rgba(31,10,27,0.85);border:1.5px solid rgba(253,230,138,0.45);color:#FFFBEB;";

    const recipeHeader = doc.createElement("div");
    recipeHeader.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;";
    const recipeTitle = doc.createElement("strong");
    recipeTitle.style.cssText = "font-size:14px;font-weight:900;";
    const countBadge = doc.createElement("span");
    countBadge.style.cssText =
      "padding:3px 9px;border-radius:999px;font-size:11px;font-weight:900;white-space:nowrap;";
    recipeHeader.append(recipeTitle, countBadge);

    const recipeChipsWrap = doc.createElement("div");
    recipeChipsWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";
    const recipeChipNodes: HTMLDivElement[] = [];
    for (let i = 0; i < 4; i += 1) {
      const chip = doc.createElement("div");
      chip.setAttribute("data-recipe-slot", String(i));
      chip.style.cssText =
        "flex:1;min-width:66px;padding:5px 6px;border-radius:10px;text-align:center;font-size:11px;font-weight:800;";
      recipeChipNodes.push(chip);
      recipeChipsWrap.appendChild(chip);
    }

    recipeCard.append(recipeHeader, recipeChipsWrap);

    // Center bouquet wrapping bench
    const stageWrap = doc.createElement("div");
    stageWrap.style.cssText =
      "position:relative;flex:1;min-height:152px;display:flex;align-items:center;justify-content:center;";

    const wrapBench = doc.createElement("div");
    wrapBench.setAttribute("data-role", "flower-wrap-stage");
    wrapBench.style.cssText =
      "position:relative;width:196px;height:152px;border-radius:26px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;box-shadow:0 12px 30px rgba(0,0,0,0.42);transition:border-color 0.18s,box-shadow 0.18s;";

    const propImg = doc.createElement("img");
    propImg.alt = "";
    propImg.draggable = false;
    propImg.style.cssText =
      "width:92px;height:92px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 6px 14px rgba(0,0,0,0.36));";
    propImg.addEventListener("error", () => {
      propImg.style.display = "none";
      bouquetFallback.style.display = "flex";
    });
    propImg.addEventListener("load", () => {
      if (skin.propImage) {
        propImg.style.display = "block";
        bouquetFallback.style.display = "none";
      }
    });

    const bouquetFallback = doc.createElement("div");
    bouquetFallback.textContent = "💐";
    bouquetFallback.style.cssText =
      "display:none;width:86px;height:86px;align-items:center;justify-content:center;font-size:54px;pointer-events:none;";

    const pickedPreview = doc.createElement("div");
    pickedPreview.style.cssText =
      "font-size:15px;font-weight:800;padding:3px 12px;border-radius:999px;background:rgba(31,10,27,0.78);color:#FEF3C7;min-height:22px;";

    wrapBench.append(propImg, bouquetFallback, pickedPreview);
    stageWrap.appendChild(wrapBench);

    // Status bar
    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "text-align:center;font-size:12px;font-weight:800;padding:6px 10px;border-radius:12px;background:rgba(31,10,27,0.82);border:1px solid rgba(255,255,255,0.18);color:#FFFBEB;";

    // Bottom flower bins + wrap ribbon action
    const controlsWrap = doc.createElement("div");
    controlsWrap.style.cssText =
      "display:flex;flex-direction:column;gap:8px;padding:9px 10px;border-radius:18px;background:rgba(31,10,27,0.86);border:1.5px solid rgba(253,230,138,0.36);";

    const binsRow = doc.createElement("div");
    binsRow.style.cssText = "display:grid;grid-template-columns:repeat(5,1fr);gap:5px;";
    const flowerButtons: {
      readonly id: FlowerTypeId;
      readonly button: HTMLButtonElement;
      readonly handler: () => void;
    }[] = [];

    FLOWER_TYPES.forEach((flower, idx) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-flower", flower.id);
      btn.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:7px 2px;border-radius:12px;border:1.5px solid rgba(255,255,255,0.22);color:#FFFBEB;font-weight:800;cursor:pointer;transition:transform 0.08s,opacity 0.15s,border-color 0.15s;";
      const icon = doc.createElement("span");
      icon.textContent = flower.emoji;
      icon.style.cssText = "font-size:19px;line-height:1.1;";
      const label = doc.createElement("span");
      label.textContent = flower.label;
      label.style.cssText = "font-size:10px;white-space:nowrap;";
      const key = doc.createElement("span");
      key.textContent = String(idx + 1);
      key.style.cssText = "font-size:9px;opacity:0.7;";
      btn.append(icon, label, key);

      const handler = (): void => {
        if (!destroyed) ctrl.pickFlower(flower.id);
      };
      btn.addEventListener("click", handler);
      flowerButtons.push({ id: flower.id, button: btn, handler });
      binsRow.appendChild(btn);
    });

    const wrapBtn = doc.createElement("button");
    wrapBtn.type = "button";
    wrapBtn.setAttribute("data-action", "wrap-bouquet");
    wrapBtn.style.cssText =
      "width:100%;height:44px;border:none;border-radius:999px;font-size:15px;font-weight:900;cursor:pointer;box-shadow:0 8px 18px rgba(0,0,0,0.36);transition:opacity 0.15s,transform 0.08s;";

    controlsWrap.append(binsRow, wrapBtn);
    root.append(recipeCard, stageWrap, statusBar, controlsWrap);

    const applySkinToDom = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      recipeCard.style.borderColor = skin.accentColor;
      controlsWrap.style.borderColor = skin.accentColor;
      countBadge.style.background = skin.accentColor;
      countBadge.style.color = skin.themeBgBottom;
      wrapBench.style.background = `radial-gradient(circle, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
      wrapBench.style.border = `3px solid ${skin.accentColor}`;
      wrapBtn.style.background = `linear-gradient(135deg, ${skin.accentColor}, ${skin.themePrimary})`;
      wrapBtn.style.color = skin.themeBgBottom;

      for (const item of flowerButtons) {
        item.button.style.background = `linear-gradient(180deg, ${skin.themeBgTop}, ${skin.themeBgBottom})`;
        item.button.style.borderColor = skin.themePrimary;
      }

      if (skin.propImage) {
        propImg.src = skin.propImage;
        propImg.style.display = "block";
        bouquetFallback.style.display = "none";
      } else {
        propImg.removeAttribute("src");
        propImg.style.display = "none";
        bouquetFallback.style.display = "flex";
      }
    };

    const syncView = (): void => {
      if (destroyed) return;
      const recipe = ctrl.currentRecipe;
      const playing = ctrl.phase === "playing";
      const readyWrap = ctrl.isReadyToWrap;
      const neededSet = new Set(ctrl.remainingNeeded);

      recipeTitle.textContent = `${recipe.name}（${recipe.flowers.length >= 4 ? "+30" : "+20"}）`;
      countBadge.textContent = `已打包 ${ctrl.bouquetsWrapped} 束 · ${ctrl.combo} 连击`;

      recipeChipNodes.forEach((chip, idx) => {
        const flowerId = recipe.flowers[idx];
        if (!flowerId) {
          chip.style.display = "none";
          return;
        }
        chip.style.display = "block";
        const meta = FLOWER_META_MAP[flowerId];
        const done = Boolean(ctrl.filledSlots[idx]);
        chip.textContent = `${done ? "✓ " : ""}${meta.emoji}${meta.label}`;
        chip.style.background = done ? "rgba(74,222,128,0.24)" : "rgba(255,255,255,0.09)";
        chip.style.border = done ? "1.5px solid #4ADE80" : `1px dashed ${skin.accentColor}`;
      });

      pickedPreview.textContent =
        ctrl.pickedFlowers.length > 0
          ? ctrl.pickedFlowers.map((id) => FLOWER_META_MAP[id].emoji).join(" ")
          : "待采花材";
      wrapBench.style.boxShadow = readyWrap
        ? `0 0 26px ${skin.accentColor}`
        : "0 12px 30px rgba(0,0,0,0.42)";

      for (const item of flowerButtons) {
        const isNeeded = playing && neededSet.has(item.id);
        item.button.disabled = !playing;
        item.button.style.opacity = playing ? (readyWrap ? "0.55" : "1") : "0.5";
        item.button.style.borderColor = isNeeded ? skin.accentColor : skin.themePrimary;
        item.button.style.boxShadow = isNeeded ? `0 0 10px ${skin.accentColor}` : "none";
      }

      statusBar.textContent = ctrl.statusText;
      statusBar.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.18)";
      statusBar.style.color = ctrl.statusTone === "bad" ? "#FECDD3" : "#FFFBEB";

      wrapBtn.disabled = !playing;
      wrapBtn.style.opacity = playing ? (readyWrap ? "1" : "0.68") : "0.5";
      wrapBtn.textContent = playing
        ? readyWrap
          ? "🎀 系丝带打包送出（空格 / 轻点）"
          : `还差 ${ctrl.remainingNeeded.length} 枝鲜花`
        : "准备包花";
    };

    const ctrl = new FlowerBouquetController(
      context.snapshot.rules.gameDurationSec ?? 35,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const onWrapClick = (): void => {
      if (!destroyed) ctrl.wrapBouquet();
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const flower = KEY_TO_FLOWER[e.code];
      if (flower) {
        e.preventDefault();
        ctrl.pickFlower(flower);
      } else if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        ctrl.wrapBouquet();
      }
    };

    wrapBtn.addEventListener("click", onWrapClick);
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
        skin = resolveFlowerBouquetSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        wrapBtn.removeEventListener("click", onWrapClick);
        for (const item of flowerButtons) {
          item.button.removeEventListener("click", item.handler);
        }
        win?.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_FLOWER_BOUQUET_SKIN,
  flowerBouquetEngineParamsSchema,
  engineParamsSchema,
  flowerBouquetManifest,
  resolveFlowerBouquetSkin,
  type FlowerBouquetEngineParams,
  type FlowerBouquetSkinConfig,
} from "./manifest.js";
export {
  BOUQUET_COMBO_STEP,
  BOUQUET_FOUR_FLOWER_POINTS,
  BOUQUET_MAX_COMBO_BONUS,
  BOUQUET_RECIPES,
  BOUQUET_THREE_FLOWER_POINTS,
  FLOWER_META_MAP,
  FLOWER_TYPES,
  FlowerBouquetController,
  type BouquetRecipeTemplate,
  type BouquetWrapOutcome,
  type FlowerMeta,
  type FlowerPickOutcome,
  type FlowerTypeId,
} from "./controller.js";
