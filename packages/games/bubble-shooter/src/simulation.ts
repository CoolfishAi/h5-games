export interface BubbleCell { col: number; row: number; colorIdx: number; }
export interface BubbleShot { x: number; y: number; vx: number; vy: number; colorIdx: number; }
export interface BubbleParticle { x: number; y: number; vx: number; vy: number; life: number; color: string; }
export interface BubbleShooterState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  aimAngle: number;
  currentColor: number;
  nextColor: number;
  cells: BubbleCell[];
  shot: BubbleShot | null;
  particles: BubbleParticle[];
  rngState: number;
}
export const BUBBLE_COLORS = ["#F43F5E", "#38BDF8", "#FACC15", "#34D399", "#A78BFA"] as const;
const COLS = 8;
const R = 36;
function nextRand(s: BubbleShooterState): number {
  s.rngState = (s.rngState * 1664525 + 1013904223) >>> 0;
  return s.rngState / 0xffffffff;
}
export function cellPos(col: number, row: number): { x: number; y: number } {
  const offset = (row % 2) * R;
  return { x: 96 + col * (R * 2) + offset, y: 120 + row * 62 };
}
function seedRows(s: BubbleShooterState, rows: number): void {
  s.cells = [];
  for (let r = 0; r < rows; r += 1) {
    const count = r % 2 === 0 ? COLS : COLS - 1;
    for (let c = 0; c < count; c += 1) {
      s.cells.push({ col: c, row: r, colorIdx: Math.floor(nextRand(s) * BUBBLE_COLORS.length) });
    }
  }
}
export function createBubbleShooterState(durationSec = 35): BubbleShooterState {
  const s: BubbleShooterState = {
    phase: "idle", score: 0, combo: 0, elapsedSec: 0, durationSec,
    aimAngle: -Math.PI / 2, currentColor: 0, nextColor: 1,
    cells: [], shot: null, particles: [], rngState: 20260561,
  };
  seedRows(s, 4);
  s.currentColor = Math.floor(nextRand(s) * BUBBLE_COLORS.length);
  s.nextColor = Math.floor(nextRand(s) * BUBBLE_COLORS.length);
  return s;
}
export function startBubbleShooter(s: BubbleShooterState): void {
  s.phase = "playing"; s.score = 0; s.combo = 0; s.elapsedSec = 0; s.shot = null; s.particles = [];
  seedRows(s, 4);
}
export function fireBubble(s: BubbleShooterState, targetX: number, targetY: number): boolean {
  if (s.phase !== "playing" || s.shot) return false;
  const dx = targetX - 375;
  const dy = Math.min(-60, targetY - 820);
  const len = Math.hypot(dx, dy) || 1;
  const speed = 1080;
  s.aimAngle = Math.atan2(dy, dx);
  s.shot = { x: 375, y: 820, vx: (dx / len) * speed, vy: (dy / len) * speed, colorIdx: s.currentColor };
  s.currentColor = s.nextColor;
  s.nextColor = Math.floor(nextRand(s) * BUBBLE_COLORS.length);
  return true;
}
function popMatches(s: BubbleShooterState, hitColor: number, hitX: number, hitY: number): number {
  const near = s.cells.filter((c) => {
    const p = cellPos(c.col, c.row);
    return Math.hypot(p.x - hitX, p.y - hitY) <= R * 3.1 && c.colorIdx === hitColor;
  });
  if (near.length < 2) return 0;
  const removeSet = new Set(near);
  s.cells = s.cells.filter((c) => !removeSet.has(c));
  for (const c of near) {
    const p = cellPos(c.col, c.row);
    const col = BUBBLE_COLORS[c.colorIdx] ?? "#fff";
    for (let i = 0; i < 4; i += 1) {
      s.particles.push({ x: p.x, y: p.y, vx: (nextRand(s) - 0.5) * 260, vy: (nextRand(s) - 0.5) * 260, life: 0.45, color: col });
    }
  }
  return near.length;
}
export function stepBubbleShooter(s: BubbleShooterState, dt: number): { scoreDelta: number; ended: boolean } {
  let scoreDelta = 0;
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  s.elapsedSec += dt;
  for (let i = s.particles.length - 1; i >= 0; i -= 1) {
    const pt = s.particles[i]!;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
    if (pt.life <= 0) s.particles.splice(i, 1);
  }
  if (s.shot) {
    s.shot.x += s.shot.vx * dt; s.shot.y += s.shot.vy * dt;
    if (s.shot.x < 60) { s.shot.x = 60; s.shot.vx = Math.abs(s.shot.vx); }
    if (s.shot.x > 690) { s.shot.x = 690; s.shot.vx = -Math.abs(s.shot.vx); }
    let hit: BubbleCell | null = null;
    for (const c of s.cells) {
      const p = cellPos(c.col, c.row);
      if (Math.hypot(p.x - s.shot.x, p.y - s.shot.y) <= R * 1.9) { hit = c; break; }
    }
    if (hit || s.shot.y <= 115) {
      const sx = s.shot.x; const sy = Math.max(120, s.shot.y); const colIdx = s.shot.colorIdx;
      s.shot = null;
      const popped = popMatches(s, colIdx, sx, sy);
      if (popped > 0) {
        s.combo += 1;
        scoreDelta = Math.min(2000 - s.score, popped * 10 + Math.min(30, (s.combo - 1) * 5));
        s.score = Math.min(2000, s.score + scoreDelta);
      } else {
        s.combo = 0;
        const row = Math.max(0, Math.min(7, Math.round((sy - 120) / 62)));
        const maxCol = row % 2 === 0 ? COLS - 1 : COLS - 2;
        const col = Math.max(0, Math.min(maxCol, Math.round((sx - 96 - (row % 2) * R) / (R * 2))));
        if (!s.cells.some((c) => c.row === row && c.col === col)) {
          s.cells.push({ col, row, colorIdx: colIdx });
        }
        scoreDelta = Math.min(2000 - s.score, 2);
        s.score = Math.min(2000, s.score + scoreDelta);
      }
      if (s.cells.length < 8) seedRows(s, 4);
    }
  }
  if (s.elapsedSec >= s.durationSec) {
    s.phase = "ended";
    return { scoreDelta, ended: true };
  }
  return { scoreDelta, ended: false };
}