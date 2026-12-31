import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { GashaponState } from "./controller.js";
import type { GashaponSkinConfig } from "./manifest.js";

const GASHAPON_CSS = `
.gp-gsh-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 6px;
  box-sizing: border-box;
  border-radius: 20px;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
}
.gp-gsh-stage *, .gp-gsh-stage *::before, .gp-gsh-stage *::after { box-sizing: border-box; }
.gp-gsh-machine {
  position: relative;
  width: 266px;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.gp-gsh-lid {
  width: 144px;
  height: 22px;
  border-radius: 999px 999px 10px 10px;
  background: linear-gradient(180deg, #fff1f2 0%, var(--gsh-primary, #fb7185) 70%, #e11d48 100%);
  border: 2.5px solid #fffbeb;
  box-shadow: 0 4px 10px rgba(190, 24, 93, 0.28);
  z-index: 3;
}
.gp-gsh-dome {
  position: relative;
  width: 228px;
  height: 196px;
  margin-top: -8px;
  border-radius: 50% 50% 42% 42% / 52% 52% 44% 44%;
  background: radial-gradient(circle at 30% 24%, rgba(255, 255, 255, 0.86) 0%, rgba(255, 255, 255, 0.36) 36%, rgba(224, 242, 254, 0.3) 76%, rgba(251, 207, 232, 0.42) 100%);
  border: 3.5px solid rgba(255, 255, 255, 0.92);
  box-shadow:
    inset 0 -14px 24px rgba(244, 114, 182, 0.26),
    inset 10px 10px 20px rgba(255, 255, 255, 0.72),
    0 12px 26px rgba(15, 23, 42, 0.2);
  overflow: hidden;
  z-index: 2;
}
.gp-gsh-dome::after {
  content: "";
  position: absolute;
  top: 16px;
  left: 24px;
  width: 44px;
  height: 82px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0));
  transform: rotate(22deg);
  pointer-events: none;
  z-index: 4;
}
.gp-gsh-ball {
  position: absolute;
  width: 54px;
  height: 54px;
  object-fit: contain;
  filter: drop-shadow(0 4px 6px rgba(15, 23, 42, 0.2));
  transition: transform 0.25s ease;
  animation: gsh-bob 3s ease-in-out infinite;
}
.gp-gsh-tumbling .gp-gsh-ball {
  animation: gsh-tumble 0.38s ease-in-out infinite alternate;
}
.gp-gsh-collar {
  width: 196px;
  height: 16px;
  margin-top: -8px;
  border-radius: 999px;
  background: linear-gradient(180deg, #fef08a 0%, var(--gsh-accent, #fbbf24) 70%, #d97706 100%);
  border: 2px solid #fffbeb;
  z-index: 3;
}
.gp-gsh-body {
  position: relative;
  width: 236px;
  padding: 14px 16px 14px;
  margin-top: -4px;
  border-radius: 18px 18px 28px 28px;
  background: linear-gradient(180deg, var(--gsh-primary, #fb7185) 0%, #f43f5e 68%, #be123c 100%);
  background-size: cover;
  background-position: center;
  border: 3px solid #fffbeb;
  box-shadow:
    0 10px 0 #9f1239,
    0 18px 34px rgba(159, 18, 57, 0.36);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  z-index: 2;
}
.gp-gsh-crank-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.gp-gsh-crank-btn {
  width: 68px;
  height: 68px;
  border-radius: 50%;
  border: 3px solid #fffbeb;
  background: radial-gradient(circle at 35% 30%, #ffffff 0%, #fef08a 52%, var(--gsh-accent, #fbbf24) 100%);
  box-shadow: 0 5px 0 #b45309, 0 8px 16px rgba(0, 0, 0, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  touch-action: manipulation;
  padding: 0;
  transition: transform 0.14s ease;
}
.gp-gsh-crank-btn:active:not(:disabled) { transform: scale(0.94); }
.gp-gsh-crank-btn:disabled { cursor: default; }
.gp-gsh-crank-bar {
  width: 44px;
  height: 14px;
  border-radius: 999px;
  background: linear-gradient(180deg, #fffbeb 0%, #f59e0b 100%);
  border: 2px solid #92400e;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.25);
  transition: transform 0.7s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.gp-gsh-tumbling .gp-gsh-crank-bar {
  animation: gsh-crank-spin 0.48s linear infinite;
}
.gp-gsh-crank-label {
  font-size: 10px;
  font-weight: 900;
  color: #fffbeb;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
}
.gp-gsh-chute {
  position: relative;
  flex: 1;
  height: 82px;
  border-radius: 16px;
  background: linear-gradient(180deg, #4c0519 0%, #881337 100%);
  border: 2.5px solid #fde68a;
  box-shadow: inset 0 8px 16px rgba(0, 0, 0, 0.55);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4px;
  overflow: hidden;
}
.gp-gsh-chute-idle {
  font-size: 11px;
  font-weight: 800;
  color: #fecdd3;
  text-align: center;
}
.gp-gsh-drop-ball {
  width: 48px;
  height: 48px;
  object-fit: contain;
  display: none;
  animation: gsh-drop 0.5s cubic-bezier(0.22, 1.4, 0.36, 1) forwards;
}
.gp-gsh-revealed-card {
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  animation: gsh-pop 0.36s ease-out forwards;
}
.gp-gsh-revealed-thumb {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  object-fit: cover;
  border: 2px solid #fde047;
}
.gp-gsh-revealed-badge {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: none;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  background: rgba(254, 240, 138, 0.2);
  border: 1.5px solid rgba(253, 224, 71, 0.65);
}
.gp-gsh-revealed-name {
  font-size: 10px;
  font-weight: 900;
  color: #fef08a;
  max-width: 106px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@keyframes gsh-bob {
  0%, 100% { transform: translateY(0) rotate(-4deg); }
  50% { transform: translateY(-4px) rotate(4deg); }
}
@keyframes gsh-tumble {
  0% { transform: translate(-8px, -16px) rotate(-28deg); }
  50% { transform: translate(10px, -28px) rotate(22deg); }
  100% { transform: translate(-4px, 4px) rotate(12deg); }
}
@keyframes gsh-crank-spin {
  to { transform: rotate(360deg); }
}
@keyframes gsh-drop {
  0% { transform: translateY(-56px) scale(0.7); opacity: 0; }
  100% { transform: translateY(0) scale(1); opacity: 1; }
}
@keyframes gsh-pop {
  0% { transform: scale(0.6); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
`;

