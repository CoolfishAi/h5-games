export interface SushiPlate { x: number; kind: number; lane: number; taken: boolean; }
export interface SushiConveyorState {
  phase: "idle" | "playing" | "ended";
  score: number; combo: number; elapsedSec: number; durationSec: number;
  orderKind: number; plates: SushiPlate[]; spawnTimer: number; rngState: number;
}
export const SUSHI_NAMES = ["三文鱼", "金枪鱼", "玉子烧", "甜虾"] as const;
export const SUSHI_COLORS = ["#FB7185", "#EF4444", "#FACC15", "#F97316"] as const;
function rand(s: SushiConveyorState): number { s.rngState = (s.rngState * 1664525 + 1013904223) >>> 0; return s.rngState / 0xffffffff; }
export function createSushiConveyorState(durationSec = 25): SushiConveyorState {
  return { phase: "idle", score: 0, combo: 0, elapsedSec: 0, durationSec, orderKind: 0, plates: [], spawnTimer: 0.2, rngState: 20260569 };
}
export function startSushiConveyor(s: SushiConveyorState): void {
  s.phase = "playing"; s.score = 0; s.combo = 0; s.elapsedSec = 0; s.orderKind = Math.floor(rand(s) * 4); s.plates = []; s.spawnTimer = 0.1;
}
export function pickSushiAt(s: SushiConveyorState, lx: number, ly: number): number {
  if (s.phase !== "playing") return 0;
  for (let i = s.plates.length - 1; i >= 0; i -= 1) {
    const p = s.plates[i]!;
    const py = 390 + p.lane * 220;
    if (!p.taken && Math.hypot(p.x - lx, py - ly) <= 68) {
      p.taken = true;
      if (p.kind === s.orderKind) {
        s.combo += 1;
        const gain = Math.min(2000 - s.score, 15 + Math.min(15, (s.combo - 1) * 3));
        s.score = Math.min(2000, s.score + gain);
        s.orderKind = Math.floor(rand(s) * 4);
        return gain;
      }
      s.combo = 0;
      return 0;
    }
  }
  return 0;
}
export function stepSushiConveyor(s: SushiConveyorState, dt: number): { scoreDelta: number; ended: boolean } {
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  s.elapsedSec += dt; s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    s.spawnTimer = 0.58;
    const lane = Math.floor(rand(s) * 2);
    const kind = rand(s) < 0.45 ? s.orderKind : Math.floor(rand(s) * 4);
    s.plates.push({ x: lane === 0 ? -50 : 800, kind, lane, taken: false });
  }
  for (let i = s.plates.length - 1; i >= 0; i -= 1) {
    const p = s.plates[i]!; p.x += (p.lane === 0 ? 195 : -195) * dt;
    if (p.taken || p.x < -100 || p.x > 850) s.plates.splice(i, 1);
  }
  if (s.elapsedSec >= s.durationSec) { s.phase = "ended"; return { scoreDelta: 0, ended: true }; }
  return { scoreDelta: 0, ended: false };
}