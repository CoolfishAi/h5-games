export interface RunEntity { x: number; y: number; kind: "seed" | "hurdle"; taken: boolean; }
export interface HamsterRunState {
  phase: "idle" | "playing" | "ended";
  score: number; combo: number; elapsedSec: number; durationSec: number;
  groundY: number; y: number; vy: number; hurtFlash: number;
  entities: RunEntity[]; spawnTimer: number; rngState: number;
}
function rand(s: HamsterRunState): number { s.rngState = (s.rngState * 1664525 + 1013904223) >>> 0; return s.rngState / 0xffffffff; }
export function createHamsterRunState(durationSec = 25): HamsterRunState {
  return { phase: "idle", score: 0, combo: 0, elapsedSec: 0, durationSec, groundY: 690, y: 690, vy: 0, hurtFlash: 0, entities: [], spawnTimer: 0.4, rngState: 20260565 };
}
export function startHamsterRun(s: HamsterRunState): void {
  s.phase = "playing"; s.score = 0; s.combo = 0; s.elapsedSec = 0; s.y = 690; s.vy = 0; s.hurtFlash = 0; s.entities = []; s.spawnTimer = 0.45;
}
export function jumpHamster(s: HamsterRunState): boolean {
  if (s.phase !== "playing" || s.y < s.groundY - 4) return false;
  s.vy = -680;
  return true;
}
export function stepHamsterRun(s: HamsterRunState, dt: number): { scoreDelta: number; ended: boolean } {
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  let delta = 0;
  s.elapsedSec += dt;
  s.hurtFlash = Math.max(0, s.hurtFlash - dt);
  s.vy += 1800 * dt;
  s.y += s.vy * dt;
  if (s.y > s.groundY) { s.y = s.groundY; s.vy = 0; }
  s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    s.spawnTimer = 0.72 + rand(s) * 0.45;
    if (rand(s) < 0.62) {
      s.entities.push({ x: 810, y: s.groundY - (rand(s) < 0.5 ? 28 : 138), kind: "seed", taken: false });
    } else {
      s.entities.push({ x: 810, y: s.groundY, kind: "hurdle", taken: false });
    }
  }
  for (let i = s.entities.length - 1; i >= 0; i -= 1) {
    const e = s.entities[i]!;
    e.x -= 430 * dt;
    if (!e.taken && Math.abs(e.x - 190) < 48 && Math.abs(e.y - (s.y - 36)) < 62) {
      e.taken = true;
      if (e.kind === "seed") {
        s.combo += 1;
        const gain = Math.min(2000 - s.score, 10 + Math.min(10, (s.combo - 1) * 2));
        s.score = Math.min(2000, s.score + gain); delta += gain;
      } else if (s.hurtFlash <= 0) {
        s.hurtFlash = 0.55; s.combo = 0;
      }
    }
    if (e.x < -80 || e.taken) s.entities.splice(i, 1);
  }
  if (s.elapsedSec >= s.durationSec) { s.phase = "ended"; return { scoreDelta: delta, ended: true }; }
  return { scoreDelta: delta, ended: false };
}