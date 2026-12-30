import type { FortuneCookiePhaseState } from "./controller.js";
import type { FortuneCookieSkinConfig } from "./manifest.js";

export interface FortuneCookieViewHandle {
  readonly root: HTMLDivElement;
  sync(state: FortuneCookiePhaseState, skin: FortuneCookieSkinConfig): void;
  destroy(): void;
}

const VIEW_STYLES = `
@keyframes fc2Float {
  0%, 100% { transform: translateY(0px) rotate(-1.5deg); }
  50% { transform: translateY(-6px) rotate(1.5deg); }
}
@keyframes fc2Pulse {
  0%, 100% { transform: scale(0.98); opacity: 0.72; }
  50% { transform: scale(1.08); opacity: 0.96; }
}
@keyframes fc2SparkPop {
  0% { transform: translate(0, 0) scale(0.4); opacity: 0; }
  35% { opacity: 1; }
  100% { transform: translate(var(--tx), var(--ty)) scale(1.1); opacity: 0; }
}
.fc2-idle-bob { animation: fc2Float 3s ease-in-out infinite; }
.fc2-halo-pulse { animation: fc2Pulse 2.4s ease-in-out infinite; }
.fc2-spark-active { animation: fc2SparkPop 0.95s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
`;

const SPARK_OFFSETS: readonly { readonly tx: string; readonly ty: string; readonly delay: string }[] = [
  { tx: "-68px", ty: "-54px", delay: "0s" },
  { tx: "66px", ty: "-52px", delay: "0.1s" },
  { tx: "-78px", ty: "10px", delay: "0.2s" },
  { tx: "78px", ty: "12px", delay: "0.15s" },
  { tx: "-32px", ty: "-72px", delay: "0.25s" },
  { tx: "36px", ty: "-70px", delay: "0.05s" },
];

