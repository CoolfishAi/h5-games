import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { BadmintonSmashSkinConfig } from "./manifest.js";
import {
  AI_X,
  COURT_FLOOR_Y,
  NET_TOP_Y,
  NET_X,
  PLAYER_X,
  SMASH_GOOD_R,
  SMASH_PERFECT_R,
  SMASH_ZONE_X,
  SMASH_ZONE_Y,
  type BadmintonSmashState,
} from "./simulation.js";

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawAthlete(
  ctx: CanvasRenderingContext2D,
  x: number,
  facingRight: boolean,
  jerseyColor: string,
  accentColor: string,
  swingRatio: number,
): void {
  ctx.save();
  ctx.translate(x, COURT_FLOOR_Y);

  // Floor shadow
  ctx.fillStyle = "rgba(8, 17, 43, 0.5)";
  ctx.beginPath();
  ctx.ellipse(0, 4, 42, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  const dir = facingRight ? 1 : -1;
  ctx.scale(dir, 1);

  // Legs
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-8, -56);
  ctx.lineTo(-20, -4);
  ctx.moveTo(10, -56);
  ctx.lineTo(24, -4);
  ctx.stroke();

  // Torso jersey
  drawRoundedRectPath(ctx, -20, -118, 40, 64, 14);
  ctx.fillStyle = jerseyColor;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#F8FAFC";
  ctx.stroke();

  // Head + headband
  ctx.beginPath();
  ctx.arc(0, -138, 18, 0, Math.PI * 2);
  ctx.fillStyle = "#FED7AA";
  ctx.fill();
  ctx.fillStyle = accentColor;
  ctx.fillRect(-17, -148, 34, 6);

  // Swinging arm + neon badminton racket
  ctx.save();
  ctx.translate(14, -104);
  const baseAngle = -1.25;
  const swingArc = swingRatio > 0 ? Math.sin(swingRatio * Math.PI) * 1.65 : 0;
  ctx.rotate(baseAngle + swingArc);

  ctx.strokeStyle = "#FED7AA";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(34, -22);
  ctx.stroke();

  // Racket shaft
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(34, -22);
  ctx.lineTo(74, -48);
  ctx.stroke();

  // Racket head
  ctx.save();
  ctx.translate(92, -60);
  ctx.rotate(-0.56);
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 16, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(250, 204, 21, 0.22)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accentColor;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

function drawShuttlecock(
  ctx: CanvasRenderingContext2D,
  state: BadmintonSmashState,
  skin: BadmintonSmashSkinConfig,
  img?: AssetImageLike,
): void {
  const sh = state.shuttle;
  if (sh.phase === "waiting") return;

  // Parabolic glow trail
  for (let i = 1; i < sh.trail.length; i += 1) {
    const prev = sh.trail[i - 1]!;
    const curr = sh.trail[i]!;
    ctx.save();
    ctx.globalAlpha = Math.max(0, curr.alpha * 0.72);
    ctx.strokeStyle = sh.blazing ? skin.accentColor : "#60A5FA";
    ctx.lineWidth = sh.blazing ? 9 * (i / sh.trail.length) : 5 * (i / sh.trail.length);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(curr.x, curr.y);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(sh.x, sh.y);
  const angle = Math.atan2(sh.vy, sh.vx);
  ctx.rotate(angle);

  if (sh.blazing) {
    const fireGlow = ctx.createRadialGradient(0, 0, 4, 0, 0, 38);
    fireGlow.addColorStop(0, "rgba(250, 204, 21, 0.85)");
    fireGlow.addColorStop(0.55, "rgba(249, 115, 22, 0.5)");
    fireGlow.addColorStop(1, "rgba(249, 115, 22, 0)");
    ctx.fillStyle = fireGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  if (img) {
    ctx.drawImage(img as CanvasImageSource, -28, -28, 56, 56);
  } else {
    // Feathered cone skirt trailing behind cork nose
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-22, -16);
    ctx.lineTo(-18, 0);
    ctx.lineTo(-22, 16);
    ctx.closePath();
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();

    // Cork nose
    ctx.beginPath();
    ctx.arc(10, 0, 9, 0, Math.PI * 2);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
  }
  ctx.restore();
}

export function renderBadmintonSmash(
  ctx: CanvasRenderingContext2D,
  state: BadmintonSmashState,
  skin: BadmintonSmashSkinConfig,
  img?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  ctx.save();
  if (state.shakeTimer > 0) {
    const mag = 10 * (state.shakeTimer / 0.24);
    ctx.translate(
      Math.sin(state.elapsedSec * 105) * mag,
      Math.cos(state.elapsedSec * 88) * mag * 0.65,
    );
  }

  // Blue neon stadium backdrop tinted by active skin
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 900);
  bgGrad.addColorStop(0, skin.themeBgTop);
  bgGrad.addColorStop(0.68, "rgba(15, 23, 42, 0.86)");
  bgGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 750, 900);

  // Arena overhead spotlight cones
  ctx.save();
  ctx.globalAlpha = 0.16;
  for (const sx of [185, 565]) {
    const spot = ctx.createLinearGradient(sx, 80, sx, COURT_FLOOR_Y);
    spot.addColorStop(0, skin.themePrimary);
    spot.addColorStop(1, "rgba(59, 130, 246, 0)");
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.moveTo(sx - 30, 80);
    ctx.lineTo(sx + 30, 80);
    ctx.lineTo(sx + 185, COURT_FLOOR_Y);
    ctx.lineTo(sx - 185, COURT_FLOOR_Y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Court floor deck
  const floorGrad = ctx.createLinearGradient(0, COURT_FLOOR_Y, 0, 900);
  floorGrad.addColorStop(0, skin.themePrimary);
  floorGrad.addColorStop(0.32, skin.themeBgTop);
  floorGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, COURT_FLOOR_Y, 750, 900 - COURT_FLOOR_Y);

  // Neon court baseline & sideline markings
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(36, COURT_FLOOR_Y);
  ctx.lineTo(714, COURT_FLOOR_Y);
  ctx.stroke();

  ctx.strokeStyle = "rgba(250, 204, 21, 0.45)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(85, COURT_FLOOR_Y + 24);
  ctx.lineTo(665, COURT_FLOOR_Y + 24);
  ctx.stroke();

  // Center badminton net & mesh
  ctx.strokeStyle = "rgba(226, 232, 240, 0.42)";
  ctx.lineWidth = 1.6;
  for (let ny = NET_TOP_Y + 14; ny < COURT_FLOOR_Y; ny += 18) {
    ctx.beginPath();
    ctx.moveTo(NET_X - 10, ny);
    ctx.lineTo(NET_X + 10, ny);
    ctx.stroke();
  }
  ctx.strokeStyle = "#F8FAFC";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(NET_X, NET_TOP_Y);
  ctx.lineTo(NET_X, COURT_FLOOR_Y + 6);
  ctx.stroke();
  ctx.fillStyle = skin.accentColor;
  ctx.fillRect(NET_X - 11, NET_TOP_Y - 4, 22, 10);

  // Golden Smash Target Ring on player's side
  const inPerfect =
    state.shuttle.phase === "incoming" &&
    Math.hypot(state.shuttle.x - SMASH_ZONE_X, state.shuttle.y - SMASH_ZONE_Y) <= SMASH_PERFECT_R;
  const inGood =
    state.shuttle.phase === "incoming" &&
    Math.hypot(state.shuttle.x - SMASH_ZONE_X, state.shuttle.y - SMASH_ZONE_Y) <= SMASH_GOOD_R;

  ctx.save();
  // Outer good-hit guide ring
  ctx.beginPath();
  ctx.arc(SMASH_ZONE_X, SMASH_ZONE_Y, SMASH_GOOD_R, 0, Math.PI * 2);
  ctx.strokeStyle = inGood ? "rgba(56, 189, 248, 0.58)" : "rgba(148, 163, 184, 0.25)";
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner Golden Smash Ring
  const pulse = 1 + Math.sin(state.elapsedSec * 7.5) * 0.05;
  const ringR = SMASH_PERFECT_R * (inPerfect ? 1.08 : pulse);
  const ringGrad = ctx.createRadialGradient(SMASH_ZONE_X, SMASH_ZONE_Y, 8, SMASH_ZONE_X, SMASH_ZONE_Y, ringR + 12);
  ringGrad.addColorStop(0, inPerfect ? "rgba(250, 204, 21, 0.55)" : "rgba(250, 204, 21, 0.2)");
  ringGrad.addColorStop(1, "rgba(250, 204, 21, 0)");
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(SMASH_ZONE_X, SMASH_ZONE_Y, ringR + 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(SMASH_ZONE_X, SMASH_ZONE_Y, ringR, 0, Math.PI * 2);
  ctx.strokeStyle = inPerfect ? "#FEF08A" : skin.accentColor;
  ctx.lineWidth = inPerfect ? 6 : 4;
  ctx.stroke();

  ctx.fillStyle = inPerfect ? "#FEF08A" : "rgba(254, 240, 138, 0.85)";
  ctx.font = "800 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(inPerfect ? "暴扣!" : "黄金扣杀区", SMASH_ZONE_X, SMASH_ZONE_Y - ringR - 14);
  ctx.restore();

  // Athletes (AI opponent left, player right)
  drawAthlete(ctx, AI_X, true, "#64748B", "#38BDF8", state.aiSwingTimer / 0.24);
  drawAthlete(ctx, PLAYER_X, false, skin.themePrimary, skin.accentColor, state.swingTimer / 0.25);

  // Shuttlecock
  drawShuttlecock(ctx, state, skin, img);

  // Expanding shockwave rings
  for (const r of state.rings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, r.timer / r.maxTimer);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }

  // Sparks
  for (const sp of state.sparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sp.timer / sp.maxTimer);
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Popups
  for (const pop of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.timer / (pop.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(8, 17, 43, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 185, 200, 380, 68, 22);
    ctx.fillStyle = "rgba(8, 17, 43, 0.86)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 235);
  }

  // Bottom hint
  ctx.fillStyle = "rgba(226, 232, 240, 0.86)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("羽球飞入黄金扣杀圈时轻触屏幕 / 按空格暴扣", 375, 845);

  ctx.restore();
}
