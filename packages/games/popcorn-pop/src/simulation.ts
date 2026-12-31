export type PopcornKernelKind = "golden" | "caramel" | "burnt";

export interface PopcornKernel {
  id: number;
  kind: PopcornKernelKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  rotSpeed: number;
  popped: boolean;
}

export interface PopcornPuffParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface PopcornFloatPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface SwipeTrailPoint {
  x: number;
  y: number;
  life: number;
}

export interface PopcornPopState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  poppedCount: number;
  elapsedSec: number;
  durationSec: number;
  boxRecoil: number;
  shakeTimer: number;
  bannerText: string;
  bannerColor: string;
  bannerTimer: number;
  kernels: PopcornKernel[];
  nextKernelId: number;
  spawnTimer: number;
  particles: PopcornPuffParticle[];
  popups: PopcornFloatPopup[];
  trail: SwipeTrailPoint[];
}

export interface PopcornHitResult {
  readonly hitKind: PopcornKernelKind | null;
  readonly scoreDelta: number;
  readonly sfx: "catch" | "bomb" | "win" | null;
}

export interface PopcornStepResult {
  readonly ended: boolean;
}

export const GOLDEN_KERNEL_POINTS = 15;
export const CARAMEL_PUFF_POINTS = 30;
const MAX_SCORE = 2000;
const GRAVITY = 880;
const LAUNCH_X = 375;
const LAUNCH_Y = 780;

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export function createPopcornPopState(durationSec = 30): PopcornPopState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    poppedCount: 0,
    elapsedSec: 0,
    durationSec,
    boxRecoil: 0,
    shakeTimer: 0,
    bannerText: "",
    bannerColor: "#FDE047",
    bannerTimer: 0,
    kernels: [],
    nextKernelId: 1,
    spawnTimer: 0.14,
    particles: [],
    popups: [],
    trail: [],
  };
}

export function startPopcornPop(state: PopcornPopState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.poppedCount = 0;
  state.elapsedSec = 0;
  state.boxRecoil = 0;
  state.shakeTimer = 0;
  state.bannerText = "";
  state.bannerTimer = 0;
  state.kernels = [];
  state.nextKernelId = 1;
  state.spawnTimer = 0.12;
  state.particles = [];
  state.popups = [];
  state.trail = [];
}

export function spawnPopcornKernel(
  state: PopcornPopState,
  rng: () => number = Math.random,
  forcedKind?: PopcornKernelKind,
  forcedPos?: { readonly x: number; readonly y: number },
): PopcornKernel {
  const roll = rng();
  const kind: PopcornKernelKind = forcedKind
    ? forcedKind
    : roll < 0.18
      ? "burnt"
      : roll < 0.4
        ? "caramel"
        : "golden";

  const radius = kind === "caramel" ? 48 : kind === "burnt" ? 36 : 38;
  const x = forcedPos ? forcedPos.x : LAUNCH_X + (rng() - 0.5) * 140;
  const y = forcedPos ? forcedPos.y : LAUNCH_Y;
  const vx = forcedPos ? 0 : (rng() - 0.5) * 420;
  const vy = forcedPos ? -120 : -(820 + rng() * 230);

  const kernel: PopcornKernel = {
    id: state.nextKernelId++,
    kind,
    x,
    y,
    vx,
    vy,
    radius,
    rotation: rng() * Math.PI * 2,
    rotSpeed: (rng() - 0.5) * 4.5,
    popped: false,
  };
  state.kernels.push(kernel);
  state.boxRecoil = 1;
  return kernel;
}

function pushBurstParticles(
  state: PopcornPopState,
  x: number,
  y: number,
  colors: readonly string[],
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.18;
    const speed = 130 + (i % 4) * 58;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      size: 7 + (i % 3) * 4,
      color: colors[i % colors.length] ?? "#FDE047",
      life: 0.46,
      maxLife: 0.46,
    });
  }
}

