import {
  createPhysicsWorld2D,
  type PhysicsCollisionPair,
  type PhysicsWorld2D,
} from "@h5-games/physics-2d";

export type BubbleShooterPhase = "idle" | "playing" | "paused" | "ended";

export interface BubbleCell {
  readonly col: number;
  readonly row: number;
  readonly colorIdx: number;
}

export interface BubbleShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  readonly colorIdx: number;
  wallBounces: number;
  trail: Array<{ readonly x: number; readonly y: number }>;
}

export interface FallingBubble {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  readonly colorIdx: number;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface BubblePopup {
  x: number;
  y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface BubbleBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface BubbleShooterStepResult {
  readonly scoreDelta: number;
  readonly wallBounced: boolean;
  readonly poppedCount: number;
  readonly droppedCount: number;
  readonly snapped: boolean;
  readonly boardCleared: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly BubbleBurstPoint[];
}

export interface BubbleShooterState {
  phase: BubbleShooterPhase;
  score: number;
  combo: number;
  maxCombo: number;
  elapsedSec: number;
  durationSec: number;
  aimAngle: number;
  aimTurnDir: -1 | 0 | 1;
  currentColor: number;
  nextColor: number;
  cells: BubbleCell[];
  shot: BubbleShot | null;
  falling: FallingBubble[];
  popups: BubblePopup[];
  bannerText: string;
  bannerTimer: number;
  fallingSeq: number;
  rngState: number;
}

export const BUBBLE_COLORS = [
  "#F43F5E",
  "#38BDF8",
  "#FACC15",
  "#34D399",
  "#A78BFA",
] as const;

export const COLS = 8;
export const MAX_ROWS = 9;
export const BUBBLE_RADIUS = 36;
export const ROW_SPACING = 62;
export const ARENA_LEFT = 87;
export const ARENA_RIGHT = 663;
export const CEILING_Y = 84;
export const FLOOR_Y = 855;
export const LAUNCHER_X = 375;
export const LAUNCHER_Y = 816;
export const SHOT_SPEED = 1080;
export const MIN_AIM_ANGLE = -Math.PI + 0.22;
export const MAX_AIM_ANGLE = -0.22;
export const MAX_SCORE = 2000;

const CELL_COLLIDER_RADIUS = 33;
const SHOT_COLLIDER_RADIUS = 32;
const DROP_COLLIDER_RADIUS = 30;
const WALL_THICKNESS = 40;
const SUBSTEP_SEC = 1 / 240;
const VELOCITY_SCALE = 1 / 60;
const DROP_GRAVITY_Y = 2.6;
const MAX_FALLING_BUBBLES = 48;

interface SyncedShotRecord {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

interface BubblePhysicsBinding {
  readonly shotWorld: PhysicsWorld2D;
  readonly dropWorld: PhysicsWorld2D;
  readonly cellBodyByKey: Map<string, number>;
  readonly cellByBodyId: Map<number, BubbleCell>;
  readonly dropBodyById: Map<number, number>;
  readonly pendingCollisions: PhysicsCollisionPair[];
  shotBodyId: number | null;
  lastSyncedShot: SyncedShotRecord | null;
  physicsAccumSec: number;
}

const physicsBindings = new WeakMap<BubbleShooterState, BubblePhysicsBinding>();
const destroyedStates = new WeakSet<BubbleShooterState>();

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function cellKey(col: number, row: number): string {
  return `${row}:${col}`;
}

export function rowColCount(row: number): number {
  return row % 2 === 0 ? COLS : COLS - 1;
}

export function cellPos(col: number, row: number): { readonly x: number; readonly y: number } {
  const offset = (row % 2) * BUBBLE_RADIUS;
  return {
    x: ARENA_LEFT + BUBBLE_RADIUS + col * (BUBBLE_RADIUS * 2) + offset,
    y: CEILING_Y + BUBBLE_RADIUS + row * ROW_SPACING,
  };
}

function getHexNeighbors(col: number, row: number): Array<{ readonly col: number; readonly row: number }> {
  const isOdd = row % 2 === 1;
  const deltas: readonly [number, number][] = isOdd
    ? [
        [-1, 0],
        [1, 0],
        [0, -1],
        [1, -1],
        [0, 1],
        [1, 1],
      ]
    : [
        [-1, 0],
        [1, 0],
        [-1, -1],
        [0, -1],
        [-1, 1],
        [0, 1],
      ];

  const out: Array<{ readonly col: number; readonly row: number }> = [];
  for (const [dc, dr] of deltas) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr < 0 || nr > MAX_ROWS) continue;
    if (nc < 0 || nc >= rowColCount(nr)) continue;
    out.push({ col: nc, row: nr });
  }
  return out;
}

function nextRand(state: BubbleShooterState): number {
  state.rngState = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

function addScore(state: BubbleShooterState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function addSideAndTopWalls(
  world: PhysicsWorld2D,
  includeTop: boolean,
  restitution: number,
  friction: number,
): void {
  const arenaW = ARENA_RIGHT - ARENA_LEFT;
  const arenaH = FLOOR_Y - CEILING_Y;
  const centerX = (ARENA_LEFT + ARENA_RIGHT) / 2;
  const centerY = (CEILING_Y + FLOOR_Y) / 2;

  world.addRect({
    x: ARENA_LEFT - WALL_THICKNESS / 2,
    y: centerY,
    width: WALL_THICKNESS,
    height: arenaH + WALL_THICKNESS * 2,
    label: "wall-left",
    isStatic: true,
    restitution,
    friction,
  });
  world.addRect({
    x: ARENA_RIGHT + WALL_THICKNESS / 2,
    y: centerY,
    width: WALL_THICKNESS,
    height: arenaH + WALL_THICKNESS * 2,
    label: "wall-right",
    isStatic: true,
    restitution,
    friction,
  });
  if (includeTop) {
    world.addRect({
      x: centerX,
      y: CEILING_Y - WALL_THICKNESS / 2,
      width: arenaW + WALL_THICKNESS * 2,
      height: WALL_THICKNESS,
      label: "wall-top",
      isStatic: true,
      restitution: 0.25,
      friction,
    });
  }
}

function createPhysicsBinding(): BubblePhysicsBinding {
  const shotWorld = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
    fixedDtMs: SUBSTEP_SEC * 1000,
  });
  addSideAndTopWalls(shotWorld, true, 1, 0);

  const dropWorld = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: DROP_GRAVITY_Y,
    fixedDtMs: SUBSTEP_SEC * 1000,
  });
  addSideAndTopWalls(dropWorld, false, 0.55, 0.15);

  const binding: BubblePhysicsBinding = {
    shotWorld,
    dropWorld,
    cellBodyByKey: new Map(),
    cellByBodyId: new Map(),
    dropBodyById: new Map(),
    pendingCollisions: [],
    shotBodyId: null,
    lastSyncedShot: null,
    physicsAccumSec: 0,
  };

  shotWorld.onCollisionStart((pairs) => {
    for (const pair of pairs) {
      binding.pendingCollisions.push(pair);
    }
  });

  return binding;
}

