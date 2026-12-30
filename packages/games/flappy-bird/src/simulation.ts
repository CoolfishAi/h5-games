export interface PipeGate { x: number; gapY: number; gapH: number; scored: boolean; }
export interface FlappyBirdState {
  phase: "idle" | "playing" | "ended";
  score: number; combo: number; elapsedSec: number; durationSec: number;
  birdY: number; birdVy: number; hurtFlash: number;
  pipes: PipeGate[]; spawnTimer: number; rngState: number;
}
function rand(s: FlappyBirdState): number { s.rngState = (s.rngState * 1664525 + 1013904223) >>> 0; return s.rngState / 0xffffffff; }
export function createFlappyBirdState(durationSec = 25): FlappyBirdState {
  return { phase: "idle", score: 0, combo: 0, elapsedSec: 0, durationSec, birdY: 420, birdVy: 0, hurtFlash: 0, pipes: [], spawnTimer: 0.4, rngState: 20260562 };
}
export function startFlappyBird(s: FlappyBirdState): void {
  s.phase = "playing"; s.score = 0; s.combo = 0; s.elapsedSec = 0; s.birdY = 420; s.birdVy = -260; s.hurtFlash = 0; s.pipes = []; s.spawnTimer = 0.5;
}
export function flapBird(s: FlappyBirdState): boolean {
  if (s.phase !== "playing") return false;
  s.birdVy = -490;
  return true;
}
export function stepFlappyBird(s: FlappyBirdState, dt: number): { scoreDelta: number; ended: boolean } {
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  let delta = 0;
  s.elapsedSec += dt;
  s.hurtFlash = Math.max(0, s.hurtFlash - dt);
  s.birdVy += 1260 * dt;
  s.birdY += s.birdVy * dt;
  if (s.birdY < 60) { s.birdY = 60; s.birdVy = 60; }
  if (s.birdY > 820) { s.birdY = 420; s.birdVy = -280; s.combo = 0; s.hurtFlash = 0.4; }
  s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    s.spawnTimer = 1.65;
    s.pipes.push({ x: 820, gapY: 270 + rand(s) * 340, gapH: 250, scored: false });
  }
  for (let i = s.pipes.length - 1; i >= 0; i -= 1) {
    const p = s.pipes[i]!;
    p.x -= 265 * dt;
    if (!p.scored && p.x + 80 < 210) {
      p.scored = true; s.combo += 1;
      const gain = Math.min(2000 - s.score, 10 + Math.min(10, (s.combo - 1) * 2));
      s.score = Math.min(2000, s.score + gain); delta += gain;
    }
    if (p.x < 245 && p.x + 88 > 175 && s.hurtFlash <= 0) {
      const top = p.gapY - p.gapH / 2; const bot = p.gapY + p.gapH / 2;
      if (s.birdY - 26 < top || s.birdY + 26 > bot) {
        s.hurtFlash = 0.85; s.combo = 0; s.birdY = p.gapY; s.birdVy = -180;
      }
    }
    if (p.x < -120) s.pipes.splice(i, 1);
  }
  if (s.elapsedSec >= s.durationSec) { s.phase = "ended"; return { scoreDelta: delta, ended: true }; }
  return { scoreDelta: delta, ended: false };
}