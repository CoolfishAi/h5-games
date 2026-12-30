export interface IceHockeyState {
  phase: "idle" | "playing" | "ended";
  score: number; combo: number; elapsedSec: number; durationSec: number;
  puckX: number; puckY: number; puckVx: number; puckVy: number;
  playerX: number; aiX: number; bannerText: string; bannerTimer: number;
}
export function createIceHockeyState(durationSec = 30): IceHockeyState {
  return { phase: "idle", score: 0, combo: 0, elapsedSec: 0, durationSec, puckX: 375, puckY: 450, puckVx: 260, puckVy: -360, playerX: 375, aiX: 375, bannerText: "", bannerTimer: 0 };
}
export function startIceHockey(s: IceHockeyState): void {
  s.phase = "playing"; s.score = 0; s.combo = 0; s.elapsedSec = 0; s.puckX = 375; s.puckY = 450; s.puckVx = 250; s.puckVy = -380; s.playerX = 375; s.aiX = 375; s.bannerText = ""; s.bannerTimer = 0;
}
export function moveIcePaddle(s: IceHockeyState, lx: number): void { s.playerX = Math.max(120, Math.min(630, lx)); }
export function stepIceHockey(s: IceHockeyState, dt: number): { scoreDelta: number; ended: boolean } {
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  let delta = 0; s.elapsedSec += dt; s.bannerTimer = Math.max(0, s.bannerTimer - dt);
  s.puckX += s.puckVx * dt; s.puckY += s.puckVy * dt;
  if (s.puckX < 65 || s.puckX > 685) { s.puckX = Math.max(65, Math.min(685, s.puckX)); s.puckVx = -s.puckVx; }
  s.aiX += (s.puckX - s.aiX) * Math.min(1, dt * 3.2);
  if (s.puckY > 745 && s.puckY < 795 && Math.abs(s.puckX - s.playerX) < 88 && s.puckVy > 0) {
    s.puckVy = -Math.max(420, Math.abs(s.puckVy));
    s.puckVx += (s.puckX - s.playerX) * 4.5;
    const gain = Math.min(2000 - s.score, 5);
    s.score = Math.min(2000, s.score + gain); delta += gain;
  }
  if (s.puckY < 135 && s.puckY > 95 && Math.abs(s.puckX - s.aiX) < 76 && s.puckVy < 0) {
    s.puckVy = Math.abs(s.puckVy);
  }
  if (s.puckY < 50) {
    s.combo += 1;
    const gain = Math.min(2000 - s.score, 25);
    s.score = Math.min(2000, s.score + gain); delta += gain;
    s.bannerText = "GOAL 得分!"; s.bannerTimer = 0.65;
    s.puckX = 375; s.puckY = 450; s.puckVx = s.puckVx > 0 ? -240 : 240; s.puckVy = 360;
  } else if (s.puckY > 855) {
    s.combo = 0; s.puckX = 375; s.puckY = 450; s.puckVx = 240; s.puckVy = -360;
  }
  if (s.elapsedSec >= s.durationSec) { s.phase = "ended"; return { scoreDelta: delta, ended: true }; }
  return { scoreDelta: delta, ended: false };
}