function popKernelInstance(state: PopcornPopState, kernel: PopcornKernel): PopcornHitResult {
  kernel.popped = true;

  if (kernel.kind === "burnt") {
    state.combo = 0;
    state.shakeTimer = 0.28;
    state.bannerText = "焦糊玉米! 连击中断";
    state.bannerColor = "#FB7185";
    state.bannerTimer = 0.72;
    state.popups.push({
      x: kernel.x,
      y: kernel.y - 18,
      text: "焦糊! 连击清零",
      color: "#FDA4AF",
      life: 0.72,
      maxLife: 0.72,
    });
    pushBurstParticles(state, kernel.x, kernel.y, ["#475569", "#EF4444", "#94A3B8"], 12);
    return { hitKind: "burnt", scoreDelta: 0, sfx: "bomb" };
  }

  state.combo += 1;
  state.poppedCount += 1;
  const multiplier = 1 + Math.min(0.8, (state.combo - 1) * 0.1);
  const base = kernel.kind === "caramel" ? CARAMEL_PUFF_POINTS : GOLDEN_KERNEL_POINTS;
  const points = Math.round(base * multiplier);
  const nextScore = clampScore(state.score + points);
  const delta = nextScore - state.score;
  state.score = nextScore;

  if (kernel.kind === "caramel") {
    state.bannerText = `焦糖黄油大爆! +${delta}`;
    state.bannerColor = "#FDE047";
    state.bannerTimer = 0.62;
    state.popups.push({
      x: kernel.x,
      y: kernel.y - 20,
      text: `焦糖 +${delta}`,
      color: "#FDE047",
      life: 0.72,
      maxLife: 0.72,
    });
    pushBurstParticles(state, kernel.x, kernel.y, ["#FDE047", "#F59E0B", "#FFFBEB"], 14);
    return { hitKind: "caramel", scoreDelta: delta, sfx: "win" };
  }

  state.popups.push({
    x: kernel.x,
    y: kernel.y - 16,
    text: `+${delta}`,
    color: "#FEF3C7",
    life: 0.62,
    maxLife: 0.62,
  });
  pushBurstParticles(state, kernel.x, kernel.y, ["#FFFBEB", "#FDE047", "#FBBF24"], 9);
  return { hitKind: "golden", scoreDelta: delta, sfx: "catch" };
}

export function hitPopcornAt(
  state: PopcornPopState,
  x: number,
  y: number,
): PopcornHitResult {
  if (state.phase !== "playing") {
    return { hitKind: null, scoreDelta: 0, sfx: null };
  }

  state.trail.push({ x, y, life: 0.22 });
  if (state.trail.length > 18) state.trail.shift();

  let best: PopcornKernel | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const kernel of state.kernels) {
    if (kernel.popped) continue;
    const dx = kernel.x - x;
    const dy = kernel.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist <= kernel.radius + 28 && dist < bestDist) {
      bestDist = dist;
      best = kernel;
    }
  }

  if (!best) {
    return { hitKind: null, scoreDelta: 0, sfx: null };
  }

  return popKernelInstance(state, best);
}

export function popHighestGoldenKernel(state: PopcornPopState): PopcornHitResult {
  if (state.phase !== "playing") {
    return { hitKind: null, scoreDelta: 0, sfx: null };
  }

  let highest: PopcornKernel | null = null;
  for (const kernel of state.kernels) {
    if (kernel.popped || kernel.kind === "burnt") continue;
    if (kernel.y > 840) continue;
    if (!highest || kernel.y < highest.y) {
      highest = kernel;
    }
  }

  if (!highest) {
    return { hitKind: null, scoreDelta: 0, sfx: null };
  }

  return popKernelInstance(state, highest);
}

export function stepPopcornPop(
  state: PopcornPopState,
  dt: number,
  rng: () => number = Math.random,
): PopcornStepResult {
  if (state.phase !== "playing") {
    return { ended: false };
  }

  state.elapsedSec += dt;
  state.boxRecoil = Math.max(0, state.boxRecoil - dt * 5.2);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0 && state.elapsedSec < state.durationSec - 0.6) {
    const burst = rng() < 0.35 + progress * 0.25 ? 2 : 1;
    for (let i = 0; i < burst; i += 1) {
      spawnPopcornKernel(state, rng);
    }
    state.spawnTimer = Math.max(0.42, 0.72 - progress * 0.24);
  }

  const survivors: PopcornKernel[] = [];
  for (const kernel of state.kernels) {
    if (kernel.popped) continue;
    kernel.x += kernel.vx * dt;
    kernel.y += kernel.vy * dt;
    kernel.vy += GRAVITY * dt;
    kernel.rotation += kernel.rotSpeed * dt;

    // Gentle wall bounce inside the cinema stage
    if (kernel.x < 72) {
      kernel.x = 72;
      kernel.vx = Math.abs(kernel.vx) * 0.85;
    } else if (kernel.x > 678) {
      kernel.x = 678;
      kernel.vx = -Math.abs(kernel.vx) * 0.85;
    }

    if (kernel.y < 960) {
      survivors.push(kernel);
    }
  }
  state.kernels = survivors;

  state.particles = state.particles.filter((pt) => {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 380 * dt;
    return pt.life > 0;
  });

  state.popups = state.popups.filter((pop) => {
    pop.life -= dt;
    pop.y -= 72 * dt;
    return pop.life > 0;
  });

  state.trail = state.trail.filter((pt) => {
    pt.life -= dt;
    return pt.life > 0;
  });

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { ended: true };
  }

  return { ended: false };
}