function ensureBinding(state: BubbleShooterState): BubblePhysicsBinding | null {
  if (destroyedStates.has(state)) {
    return null;
  }
  let binding = physicsBindings.get(state);
  if (!binding) {
    binding = createPhysicsBinding();
    physicsBindings.set(state, binding);
  }
  return binding;
}

function resetBinding(state: BubbleShooterState): BubblePhysicsBinding | null {
  if (destroyedStates.has(state)) {
    return null;
  }
  const existing = physicsBindings.get(state);
  if (existing) {
    existing.shotWorld.destroy();
    existing.dropWorld.destroy();
    physicsBindings.delete(state);
  }
  const next = createPhysicsBinding();
  physicsBindings.set(state, next);
  return next;
}

function removeShotBody(binding: BubblePhysicsBinding): void {
  if (binding.shotBodyId !== null) {
    binding.shotWorld.removeBody(binding.shotBodyId);
    binding.shotBodyId = null;
  }
  binding.lastSyncedShot = null;
}

function removeCellBody(binding: BubblePhysicsBinding, key: string): void {
  const bodyId = binding.cellBodyByKey.get(key);
  if (bodyId !== undefined) {
    binding.shotWorld.removeBody(bodyId);
    binding.cellBodyByKey.delete(key);
    binding.cellByBodyId.delete(bodyId);
  }
}

