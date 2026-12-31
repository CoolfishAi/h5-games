import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { DroneDeliverySkinConfig } from "./manifest.js";
import {
  DRONE_Y,
  LANDING_Y,
  PARCEL_GRAVITY,
  PARCEL_INITIAL_VY,
  type DeliveryParcel,
  type DroneDeliverySimulation,
  type RooftopBeacon,
} from "./simulation.js";

function drawDrone(
  ctx: CanvasRenderingContext2D,
  sim: DroneDeliverySimulation,
  skin: DroneDeliverySkinConfig,
  droneImg?: AssetImageLike,
): void {
  ctx.save();
  ctx.translate(sim.droneX, DRONE_Y);
  ctx.rotate(sim.droneTilt);

  // Subtle downward cyan searchlight cone
  const beamGrad = ctx.createLinearGradient(0, 18, 0, 180);
  beamGrad.addColorStop(0, "rgba(6, 182, 212, 0.28)");
  beamGrad.addColorStop(1, "rgba(6, 182, 212, 0)");
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(-24, 18);
  ctx.lineTo(24, 18);
  ctx.lineTo(64, 180);
  ctx.lineTo(-64, 180);
  ctx.closePath();
  ctx.fill();

  if (isDrawableImage(droneImg)) {
    ctx.drawImage(droneImg, -68, -48, 136, 96);
    ctx.restore();
    return;
  }

  // Rotor arms & spinning neon discs
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-54, -4);
  ctx.lineTo(54, -4);
  ctx.stroke();

  const spinPulse = 0.65 + 0.35 * Math.sin(sim.elapsedSec * 52);
  for (const rx of [-54, 54]) {
    ctx.fillStyle = `rgba(34, 211, 238, ${0.35 + spinPulse * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(rx, -12, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Central chassis hull
  drawRoundedRectPath(ctx, -34, -18, 68, 32, 14);
  const hullGrad = ctx.createLinearGradient(-34, -18, 34, 14);
  hullGrad.addColorStop(0, "#E2E8F0");
  hullGrad.addColorStop(0.5, skin.themePrimary);
  hullGrad.addColorStop(1, "#0F172A");
  ctx.fillStyle = hullGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Glowing core eye
  ctx.beginPath();
  ctx.arc(0, -2, 8, 0, Math.PI * 2);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();

  // Ready parcel clamped under drone
  if (sim.dropCooldown <= 0) {
    drawRoundedRectPath(ctx, -14, 14, 28, 22, 5);
    ctx.fillStyle = "#F43F5E";
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(-3, 14, 6, 22);
    ctx.fillRect(-14, 22, 28, 5);
  }
  ctx.restore();
}

function drawParcel(
  ctx: CanvasRenderingContext2D,
  parcel: DeliveryParcel,
  skin: DroneDeliverySkinConfig,
): void {
  ctx.save();
  ctx.translate(parcel.x, parcel.y);
  ctx.rotate(parcel.angle);

  // Small neon parachute canopy stabilizing parcel
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-14, -12);
  ctx.lineTo(-18, -28);
  ctx.moveTo(14, -12);
  ctx.lineTo(18, -28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -26, 20, Math.PI, 0);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Ribbon gift box
  drawRoundedRectPath(ctx, -16, -12, 32, 26, 6);
  ctx.fillStyle = parcel.ribbonColor;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.fillStyle = skin.accentColor;
  ctx.fillRect(-4, -12, 8, 26);
  ctx.fillRect(-16, -2, 32, 6);
  ctx.restore();
}

function drawBeacon(
  ctx: CanvasRenderingContext2D,
  beacon: RooftopBeacon,
  skin: DroneDeliverySkinConfig,
): void {
  const padColor = beacon.express ? skin.accentColor : skin.themePrimary;
  ctx.save();

  // Rooftop building silhouette base
  drawRoundedRectPath(
    ctx,
    beacon.x - beacon.halfWidth - 8,
    beacon.y + 4,
    (beacon.halfWidth + 8) * 2,
    118,
    10,
  );
  ctx.fillStyle = "#0F172A";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = padColor;
  ctx.stroke();

  // Lit building windows
  ctx.fillStyle = beacon.express
    ? "rgba(250, 204, 21, 0.34)"
    : "rgba(6, 182, 212, 0.3)";
  for (let wx = -beacon.halfWidth + 10; wx <= beacon.halfWidth - 22; wx += 26) {
    ctx.fillRect(beacon.x + wx, beacon.y + 24, 14, 18);
    ctx.fillRect(beacon.x + wx, beacon.y + 52, 14, 18);
  }

  // Upward holographic landing beacon beam
  const beamH = beacon.flashTimer > 0 ? 110 : 62;
  const beamGrad = ctx.createLinearGradient(0, beacon.y, 0, beacon.y - beamH);
  beamGrad.addColorStop(
    0,
    beacon.express ? "rgba(250, 204, 21, 0.45)" : "rgba(6, 182, 212, 0.42)",
  );
  beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = beamGrad;
  ctx.fillRect(
    beacon.x - beacon.halfWidth,
    beacon.y - beamH,
    beacon.halfWidth * 2,
    beamH,
  );

  // Outer landing deck bar
  drawRoundedRectPath(
    ctx,
    beacon.x - beacon.halfWidth,
    beacon.y - 8,
    beacon.halfWidth * 2,
    16,
    8,
  );
  ctx.fillStyle = beacon.flashTimer > 0 ? "#FFFFFF" : padColor;
  ctx.fill();

  // Inner bullseye zone
  drawRoundedRectPath(
    ctx,
    beacon.x - beacon.bullseyeRadius,
    beacon.y - 10,
    beacon.bullseyeRadius * 2,
    20,
    10,
  );
  ctx.fillStyle = beacon.express ? "#F43F5E" : skin.accentColor;
  ctx.fill();

  // Beacon label
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 15px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(beacon.express ? "VIP +40" : "靶心 +30", beacon.x, beacon.y - 24);

  ctx.restore();
}

export function renderDroneDelivery(
  ctx: CanvasRenderingContext2D,
  sim: DroneDeliverySimulation,
  skin: DroneDeliverySkinConfig,
  droneImg?: AssetImageLike,
  bgImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  drawBackdrop(ctx, {
    width: 750,
    height: 900,
    topColor: skin.themeBgTop,
    bottomColor: skin.themeBgBottom,
    bgImage: isDrawableImage(bgImg) ? bgImg : undefined,
    overlayColor: "rgba(6, 13, 30, 0.34)",
  });

  ctx.save();

  // Distant cyberpunk city skyline silhouettes
  const towers: readonly [number, number, number][] = [
    [22, 86, 260],
    [120, 74, 310],
    [214, 96, 240],
    [340, 82, 290],
    [452, 102, 250],
    [572, 78, 320],
    [664, 72, 260],
  ];
  ctx.fillStyle = "rgba(15, 23, 42, 0.56)";
  for (const [bx, bw, bh] of towers) {
    ctx.fillRect(bx, 900 - bh, bw, bh);
  }

  // Animated crosswind streaks in mid-air
  const windMag = Math.abs(sim.windForce);
  if (windMag > 10) {
    const dir = sim.windForce >= 0 ? 1 : -1;
    ctx.strokeStyle =
      windMag > 90
        ? "rgba(250, 204, 21, 0.38)"
        : "rgba(103, 232, 249, 0.32)";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 8; i += 1) {
      const y = 265 + i * 56;
      const offset = ((sim.elapsedSec * sim.windForce * 1.9 + i * 117) % 780 + 780) % 780;
      const len = 36 + windMag * 0.35;
      ctx.beginPath();
      ctx.moveTo(offset - dir * len, y);
      ctx.lineTo(offset, y);
      ctx.stroke();
    }
  }

  // Crosswind Indicator HUD bar
  drawRoundedRectPath(ctx, 215, 92, 320, 44, 22);
  ctx.fillStyle = "rgba(6, 13, 30, 0.84)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();
  const windLevel = Math.round(windMag / 16);
  const windArrow =
    windMag < 14 ? "微风平稳" : sim.windForce > 0 ? `侧风 → ${windLevel}级` : `← 侧风 ${windLevel}级`;
  ctx.fillStyle = windMag > 90 ? skin.accentColor : "#E0F2FE";
  ctx.font = "900 18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(windArrow, 375, 114);

  // Wind-curved drop prediction dots under drone
  if (sim.phase === "playing") {
    ctx.fillStyle = skin.accentColor;
    for (let i = 1; i <= 9; i += 1) {
      const t = i * 0.11;
      const px =
        sim.droneX +
        sim.droneVx * 0.18 * t +
        0.5 * sim.windForce * 0.95 * t * t;
      const py =
        DRONE_Y + 26 + PARCEL_INITIAL_VY * t + 0.5 * PARCEL_GRAVITY * t * t;
      if (py >= LANDING_Y - 12) break;
      ctx.save();
      ctx.globalAlpha = Math.max(0.16, 0.85 - i * 0.08);
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Rooftop landing beacons
  for (const beacon of sim.beacons) {
    drawBeacon(ctx, beacon, skin);
  }

  // Falling parcels
  for (const parcel of sim.parcels) {
    drawParcel(ctx, parcel, skin);
  }

  // Neon player drone
  drawDrone(ctx, sim, skin, droneImg);

  particles?.render(ctx);

  // Score popups
  for (const p of sim.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(6, 13, 30, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Combo banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 185, 388, 380, 70, 22);
    ctx.fillStyle = "rgba(6, 13, 30, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 423);
  }

  // Guidance footer
  ctx.fillStyle = "rgba(226, 232, 240, 0.85)";
  ctx.font = "700 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("滑动操控无人机对抗侧风 · 点击屏幕或按空格空投礼盒", 375, 874);

  ctx.restore();
}
