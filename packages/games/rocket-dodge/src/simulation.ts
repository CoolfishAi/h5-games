export interface SpaceObj { x: number; y: number; kind: "star" | "rock"; taken: boolean; }
export interface RocketDodgeState {
  phase: "idle" | "playing" | "ended";
  score: number; combo: number; elapsedSec: number; durationSec: number;
  shipX: number; hurtFlash: number; objs: SpaceObj[]; spawnTimer: number; rngState: number;
}
function rand(s: RocketDodgeState): number { s.rngState = (s.rngState * 1664525 + 1013904223) >>> 0; return s.rngState / 0xffffffff; }
export function createRocketDodgeState(durationSec = 25): RocketDodgeState {
  return { phase: "idle", score: 0, combo: 0, elapsedSec: 0, durationSec, shipX: 375, hurtFlash: 0, objs: [], spawnTimer: 0.25, rngState: 20260570 };
}
export function startRocketDodge(s: RocketDodgeState): void {
  s.phase = "playing"; s.score = 0; s.combo = 0; s.elapsedSec = 0; s.shipX = 375; s.hurtFlash = 0; s.objs = []; s.spawnTimer = 0.2;
}
export function steerRocket(s: RocketDodgeState, lx: number): void { s.shipX = Math.max(80, Math.min(670, lx)); }
export function stepRocketDodge(s: RocketDodgeState, dt: number): { scoreDelta: number; ended: boolean } {
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  let delta = 0; s.elapsedSec += dt; s.hurtFlash = Math.max(0, s.hurtFlash - dt); s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    s.spawnTimer = 0.42 + rand(s) * 0.24;
    s.objs.push({ x: 80 + rand(s) * 590, y: -40, kind: rand(s) < 0.56 ? "star" : "rock", taken: false });
  }
  for (let i = s.objs.length - 1; i >= 0; i -= 1) {
    const o = s.objs[i]!; o.y += (o.kind === "star" ? 390 : 450) * dt;
    if (!o.taken && Math.hypot(o.x - s.shipX, o.y - 740) < 58) {
      o.taken = true;
      if (o.kind === "star") {
        s.combo += 1;
        const gain = Math.min(2000 - s.score, 12 + Math.min(10, (s.combo - 1) * 2));
        s.score = Math.min(2000, s.score + gain); delta += gain;
      } else if (s.hurtFlash <= 0) {
        s.hurtFlash = 0.55; s.combo = 0;
      }
    }
    if (o.taken || o.y > 960) s.objs.splice(i, 1);
  }
  if (s.elapsedSec >= s.durationSec) { s.phase = "ended"; return { scoreDelta: delta, ended: true }; }
  return { scoreDelta: delta, ended: false };
}