function removeDropBody(binding: BubblePhysicsBinding, dropId: number): void {
  const bodyId = binding.dropBodyById.get(dropId);
  if (bodyId !== undefined) {
    binding.dropWorld.removeBody(bodyId);
    binding.dropBodyById.delete(dropId);
  }
}

function syncWorldFromState(
  state: BubbleShooterState,
  binding: BubblePhysicsBinding,
): void {
  const activeKeys = new Set<string>();
  for (const cell of state.cells) {
    const key = cellKey(cell.col, cell.row);
    activeKeys.add(key);
    const existingBodyId = binding.cellBodyByKey.get(key);
    if (existingBodyId !== undefined) {
      binding.cellByBodyId.set(existingBodyId, cell);
      continue;
    }
    const pos = cellPos(cell.col, cell.row);
    const bodyId = binding.shotWorld.addCircle({
      x: pos.x,
      y: pos.y,
      radius: CELL_COLLIDER_RADIUS,
      label: `cell-${key}`,
      isStatic: true,
      restitution: 0.25,
      friction: 0,
    });
    binding.cellBodyByKey.set(key, bodyId);
    binding.cellByBodyId.set(bodyId, cell);
  }
  for (const key of [...binding.cellBodyByKey.keys()]) {
    if (!activeKeys.has(key)) {
      removeCellBody(binding, key);
    }
  }

  if (state.shot) {
    const shot = state.shot;
    if (binding.shotBodyId === null) {
      const bodyId = binding.shotWorld.addCircle({
        x: shot.x,
        y: shot.y,
        radius: SHOT_COLLIDER_RADIUS,
        label: "shot",
        restitution: 1,
        friction: 0,
        frictionAir: 0,
        density: 0.002,
      });
      binding.shotWorld.setVelocity(
        bodyId,
        shot.vx * VELOCITY_SCALE,
        shot.vy * VELOCITY_SCALE,
      );
      binding.shotBodyId = bodyId;
      binding.lastSyncedShot = {
        x: shot.x,
        y: shot.y,
        vx: shot.vx,
        vy: shot.vy,
      };
    } else {
      const prev = binding.lastSyncedShot;
      if (
        !prev ||
        Math.abs(shot.x - prev.x) > 0.05 ||
        Math.abs(shot.y - prev.y) > 0.05
      ) {
        binding.shotWorld.setPosition(binding.shotBodyId, shot.x, shot.y);
      }
      if (
        !prev ||
        Math.abs(shot.vx - prev.vx) > 0.5 ||
        Math.abs(shot.vy - prev.vy) > 0.5
      ) {
        binding.shotWorld.setVelocity(
          binding.shotBodyId,
          shot.vx * VELOCITY_SCALE,
          shot.vy * VELOCITY_SCALE,
        );
      }
      binding.lastSyncedShot = {
        x: shot.x,
        y: shot.y,
        vx: shot.vx,
        vy: shot.vy,
      };
    }
  } else if (binding.shotBodyId !== null) {
    removeShotBody(binding);
  }

  const activeDropIds = new Set(state.falling.map((f) => f.id));
  for (const dropId of [...binding.dropBodyById.keys()]) {
    if (!activeDropIds.has(dropId)) {
      removeDropBody(binding, dropId);
    }
  }
}

function seedRows(state: BubbleShooterState, rows: number): void {
  state.cells = [];
  for (let r = 0; r < rows; r += 1) {
    const count = rowColCount(r);
    for (let c = 0; c < count; c += 1) {
      state.cells.push({
        col: c,
        row: r,
        colorIdx: Math.floor(nextRand(state) * BUBBLE_COLORS.length),
      });
    }
  }
}

