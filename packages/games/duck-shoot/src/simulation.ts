export interface DuckTarget { x: number; y: number; vx: number; bonus: boolean; hit: boolean; }
export interface DuckShootState {
  phase: "idle" | "playing" | "ended";
  score: number; combo: number; elapsedSec: number; durationSec: number;
  ducks: DuckTarget[]; spawnTimer: number; rngState: number;
}
function rand(s: DuckShootState): number { s.rngState = (s.rngState * 1664525 + 1013904223) >>> 0; return s.rngState / 0xffffffff; }
export function createDuckShootState(durationSec = 25): DuckShootState {
  return { phase: "idle", score: 0, combo: 0, elapsedSec: 0, durationSec, ducks: [], spawnTimer: 0.2, rngState: 20260567 };
}
export function startDuckShoot(s: DuckShootState): void {
  s.phase = "playing"; s.score = 0; s.combo = 0; s.elapsedSec = 0; s.ducks = []; s.spawnTimer = 0.15;
}
export function shootDuckAt(s: DuckShootState, lx: number, ly: number): number {
  if (s.phase !== "playing") return 0;
  for (let i = s.ducks.length - 1; i >= 0; i -= 1) {
    const d = s.ducks[i]!;
    if (!d.hit && Math.hypot(d.x - lx, d.y - ly) <= 64) {
      d.hit = true; s.combo += 1;
      const gain = Math.min(2000 - s.score, (d.bonus ? 25 : 12) + Math.min(10, (s.combo - 1) * 2));
      s.score = Math.min(2000, s.score + gain);
      return gain;
    }
  }
  s.combo = 0;
  return 0;
}
export function stepDuckShoot(s: DuckShootState, dt: number): { scoreDelta: number; ended: boolean } {
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  s.elapsedSec += dt; s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    s.spawnTimer = 0.65 + rand(s) * 0.35;
    const lane = Math.floor(rand(s) * 3);
    const dir = lane % 2 === 0 ? 1 : -1;
    s.ducks.push({ x: dir > 0 ? -40 : 790, y: 210 + lane * 210, vx: dir * (185 + rand(s) * 110), bonus: rand(s) < 0.25, hit: false });
  }
  for (let i = s.ducks.length - 1; i >= 0; i -= 1) {
    const d = s.ducks[i]!; d.x += d.vx * dt;
    if (d.hit || d.x < -90 || d.x > 840) s.ducks.splice(i, 1);
  }
  if (s.elapsedSec >= s.durationSec) { s.phase = "ended"; return { scoreDelta: 0, ended: true }; }
  return { scoreDelta: 0, ended: false };
}