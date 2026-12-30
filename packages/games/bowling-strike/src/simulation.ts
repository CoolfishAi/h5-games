export interface BowlingPin { x: number; y: number; down: boolean; }
export interface BowlingStrikeState {
  phase: "idle" | "playing" | "ended";
  score: number; combo: number; elapsedSec: number; durationSec: number;
  aimX: number; aimDir: number;
  ballX: number; ballY: number; ballVx: number; ballVy: number; rolling: boolean; resetTimer: number;
  pins: BowlingPin[]; bannerText: string; bannerTimer: number;
}
function freshPins(): BowlingPin[] {
  const pins: BowlingPin[] = [];
  const rows = [
    { y: 150, xs: [275, 342, 408, 475] },
    { y: 205, xs: [308, 375, 442] },
    { y: 260, xs: [342, 408] },
    { y: 315, xs: [375] },
  ];
  for (const r of rows) for (const x of r.xs) pins.push({ x, y: r.y, down: false });
  return pins;
}
export function createBowlingStrikeState(durationSec = 30): BowlingStrikeState {
  return {
    phase: "idle", score: 0, combo: 0, elapsedSec: 0, durationSec,
    aimX: 375, aimDir: 1, ballX: 375, ballY: 790, ballVx: 0, ballVy: 0, rolling: false, resetTimer: 0,
    pins: freshPins(), bannerText: "", bannerTimer: 0,
  };
}
export function startBowlingStrike(s: BowlingStrikeState): void {
  s.phase = "playing"; s.score = 0; s.combo = 0; s.elapsedSec = 0;
  s.ballX = 375; s.ballY = 790; s.rolling = false; s.resetTimer = 0; s.pins = freshPins(); s.bannerText = ""; s.bannerTimer = 0;
}
export function rollBowlingBall(s: BowlingStrikeState, targetX?: number): boolean {
  if (s.phase !== "playing" || s.rolling || s.resetTimer > 0) return false;
  const tx = targetX !== undefined ? Math.max(190, Math.min(560, targetX)) : s.aimX;
  const dx = tx - s.ballX; const dy = 140 - s.ballY; const len = Math.hypot(dx, dy) || 1;
  s.ballVx = (dx / len) * 980; s.ballVy = (dy / len) * 980; s.rolling = true;
  return true;
}
export function stepBowlingStrike(s: BowlingStrikeState, dt: number): { scoreDelta: number; ended: boolean } {
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  let delta = 0;
  s.elapsedSec += dt;
  s.bannerTimer = Math.max(0, s.bannerTimer - dt);
  if (s.resetTimer > 0) {
    s.resetTimer -= dt;
    if (s.resetTimer <= 0) { s.pins = freshPins(); s.ballX = 375; s.ballY = 790; }
  } else if (!s.rolling) {
    s.aimX += s.aimDir * 300 * dt;
    if (s.aimX > 530) { s.aimX = 530; s.aimDir = -1; }
    if (s.aimX < 220) { s.aimX = 220; s.aimDir = 1; }
    s.ballX = s.aimX;
  } else {
    s.ballX += s.ballVx * dt; s.ballY += s.ballVy * dt;
    let knocked = 0;
    for (const p of s.pins) {
      if (!p.down && Math.hypot(p.x - s.ballX, p.y - s.ballY) <= 58) {
        p.down = true; knocked += 1;
      }
    }
    if (knocked > 0) {
      const gain = Math.min(2000 - s.score, knocked * 10);
      s.score = Math.min(2000, s.score + gain); delta += gain;
    }
    if (s.ballY < 80) {
      s.rolling = false;
      const downCount = s.pins.filter((p) => p.down).length;
      if (downCount >= 8) {
        s.combo += 1;
        const bonus = Math.min(2000 - s.score, 25);
        s.score = Math.min(2000, s.score + bonus); delta += bonus;
        s.bannerText = downCount === 10 ? "STRIKE 全中!" : "好球连击!";
        s.bannerTimer = 0.8;
      } else {
        s.combo = 0;
      }
      s.resetTimer = 0.45;
    }
  }
  if (s.elapsedSec >= s.durationSec) { s.phase = "ended"; return { scoreDelta: delta, ended: true }; }
  return { scoreDelta: delta, ended: false };
}