export function createFortuneCookieView(
  container: HTMLElement,
  onTrigger: (index?: number) => void,
): FortuneCookieViewHandle {
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.style.cssText =
    "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;user-select:none;overflow:visible;";

  const styleEl = doc.createElement("style");
  styleEl.textContent = VIEW_STYLES;
  root.appendChild(styleEl);

  const stageBtn = doc.createElement("button");
  stageBtn.type = "button";
  stageBtn.setAttribute("aria-label", "掰开幸运饼干");
  stageBtn.style.cssText =
    "position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;width:276px;height:272px;border:none;background:transparent;cursor:pointer;padding:0;outline:none;";

  const glow = doc.createElement("div");
  glow.className = "fc2-halo-pulse";
  glow.style.cssText =
    "position:absolute;top:16px;width:214px;height:214px;border-radius:999px;pointer-events:none;transition:transform 0.45s ease,opacity 0.45s ease;";
  stageBtn.appendChild(glow);

  const cookieStage = doc.createElement("div");
  cookieStage.className = "fc2-idle-bob";
  cookieStage.style.cssText =
    "position:relative;width:212px;height:192px;display:flex;align-items:center;justify-content:center;transition:transform 0.42s cubic-bezier(0.22,1,0.36,1);";
  stageBtn.appendChild(cookieStage);

  const slip = doc.createElement("div");
  slip.style.cssText =
    "position:absolute;z-index:3;top:52px;left:50%;min-width:176px;padding:8px 16px;border-radius:6px;background:linear-gradient(135deg,#fffbeb 0%,#fef3c7 55%,#fde68a 100%);border:1.5px solid #d97706;box-shadow:0 8px 24px rgba(124,45,18,0.45),inset 0 0 0 2px rgba(217,119,6,0.22);color:#9a3412;font-size:13px;font-weight:900;letter-spacing:0.08em;white-space:nowrap;pointer-events:none;opacity:0;transform:translate(-50%,16px) scaleX(0.18);transition:transform 0.55s cubic-bezier(0.22,1,0.36,1),opacity 0.35s ease;";
  slip.textContent = "鸿运当头 · 好礼即来";
  cookieStage.appendChild(slip);

  const leftHalf = doc.createElement("img");
  leftHalf.alt = "幸运饼干左半";
  leftHalf.draggable = false;
  leftHalf.style.cssText =
    "position:absolute;z-index:2;width:190px;height:190px;object-fit:contain;clip-path:inset(0 49% 0 0);filter:drop-shadow(0 12px 18px rgba(39,10,4,0.55));transition:transform 0.5s cubic-bezier(0.22,1,0.36,1);";

  const rightHalf = doc.createElement("img");
  rightHalf.alt = "幸运饼干右半";
  rightHalf.draggable = false;
  rightHalf.style.cssText =
    "position:absolute;z-index:2;width:190px;height:190px;object-fit:contain;clip-path:inset(0 0 0 49%);filter:drop-shadow(0 12px 18px rgba(39,10,4,0.55));transition:transform 0.5s cubic-bezier(0.22,1,0.36,1);";

  const fallbackBadge = doc.createElement("div");
  fallbackBadge.style.cssText =
    "position:relative;z-index:2;display:none;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:152px;height:152px;border-radius:999px;font-weight:900;font-size:17px;color:#fffbeb;border:3px solid #fde047;box-shadow:0 12px 26px rgba(39,10,4,0.48);transition:transform 0.4s ease;";
  fallbackBadge.textContent = "鎏金幸运饼干";

  let imageBroken = false;
  const handleImgError = (): void => {
    imageBroken = true;
    leftHalf.style.display = "none";
    rightHalf.style.display = "none";
    fallbackBadge.style.display = "flex";
  };
  leftHalf.onerror = handleImgError;
  rightHalf.onerror = handleImgError;

  cookieStage.appendChild(leftHalf);
  cookieStage.appendChild(rightHalf);
  cookieStage.appendChild(fallbackBadge);

  const sparks: HTMLSpanElement[] = [];
  for (const offset of SPARK_OFFSETS) {
    const spark = doc.createElement("span");
    spark.textContent = "✦";
    spark.style.cssText = `position:absolute;z-index:4;top:86px;left:50%;font-size:14px;color:#fde047;pointer-events:none;opacity:0;--tx:${offset.tx};--ty:${offset.ty};animation-delay:${offset.delay};text-shadow:0 0 8px rgba(253,224,71,0.9);`;
    cookieStage.appendChild(spark);
    sparks.push(spark);
  }

  const hint = doc.createElement("div");
  hint.textContent = "轻点鎏金饼干 · 掰开抽出好运签文";
  hint.style.cssText =
    "position:relative;margin-top:8px;padding:6px 14px;border-radius:999px;background:rgba(39,10,4,0.74);border:1px solid rgba(253,224,71,0.58);color:#fef08a;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.3);";
  stageBtn.appendChild(hint);

  stageBtn.addEventListener("click", () => {
    onTrigger();
  });

  root.appendChild(stageBtn);
  container.textContent = "";
  container.appendChild(root);

  let currentSrc = "";

  const sync = (state: FortuneCookiePhaseState, skin: FortuneCookieSkinConfig): void => {
    glow.style.background = `radial-gradient(circle, ${skin.accentColor}88 0%, ${skin.themePrimary}44 45%, rgba(0,0,0,0) 72%)`;
    fallbackBadge.style.background = `radial-gradient(circle at 35% 30%, ${skin.accentColor}, ${skin.themePrimary})`;
    fallbackBadge.style.borderColor = skin.accentColor;
    slip.style.borderColor = skin.themePrimary;
    hint.style.borderColor = `${skin.accentColor}99`;

    if (skin.cookieImage) {
      if (currentSrc !== skin.cookieImage) {
        currentSrc = skin.cookieImage;
        imageBroken = false;
        leftHalf.src = skin.cookieImage;
        rightHalf.src = skin.cookieImage;
      }
      if (!imageBroken) {
        leftHalf.style.display = "block";
        rightHalf.style.display = "block";
        fallbackBadge.style.display = "none";
      }
    } else {
      currentSrc = "";
      leftHalf.style.display = "none";
      rightHalf.style.display = "none";
      fallbackBadge.style.display = "flex";
    }

    for (const spark of sparks) {
      spark.style.color = skin.accentColor;
      if (state.kind === "animating") {
        spark.className = "fc2-spark-active";
      } else {
        spark.className = "";
        spark.style.opacity = "0";
      }
    }

    if (state.kind === "animating") {
      cookieStage.className = "";
      cookieStage.style.transform = "scale(1.06)";
      leftHalf.style.transform = "translate(-34px, 6px) rotate(-20deg)";
      rightHalf.style.transform = "translate(34px, 6px) rotate(20deg)";
      fallbackBadge.style.transform = "scale(1.08) rotate(-8deg)";
      glow.style.transform = "scale(1.32)";
      slip.textContent = "鸿运当头 · 好礼即来";
      slip.style.opacity = "1";
      slip.style.transform = "translate(-50%, -26px) scaleX(1)";
      hint.textContent = "咔嚓！鎏金签文正在展开...";
    } else if (state.kind === "revealed") {
      cookieStage.className = "";
      cookieStage.style.transform = "scale(1.03)";
      leftHalf.style.transform = "translate(-38px, 10px) rotate(-24deg)";
      rightHalf.style.transform = "translate(38px, 10px) rotate(24deg)";
      fallbackBadge.style.transform = "scale(1.04)";
      glow.style.transform = "scale(1.22)";
      slip.textContent =
        state.outcome.kind === "win" ? "鸿运当头 · 好礼即来" : "平安顺遂 · 下签必中";
      slip.style.opacity = "1";
      slip.style.transform = "translate(-50%, -28px) scaleX(1.04)";
      hint.textContent =
        state.outcome.kind === "win"
          ? "上上签已揭晓 · 惊喜好礼送上"
          : "祝福已收好 · 再次掰签赢好礼";
    } else if (state.kind === "requesting") {
      cookieStage.className = "";
      cookieStage.style.transform = "scale(0.94) rotate(-5deg)";
      leftHalf.style.transform = "translate(-4px, 0) rotate(-3deg)";
      rightHalf.style.transform = "translate(4px, 0) rotate(3deg)";
      fallbackBadge.style.transform = "scale(0.94)";
      glow.style.transform = "scale(1.06)";
      slip.style.opacity = "0";
      slip.style.transform = "translate(-50%, 14px) scaleX(0.2)";
      hint.textContent = "正在掰开幸运饼干...";
    } else {
      cookieStage.className = "fc2-idle-bob";
      cookieStage.style.transform = "scale(1)";
      leftHalf.style.transform = "translate(0, 0) rotate(0deg)";
      rightHalf.style.transform = "translate(0, 0) rotate(0deg)";
      fallbackBadge.style.transform = "scale(1)";
      glow.style.transform = "scale(1)";
      slip.style.opacity = "0";
      slip.style.transform = "translate(-50%, 16px) scaleX(0.18)";
      hint.textContent = "轻点鎏金饼干 · 掰开抽出好运签文";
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