function pickAvailableColor(state: BubbleShooterState): number {
  if (state.cells.length === 0) {
    return Math.floor(nextRand(state) * BUBBLE_COLORS.length);
  }
  const present = [...new Set(state.cells.map((c) => c.colorIdx))];
  const idx = Math.floor(nextRand(state) * present.length);
  return present[idx] ?? 0;
}

function findSnapSlot(
  state: BubbleShooterState,
  shotX: number,
  shotY: number,
  hitCell: BubbleCell | null,
): { readonly col: number; readonly row: number } {
  const occupied = new Set(state.cells.map((c) => cellKey(c.col, c.row)));
  const candidates: Array<{ readonly col: number; readonly row: number }> = [];

  if (hitCell) {
    for (const n of getHexNeighbors(hitCell.col, hitCell.row)) {
      if (!occupied.has(cellKey(n.col, n.row))) {
        candidates.push(n);
      }
    }
  } else {
    for (let c = 0; c < rowColCount(0); c += 1) {
      if (!occupied.has(cellKey(c, 0))) {
        candidates.push({ col: c, row: 0 });
      }
    }
  }

  if (candidates.length === 0) {
    for (let r = 0; r <= MAX_ROWS; r += 1) {
      const cols = rowColCount(r);
      for (let c = 0; c < cols; c += 1) {
        if (occupied.has(cellKey(c, r))) continue;
        const hasAnchor =
          r === 0 ||
          getHexNeighbors(c, r).some((n) => occupied.has(cellKey(n.col, n.row)));
        if (hasAnchor) {
          candidates.push({ col: c, row: r });
        }
      }
    }
  }

  let best: { readonly col: number; readonly row: number } = { col: 0, row: 0 };
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const cand of candidates) {
    const pos = cellPos(cand.col, cand.row);
    const dx = pos.x - shotX;
    const dy = pos.y - shotY;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = cand;
    }
  }
  return best;
}

function findMatchedCluster(
  cells: readonly BubbleCell[],
  origin: BubbleCell,
): BubbleCell[] {
  const byKey = new Map<string, BubbleCell>();
  for (const c of cells) {
    byKey.set(cellKey(c.col, c.row), c);
  }
  const visited = new Set<string>();
  const queue: BubbleCell[] = [origin];
  const matched: BubbleCell[] = [];
  visited.add(cellKey(origin.col, origin.row));

  while (queue.length > 0) {
    const cur = queue.shift()!;
    matched.push(cur);
    for (const n of getHexNeighbors(cur.col, cur.row)) {
      const key = cellKey(n.col, n.row);
      if (visited.has(key)) continue;
      const neighbor = byKey.get(key);
      if (!neighbor || neighbor.colorIdx !== origin.colorIdx) continue;
      visited.add(key);
      queue.push(neighbor);
    }
  }
  return matched;
}

function findDetachedCells(cells: readonly BubbleCell[]): BubbleCell[] {
  const byKey = new Map<string, BubbleCell>();
  for (const c of cells) {
    byKey.set(cellKey(c.col, c.row), c);
  }
  const anchored = new Set<string>();
  const queue: BubbleCell[] = [];

  for (const c of cells) {
    if (c.row === 0) {
      const key = cellKey(c.col, c.row);
      anchored.add(key);
      queue.push(c);
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const n of getHexNeighbors(cur.col, cur.row)) {
      const key = cellKey(n.col, n.row);
      if (anchored.has(key)) continue;
      const neighbor = byKey.get(key);
      if (!neighbor) continue;
      anchored.add(key);
      queue.push(neighbor);
    }
  }

  return cells.filter((c) => !anchored.has(cellKey(c.col, c.row)));
}