const CAPSULE_SLOTS: readonly {
  readonly left: number;
  readonly top: number;
  readonly hue: number;
  readonly delay: number;
}[] = [
  { left: 16, top: 126, hue: 0, delay: 0.0 },
  { left: 62, top: 132, hue: 190, delay: 0.2 },
  { left: 112, top: 130, hue: 46, delay: 0.4 },
  { left: 156, top: 124, hue: 275, delay: 0.1 },
  { left: 34, top: 82, hue: 140, delay: 0.3 },
  { left: 84, top: 86, hue: 325, delay: 0.5 },
  { left: 134, top: 80, hue: 210, delay: 0.25 },
  { left: 86, top: 44, hue: 35, delay: 0.6 },
];

export interface GashaponView {
  applySkin(skin: GashaponSkinConfig): void;
  renderState(state: GashaponState): void;
  destroy(): void;
}

export function createGashaponView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: GashaponSkinConfig;
  readonly initialState: GashaponState;
  readonly onTurnCrank: () => void;
}): GashaponView {
  const doc = options.container.ownerDocument;
  let skin = options.initialSkin;
  let state = options.initialState;

  const stage = doc.createElement("div");
  stage.className = "gp-gsh-stage";
  stage.dataset["role"] = "gashapon-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = GASHAPON_CSS;
  stage.appendChild(styleEl);

  const machine = doc.createElement("div");
  machine.className = "gp-gsh-machine";

  const lid = doc.createElement("div");
  lid.className = "gp-gsh-lid";

  const dome = doc.createElement("div");
  dome.className = "gp-gsh-dome";

  const ballErrorHandlers: Array<{ readonly img: HTMLImageElement; readonly handler: () => void }> = [];
  const balls: HTMLImageElement[] = CAPSULE_SLOTS.map((slot) => {
    const ball = doc.createElement("img");
    ball.className = "gp-gsh-ball";
    ball.alt = "";
    ball.draggable = false;
    ball.style.left = `${slot.left}px`;
    ball.style.top = `${slot.top}px`;
    ball.style.animationDelay = `${slot.delay}s`;
    ball.style.filter = `hue-rotate(${slot.hue}deg) drop-shadow(0 4px 6px rgba(15, 23, 42, 0.2))`;
    const onBallError = (): void => {
      ball.style.display = "none";
    };
    ball.addEventListener("error", onBallError);
    ballErrorHandlers.push({ img: ball, handler: onBallError });
    dome.appendChild(ball);
    return ball;
  });

  const collar = doc.createElement("div");
  collar.className = "gp-gsh-collar";

  const body = doc.createElement("div");
  body.className = "gp-gsh-body";

  const crankWrap = doc.createElement("div");
  crankWrap.className = "gp-gsh-crank-wrap";
  const crankBtn = doc.createElement("button");
  crankBtn.type = "button";
  crankBtn.className = "gp-gsh-crank-btn";
  crankBtn.dataset["role"] = "gashapon-crank";
  crankBtn.setAttribute("aria-label", "扭动扭蛋开关");
  const crankBar = doc.createElement("span");
  crankBar.className = "gp-gsh-crank-bar";
  crankBtn.appendChild(crankBar);
  const crankLabel = doc.createElement("span");
  crankLabel.className = "gp-gsh-crank-label";
  crankLabel.textContent = "点击扭蛋";
  crankWrap.append(crankBtn, crankLabel);

  const chute = doc.createElement("div");
  chute.className = "gp-gsh-chute";
  const chuteIdle = doc.createElement("span");
  chuteIdle.className = "gp-gsh-chute-idle";
  chuteIdle.textContent = "出蛋口 · 扭出惊喜";
  const dropBall = doc.createElement("img");
  dropBall.className = "gp-gsh-drop-ball";
  dropBall.alt = "掉落扭蛋";
  const onDropBallError = (): void => {
    dropBall.style.display = "none";
  };
  dropBall.addEventListener("error", onDropBallError);
  const revealedCard = doc.createElement("div");
  revealedCard.className = "gp-gsh-revealed-card";
  const revealedThumb = doc.createElement("img");
  revealedThumb.className = "gp-gsh-revealed-thumb";
  revealedThumb.alt = "";
  const revealedBadge = doc.createElement("span");
  revealedBadge.className = "gp-gsh-revealed-badge";
  revealedBadge.textContent = "🎁";
  const onRevealedThumbError = (): void => {
    revealedThumb.style.display = "none";
    revealedBadge.style.display = "inline-flex";
  };
  revealedThumb.addEventListener("error", onRevealedThumbError);
  const revealedName = doc.createElement("span");
  revealedName.className = "gp-gsh-revealed-name";
  revealedCard.append(revealedThumb, revealedBadge, revealedName);
  chute.append(chuteIdle, dropBall, revealedCard);

  body.append(crankWrap, chute);
  machine.append(lid, dome, collar, body);
  stage.appendChild(machine);

  const onCrankClick = (): void => {
    options.onTurnCrank();
  };
  crankBtn.addEventListener("click", onCrankClick);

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
    stage.style.setProperty("--gsh-primary", skin.themePrimary);
    stage.style.setProperty("--gsh-accent", skin.accentColor);

    if (skin.machineImage.trim().length > 0) {
      const escaped = skin.machineImage.replace(/["'()\\\r\n]/g, (c) =>
        encodeURIComponent(c),
      );
      body.style.backgroundImage = `url("${escaped}")`;
    } else {
      body.style.backgroundImage = "";
    }

    const capsuleUrl =
      skin.capsuleImage.trim() || "/assets/nano-banana/gashapon-capsule.png";
    for (const ball of balls) {
      if (ball.getAttribute("src") !== capsuleUrl) {
        ball.style.display = "block";
        ball.src = capsuleUrl;
      }
    }
    if (dropBall.getAttribute("src") !== capsuleUrl) {
      dropBall.src = capsuleUrl;
    }

    const busy = state.kind === "requesting" || state.kind === "dispensing";
    crankBtn.disabled = busy;
    machine.className = busy
      ? "gp-gsh-machine gp-gsh-tumbling"
      : "gp-gsh-machine";
    crankLabel.textContent = busy ? "摇蛋中..." : "点击扭蛋";

    if (state.kind === "dispensing") {
      chuteIdle.style.display = "none";
      dropBall.style.display = "block";
      revealedCard.style.display = "none";
    } else if (state.kind === "revealed") {
      chuteIdle.style.display = "none";
      dropBall.style.display = "none";
      revealedCard.style.display = "flex";
      if (state.outcome.kind === "win") {
        revealedName.textContent = state.outcome.record.prizeName;
        if (state.outcome.record.prizeImageUrl) {
          revealedThumb.src = state.outcome.record.prizeImageUrl;
          revealedThumb.style.display = "block";
          revealedBadge.style.display = "none";
        } else {
          revealedThumb.style.display = "none";
          revealedBadge.style.display = "inline-flex";
        }
      } else {
        revealedName.textContent = state.outcome.prizeName;
        revealedThumb.style.display = "none";
        revealedBadge.style.display = "none";
      }
    } else {
      chuteIdle.style.display = "block";
      dropBall.style.display = "none";
      revealedCard.style.display = "none";
    }
  };

  paint();

  return {
    applySkin(nextSkin: GashaponSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: GashaponState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      crankBtn.removeEventListener("click", onCrankClick);
      dropBall.removeEventListener("error", onDropBallError);
      revealedThumb.removeEventListener("error", onRevealedThumbError);
      for (const entry of ballErrorHandlers) {
        entry.img.removeEventListener("error", entry.handler);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
