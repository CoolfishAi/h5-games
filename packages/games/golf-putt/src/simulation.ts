export interface GolfPuttState {
  phase: "idle" | "playing" | "ended";
  score: number; combo: number; elapsedSec: number; durationSec: number;
  ballX: number; ballY: number; ballVx: number; ballVy: number; moving: boolean;
  holeX: number; holeY: number; bumperX: number; bumperY: number;
  bannerText: string; bannerTimer: number; rngState: number;
}
function rand(s: GolfPuttState): number { s.rngState = (s.rngState * 1664525 + 1013904223) >>> 0; return s.rngState / 0xffffffff; }
function placeHole(s: GolfPuttState): void {
  s.holeX = 180 + rand(s) * 390; s.holeY = 160 + rand(s) * 180;
  s.bumperX = 220 + rand(s) * 310; s.bumperY = 440 + rand(s) * 110;
  s.ballX = 375; s.ballY = 760; s.ballVx = 0; s.ballVy = 0; s.moving = false;
}
export function createGolfPuttState(durationSec = 30): GolfPuttState {
  const s: GolfPuttState = {
    phase: "idle", score: 0, combo: 0, elapsedSec: 0, durationSec,
    ballX: 375, ballY: 760, ballVx: 0, ballVy: 0, moving: false,
    holeX: 375, holeY: 220, bumperX: 375, bumperY: 480, bannerText: "", bannerTimer: 0, rngState: 20260564,
  };
  placeHole(s);
  return s;
}
export function startGolfPutt(s: GolfPuttState): void {
  s.phase = "playing"; s.score = 0; s.combo = 0; s.elapsedSec = 0; s.bannerText = ""; s.bannerTimer = 0; placeHole(s);
}
export function puttBall(s: GolfPuttState, targetX: number, targetY: number): boolean {
  if (s.phase !== "playing" || s.moving) return false;
  const dx = targetX - s.ballX; const dy = Math.min(-40, targetY - s.ballY);
  const dist = Math.hypot(dx, dy) || 1;
  const speed = Math.min(980, Math.max(460, dist * 1.9));
  s.ballVx = (dx / dist) * speed; s.ballVy = (dy / dist) * speed; s.moving = true;
  return true;
}
export function stepGolfPutt(s: GolfPuttState, dt: number): { scoreDelta: number; ended: boolean } {
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  let delta = 0;
  s.elapsedSec += dt;
  s.bannerTimer = Math.max(0, s.bannerTimer - dt);
  if (s.moving) {
    s.ballX += s.ballVx * dt; s.ballY += s.ballVy * dt;
    s.ballVx *= Math.pow(0.28, dt); s.ballVy *= Math.pow(0.28, dt);
    if (s.ballX < 90 || s.ballX > 660) { s.ballX = Math.max(90, Math.min(660, s.ballX)); s.ballVx = -s.ballVx * 0.8; }
    if (s.ballY < 80 || s.ballY > 840) { s.ballY = Math.max(80, Math.min(840, s.ballY)); s.ballVy = -s.ballVy * 0.8; }
    if (Math.hypot(s.ballX - s.bumperX, s.ballY - s.bumperY) < 48) {
      s.ballVy = -s.ballVy * 0.85; s.ballVx = -s.ballVx * 0.85;
    }
    if (Math.hypot(s.ballX - s.holeX, s.ballY - s.holeY) < 48) {
      s.combo += 1;
      const gain = Math.min(2000 - s.score, 25 + Math.min(15, (s.combo - 1) * 5));
      s.score = Math.min(2000, s.score + gain); delta += gain;
      s.bannerText = "进洞得分!"; s.bannerTimer = 0.7;
      placeHole(s);
    } else if (Math.hypot(s.ballVx, s.ballVy) < 35) {
      s.moving = false; s.combo = 0;
      const gain = Math.min(2000 - s.score, 5);
      s.score = Math.min(2000, s.score + gain); delta += gain;
      s.ballX = 375; s.ballY = 760;
    }
  }
  if (s.elapsedSec >= s.durationSec) { s.phase = "ended"; return { scoreDelta: delta, ended: true }; }
  return { scoreDelta: delta, ended: false };
}