function spawnFallingBubble(
  state: BubbleShooterState,
  binding: BubblePhysicsBinding,
  cell: BubbleCell,
  index: number,
): void {
  while (state.falling.length >= MAX_FALLING_BUBBLES) {
    const oldest = state.falling.shift();
    if (oldest) {
      removeDropBody(binding, oldest.id);
    }
  }

  const pos = cellPos(cell.col, cell.row);
  state.fallingSeq += 1;
  const id = state.fallingSeq;
  const spreadSign = index % 2 === 0 ? -1 : 1;
  const vx = spreadSign * (75 + nextRand(state) * 125);
  const vy = -(110 + nextRand(state) * 120);

  const bodyId = binding.dropWorld.addCircle({
    x: pos.x,
    y: pos.y,
    radius: DROP_COLLIDER_RADIUS,
    label: `drop-${id}`,
    restitution: 0.58,
    friction: 0.18,
    frictionAir: 0.008,
    density: 0.0014,
  });
  binding.dropWorld.setVelocity(
    bodyId,
    vx * VELOCITY_SCALE,
    vy * VELOCITY_SCALE,
  );
  binding.dropBodyById.set(id, bodyId);

  state.falling.push({
    id,
    x: pos.x,
    y: pos.y,
    vx,
    vy,
    angle: 0,
    colorIdx: cell.colorIdx,
    ageSec: 0,
    maxAgeSec: 1.65,
  });
}

export function createBubbleShooterState(
  durationSec = 35,
): BubbleShooterState {
  const state: BubbleShooterState = {
    phase: "idle",
    score: 0,
    combo: 0,
    maxCombo: 0,
    elapsedSec: 0,
    durationSec: Math.max(2, durationSec),
    aimAngle: -Math.PI / 2,
    aimTurnDir: 0,
    currentColor: 0,
    nextColor: 1,
    cells: [],
    shot: null,
    falling: [],
    popups: [],
    bannerText: "",
    bannerTimer: 0,
    fallingSeq: 0,
    rngState: 20260561,
  };
  seedRows(state, 4);
  state.currentColor = pickAvailableColor(state);
  state.nextColor = pickAvailableColor(state);
  const binding = ensureBinding(state);
  if (binding) {
    syncWorldFromState(state, binding);
  }
  return state;
}

export function isBubbleShooterDestroyed(state: BubbleShooterState): boolean {
  return destroyedStates.has(state);
}

export function destroyBubbleShooter(state: BubbleShooterState): void {
  if (destroyedStates.has(state)) {
    return;
  }
  destroyedStates.add(state);
  const binding = physicsBindings.get(state);
  if (binding) {
    binding.shotWorld.destroy();
    binding.dropWorld.destroy();
    physicsBindings.delete(state);
  }
}

export function startBubbleShooter(state: BubbleShooterState): void {
  if (destroyedStates.has(state)) {
    return;
  }
  const binding = resetBinding(state);
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.elapsedSec = 0;
  state.aimAngle = -Math.PI / 2;
  state.aimTurnDir = 0;
  state.shot = null;
  state.falling = [];
  state.popups = [];
  state.bannerText = "";
  state.bannerTimer = 0;
  state.fallingSeq = 0;
  state.rngState = 20260561;
  seedRows(state, 4);
  state.currentColor = pickAvailableColor(state);
  state.nextColor = pickAvailableColor(state);
  if (binding) {
    syncWorldFromState(state, binding);
  }
}

export function pauseBubbleShooter(state: BubbleShooterState): void {
  if (destroyedStates.has(state)) return;
  if (state.phase === "playing") {
    state.phase = "paused";
    state.aimTurnDir = 0;
  }
}

export function resumeBubbleShooter(state: BubbleShooterState): void {
  if (destroyedStates.has(state)) return;
  if (state.phase === "paused") {
    state.phase = "playing";
  }
}

export function resetBubbleShooter(state: BubbleShooterState): void {
  if (destroyedStates.has(state)) {
    return;
  }
  startBubbleShooter(state);
  state.phase = "idle";
}

export function aimBubbleAt(
  state: BubbleShooterState,
  targetX: number,
  targetY: number,
): void {
  if (destroyedStates.has(state) || state.phase !== "playing") return;
  if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) return;
  const dx = targetX - LAUNCHER_X;
  const dy = Math.min(-48, targetY - LAUNCHER_Y);
  state.aimAngle = clamp(Math.atan2(dy, dx), MIN_AIM_ANGLE, MAX_AIM_ANGLE);
}

