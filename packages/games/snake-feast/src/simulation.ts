export interface Pt {
  x: number;
  y: number;
}

export interface SnakeFeastState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  cols: number;
  rows: number;
  body: Pt[];
  dir: Pt;
  nextDir: Pt;
  food: Pt;
  stepTimer: number;
  rngState: number;
}

export interface SnakeStepResult {
  readonly scoreDelta: number;
  readonly ended: boolean;
  readonly ateAt?: Pt;
}

function rand(s: SnakeFeastState): number {
  s.rngState = (s.rngState * 1664525 + 1013904223) >>> 0;
  return s.rngState / 0xffffffff;
}

function spawnFood(s: SnakeFeastState): void {
  for (let i = 0; i < 30; i += 1) {
    const x = Math.floor(rand(s) * s.cols);
    const y = Math.floor(rand(s) * s.rows);
    if (!s.body.some((b) => b.x === x && b.y === y)) {
      s.food = { x, y };
      return;
    }
  }
  s.food = { x: 1, y: 1 };
}

export function createSnakeFeastState(durationSec = 35): SnakeFeastState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec,
    cols: 12,
    rows: 14,
    body: [
      { x: 6, y: 7 },
      { x: 5, y: 7 },
      { x: 4, y: 7 },
    ],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    food: { x: 9, y: 7 },
    stepTimer: 0.18,
    rngState: 20260566,
  };
}

export function startSnakeFeast(s: SnakeFeastState): void {
  s.phase = "playing";
  s.score = 0;
  s.combo = 0;
  s.elapsedSec = 0;
  s.body = [
    { x: 6, y: 7 },
    { x: 5, y: 7 },
    { x: 4, y: 7 },
  ];
  s.dir = { x: 1, y: 0 };
  s.nextDir = { x: 1, y: 0 };
  s.stepTimer = 0.18;
  spawnFood(s);
}

export function setSnakeDir(s: SnakeFeastState, dx: number, dy: number): void {
  if (dx !== 0 && s.dir.x === -dx) return;
  if (dy !== 0 && s.dir.y === -dy) return;
  s.nextDir = { x: dx, y: dy };
}

export function steerSnakeToward(
  s: SnakeFeastState,
  lx: number,
  ly: number,
): void {
  const head = s.body[0];
  if (!head) return;
  const hx = 75 + head.x * 50 + 25;
  const hy = 100 + head.y * 50 + 25;
  const dx = lx - hx;
  const dy = ly - hy;
  if (Math.abs(dx) > Math.abs(dy)) setSnakeDir(s, dx > 0 ? 1 : -1, 0);
  else setSnakeDir(s, 0, dy > 0 ? 1 : -1);
}

export function stepSnakeFeast(
  s: SnakeFeastState,
  dt: number,
): SnakeStepResult {
  if (s.phase !== "playing") return { scoreDelta: 0, ended: false };
  let delta = 0;
  let ateAt: Pt | undefined;
  s.elapsedSec += dt;
  s.stepTimer -= dt;
  if (s.stepTimer <= 0) {
    s.stepTimer = 0.19;
    s.dir = s.nextDir;
    const head = s.body[0];
    if (head) {
      const nx = (head.x + s.dir.x + s.cols) % s.cols;
      const ny = (head.y + s.dir.y + s.rows) % s.rows;
      s.body.unshift({ x: nx, y: ny });
      if (nx === s.food.x && ny === s.food.y) {
        ateAt = { x: nx, y: ny };
        s.combo += 1;
        const gain = Math.max(
          0,
          Math.min(2000 - s.score, 15 + Math.min(15, (s.combo - 1) * 3)),
        );
        s.score = Math.max(0, Math.min(2000, s.score + gain));
        delta += gain;
        spawnFood(s);
      } else {
        s.body.pop();
      }
      if (s.body.length > 24) s.body.pop();
    }
  }
  if (s.elapsedSec >= s.durationSec) {
    s.phase = "ended";
    return ateAt
      ? { scoreDelta: delta, ended: true, ateAt }
      : { scoreDelta: delta, ended: true };
  }
  return ateAt
    ? { scoreDelta: delta, ended: false, ateAt }
    : { scoreDelta: delta, ended: false };
}