export function setBubbleAimTurnDir(
  state: BubbleShooterState,
  dir: -1 | 0 | 1,
): void {
  if (destroyedStates.has(state)) return;
  state.aimTurnDir = dir;
}

export function fireBubble(
  state: BubbleShooterState,
  targetX?: number,
  targetY?: number,
): boolean {
  if (destroyedStates.has(state) || state.phase !== "playing" || state.shot) {
    return false;
  }
  if (targetX !== undefined && targetY !== undefined) {
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) {
      return false;
    }
    aimBubbleAt(state, targetX, targetY);
  }
  const vx = Math.cos(state.aimAngle) * SHOT_SPEED;
  const vy = Math.sin(state.aimAngle) * SHOT_SPEED;
  state.shot = {
    x: LAUNCHER_X,
    y: LAUNCHER_Y,
    vx,
    vy,
    angle: 0,
    colorIdx: state.currentColor,
    wallBounces: 0,
    trail: [{ x: LAUNCHER_X, y: LAUNCHER_Y }],
  };
  state.currentColor = state.nextColor;
  state.nextColor = pickAvailableColor(state);

  const binding = ensureBinding(state);
  if (binding) {
    syncWorldFromState(state, binding);
  }
  return true;
}

export function stepBubbleShooter(
  state: BubbleShooterState,
  dt: number,
): BubbleShooterStepResult {
  if (destroyedStates.has(state) || state.phase !== "playing") {
    return {
      scoreDelta: 0,
      wallBounced: false,
      poppedCount: 0,
      droppedCount: 0,
      snapped: false,
      boardCleared: false,
      ended: false,
      burstPoints: [],
    };
  }
  if (!Number.isFinite(dt) || dt <= 0) {
    return {
      scoreDelta: 0,
      wallBounced: false,
      poppedCount: 0,
      droppedCount: 0,
      snapped: false,
      boardCleared: false,
      ended: false,
      burstPoints: [],
    };
  }

  const binding = ensureBinding(state);
  if (!binding) {
    return {
      scoreDelta: 0,
      wallBounced: false,
      poppedCount: 0,
      droppedCount: 0,
      snapped: false,
      boardCleared: false,
      ended: false,
      burstPoints: [],
    };
  }

  syncWorldFromState(state, binding);

  let scoreDelta = 0;
  let wallBounced = false;
  let poppedCount = 0;
  let droppedCount = 0;
  let snapped = false;
  let boardCleared = false;
  let ended = false;
  const burstPoints: BubbleBurstPoint[] = [];

  binding.physicsAccumSec += dt;
  const subDt = SUBSTEP_SEC;

  while (binding.physicsAccumSec >= subDt - 1e-9) {
    binding.physicsAccumSec = Math.max(0, binding.physicsAccumSec - subDt);
    if (state.phase !== "playing") break;

    state.elapsedSec += subDt;
    state.bannerTimer = Math.max(0, state.bannerTimer - subDt);

    if (state.aimTurnDir !== 0) {
      state.aimAngle = clamp(
        state.aimAngle + state.aimTurnDir * 1.85 * subDt,
        MIN_AIM_ANGLE,
        MAX_AIM_ANGLE,
      );
    }

    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const popup = state.popups[i]!;
      popup.ageSec += subDt;
      popup.y -= 42 * subDt;
      if (popup.ageSec >= popup.maxAgeSec) {
        state.popups.splice(i, 1);
      }
    }

    binding.pendingCollisions.length = 0;
    if (binding.shotBodyId !== null) {
      binding.shotWorld.step(subDt);
    }
    if (state.falling.length > 0) {
      binding.dropWorld.step(subDt);
    }

    if (state.shot && binding.shotBodyId !== null) {
      const shotSnap = binding.shotWorld.getBody(binding.shotBodyId);
      if (shotSnap) {
        state.shot.x = shotSnap.x;
        state.shot.y = shotSnap.y;
        state.shot.vx = shotSnap.vx / VELOCITY_SCALE;
        state.shot.vy = shotSnap.vy / VELOCITY_SCALE;
        state.shot.angle = shotSnap.angle;
      }

      let hitWallSide = false;
      let hitCeiling = false;
      let hitCell: BubbleCell | null = null;

      for (const pair of binding.pendingCollisions) {
        const isShotA = pair.bodyAId === binding.shotBodyId;
        const isShotB = pair.bodyBId === binding.shotBodyId;
        if (!isShotA && !isShotB) continue;

        const otherBodyId = isShotA ? pair.bodyBId : pair.bodyAId;
        const otherLabel = isShotA ? pair.labelB : pair.labelA;

        if (otherLabel === "wall-left" || otherLabel === "wall-right") {
          hitWallSide = true;
        } else if (otherLabel === "wall-top") {
          hitCeiling = true;
        } else if (otherLabel.startsWith("cell-")) {
          const matchedCell = binding.cellByBodyId.get(otherBodyId);
          if (matchedCell) {
            hitCell = matchedCell;
          }
        }
      }

      if (hitWallSide && !hitCeiling && !hitCell) {
        wallBounced = true;
        state.shot.wallBounces += 1;
        // Preserve full shot speed & upward momentum after Matter.js bank-shot rebound
        const minUpVy = -SHOT_SPEED * 0.22;
        if (state.shot.vy > minUpVy) {
          state.shot.vy = minUpVy;
        }
        const speed = Math.hypot(state.shot.vx, state.shot.vy);
        if (speed > 1) {
          const scale = SHOT_SPEED / speed;
          state.shot.vx *= scale;
          state.shot.vy *= scale;
        }
        binding.shotWorld.setVelocity(
          binding.shotBodyId,
          state.shot.vx * VELOCITY_SCALE,
          state.shot.vy * VELOCITY_SCALE,
        );
        burstPoints.push({
          x: state.shot.x,
          y: state.shot.y,
          color: BUBBLE_COLORS[state.shot.colorIdx] ?? "#FDE047",
          major: false,
        });
      }

      if (hitCell || hitCeiling || state.shot.y <= CEILING_Y + BUBBLE_RADIUS) {
        snapped = true;
        const impactX = state.shot.x;
        const impactY = state.shot.y;
        const shotColor = state.shot.colorIdx;
        const bankShot = state.shot.wallBounces > 0;
        removeShotBody(binding);
        state.shot = null;

        const slot = findSnapSlot(state, impactX, impactY, hitCell);
        const placed: BubbleCell = {
          col: slot.col,
          row: slot.row,
          colorIdx: shotColor,
        };
        state.cells.push(placed);

        const cluster = findMatchedCluster(state.cells, placed);
        if (cluster.length >= 3) {
          const clusterKeys = new Set(cluster.map((c) => cellKey(c.col, c.row)));
          state.cells = state.cells.filter(
            (c) => !clusterKeys.has(cellKey(c.col, c.row)),
          );
          for (const popped of cluster) {
            removeCellBody(binding, cellKey(popped.col, popped.row));
            const pos = cellPos(popped.col, popped.row);
            burstPoints.push({
              x: pos.x,
              y: pos.y,
              color: BUBBLE_COLORS[popped.colorIdx] ?? "#FFFFFF",
              major: true,
            });
          }
          poppedCount += cluster.length;

          // Detach floating clusters and launch them into gravity physics world
          const detached = findDetachedCells(state.cells);
          if (detached.length > 0) {
            const detachedKeys = new Set(
              detached.map((c) => cellKey(c.col, c.row)),
            );
            state.cells = state.cells.filter(
              (c) => !detachedKeys.has(cellKey(c.col, c.row)),
            );
            for (let idx = 0; idx < detached.length; idx += 1) {
              const dCell = detached[idx]!;
              removeCellBody(binding, cellKey(dCell.col, dCell.row));
              spawnFallingBubble(state, binding, dCell, idx);
            }
            droppedCount += detached.length;
          }

          state.combo += 1;
          if (state.combo > state.maxCombo) {
            state.maxCombo = state.combo;
          }
          const matchPts = cluster.length * 10;
          const dropPts = detached.length * 15;
          const comboPts = Math.min(30, (state.combo - 1) * 5);
          const bankPts = bankShot ? 10 : 0;
          const gain = addScore(state, matchPts + dropPts + comboPts + bankPts);
          scoreDelta += gain;

          const placedPos = cellPos(placed.col, placed.row);
          const popupLabel =
            detached.length > 0
              ? `+${gain} 掉落 x${detached.length}!`
              : bankShot
                ? `+${gain} 反弹连消!`
                : `+${gain} x${cluster.length}`;
          state.popups.push({
            x: clamp(placedPos.x, 160, 590),
            y: Math.max(130, placedPos.y - 16),
            text: popupLabel,
            color: detached.length > 0 || bankShot ? "#FEF08A" : "#E0F2FE",
            ageSec: 0,
            maxAgeSec: 0.85,
          });
          if (state.combo >= 2 || detached.length >= 2) {
            state.bannerText =
              detached.length >= 2
                ? `重力坠落爆破 x${detached.length}!`
                : `彩虹连消 x${state.combo}!`;
            state.bannerTimer = 0.72;
          }
        } else {
          state.combo = 0;
          const gain = addScore(state, 2);
          scoreDelta += gain;
          // Add static collider for newly snapped cell immediately
          syncWorldFromState(state, binding);
        }

        // Refill board cleanly if cleared or overflowed
        const maxRowOccupied = state.cells.reduce(
          (acc, c) => Math.max(acc, c.row),
          -1,
        );
        if (state.cells.length < 6 || maxRowOccupied >= MAX_ROWS) {
          if (state.cells.length < 6) {
            boardCleared = true;
            const bonus = addScore(state, 30);
            scoreDelta += bonus;
            state.bannerText = `清屏奖励 +${bonus}!`;
            state.bannerTimer = 0.9;
          }
          seedRows(state, 4);
          syncWorldFromState(state, binding);
        }
      } else {
        binding.lastSyncedShot = {
          x: state.shot.x,
          y: state.shot.y,
          vx: state.shot.vx,
          vy: state.shot.vy,
        };
      }
    }

    // Step falling detached bubbles from Matter.js gravity world
    for (let i = state.falling.length - 1; i >= 0; i -= 1) {
      const bubble = state.falling[i]!;
      bubble.ageSec += subDt;
      const bodyId = binding.dropBodyById.get(bubble.id);
      if (bodyId !== undefined) {
        const snap = binding.dropWorld.getBody(bodyId);
        if (snap) {
          bubble.x = snap.x;
          bubble.y = snap.y;
          bubble.vx = snap.vx / VELOCITY_SCALE;
          bubble.vy = snap.vy / VELOCITY_SCALE;
          bubble.angle = snap.angle;
        }
      }
      if (bubble.y >= FLOOR_Y - DROP_COLLIDER_RADIUS || bubble.ageSec >= bubble.maxAgeSec) {
        burstPoints.push({
          x: clamp(bubble.x, ARENA_LEFT + 20, ARENA_RIGHT - 20),
          y: Math.min(bubble.y, FLOOR_Y - 12),
          color: BUBBLE_COLORS[bubble.colorIdx] ?? "#FDE047",
          major: true,
        });
        removeDropBody(binding, bubble.id);
        state.falling.splice(i, 1);
      }
    }

    if (state.elapsedSec >= state.durationSec) {
      state.phase = "ended";
      removeShotBody(binding);
      state.shot = null;
      ended = true;
      break;
    }
  }

  if (state.shot) {
    state.shot.trail.push({ x: state.shot.x, y: state.shot.y });
    if (state.shot.trail.length > 12) {
      state.shot.trail.shift();
    }
  }

  return {
    scoreDelta,
    wallBounced,
    poppedCount,
    droppedCount,
    snapped,
    boardCleared,
    ended,
    burstPoints,
  };
}
