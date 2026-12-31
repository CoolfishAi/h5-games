export type ScoopFlavorKind = "strawberry" | "matcha" | "mango" | "blueberry";
export type FallingScoopKind = ScoopFlavorKind | "ice";

export interface FallingScoopItem {
  id: number;
  kind: FallingScoopKind;
  x: number;
  y: number;
  vy: number;
  rotation: number;
  rotSpeed: number;
}

export interface ScoopFloatPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface ScoopParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ServedConeFlyout {
  scoops: ScoopFlavorKind[];
  x: number;
  y: number;
  timer: number;
  duration: number;
}

export interface IcecreamScoopState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  coneX: number;
  coneY: number;
  coneWidth: number;
  coneVelX: number;
  keyDir: number;
  stack: ScoopFlavorKind[];
  conesServed: number;
  items: FallingScoopItem[];
  nextItemId: number;
  spawnTimer: number;
  wobblePhase: number;
  shakeTimer: number;
  bannerText: string;
  bannerColor: string;
  bannerTimer: number;
  popups: ScoopFloatPopup[];
  particles: ScoopParticle[];
  servedFlyout: ServedConeFlyout | null;
}

export interface IcecreamStepResult {
  readonly scoreDelta: number;
  readonly ended: boolean;
  readonly sfx: "catch" | "bomb" | "win" | null;
}

export const SCOOP_POINTS = 12;
export const MEGA_SERVE_SCOOPS = 5;
export const MEGA_SERVE_BASE_BONUS = 35;

const MAX_SCORE = 2000;
const CONE_MIN_X = 110;
const CONE_MAX_X = 640;
const SCOOP_STEP_Y = 38;

const FLAVOR_POOL: readonly ScoopFlavorKind[] = [
  "strawberry",
  "matcha",
  "mango",
  "blueberry",
];

const FLAVOR_PARTICLE_COLORS: Readonly<Record<ScoopFlavorKind, string>> = {
  strawberry: "#F472B6",
  matcha: "#4ADE80",
  mango: "#FBBF24",
  blueberry: "#60A5FA",
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export function createIcecreamScoopState(durationSec = 30): IcecreamScoopState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec,
    coneX: 375,
    coneY: 755,
    coneWidth: 164,
    coneVelX: 0,
    keyDir: 0,
    stack: [],
    conesServed: 0,
    items: [],
    nextItemId: 1,
    spawnTimer: 0.18,
    wobblePhase: 0,
    shakeTimer: 0,
    bannerText: "",
    bannerColor: "#FDE047",
    bannerTimer: 0,
    popups: [],
    particles: [],
    servedFlyout: null,
  };
}

export function startIcecreamScoop(state: IcecreamScoopState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.elapsedSec = 0;
  state.coneX = 375;
  state.coneVelX = 0;
  state.keyDir = 0;
  state.stack = [];
  state.conesServed = 0;
  state.items = [];
  state.nextItemId = 1;
  state.spawnTimer = 0.14;
  state.wobblePhase = 0;
  state.shakeTimer = 0;
  state.bannerText = "";
  state.bannerTimer = 0;
  state.popups = [];
  state.particles = [];
  state.servedFlyout = null;
}

export function moveIcecreamConeTo(state: IcecreamScoopState, targetX: number): void {
  if (state.phase !== "playing") return;
  const clamped = Math.max(CONE_MIN_X, Math.min(CONE_MAX_X, targetX));
  state.coneVelX = clamped - state.coneX;
  state.coneX = clamped;
}

export function setIcecreamConeKeyDir(state: IcecreamScoopState, dir: number): void {
  state.keyDir = Math.max(-1, Math.min(1, dir));
}

export function spawnScoopItem(
  state: IcecreamScoopState,
  rng: () => number = Math.random,
  forcedKind?: FallingScoopKind,
  forcedX?: number,
): FallingScoopItem {
  const isIce = forcedKind ? forcedKind === "ice" : rng() < 0.21;
  const kind: FallingScoopKind = forcedKind
    ? forcedKind
    : isIce
      ? "ice"
      : (FLAVOR_POOL[Math.floor(rng() * FLAVOR_POOL.length)] ?? "strawberry");
  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  const x =
    forcedX !== undefined
      ? Math.max(95, Math.min(655, forcedX))
      : 105 + rng() * 540;
  const baseVy = isIce ? 395 : 335;
  const vy = baseVy + progress * 155 + rng() * 70;
  const item: FallingScoopItem = {
    id: state.nextItemId++,
    kind,
    x,
    y: -38,
    vy,
    rotation: (rng() - 0.5) * 0.24,
    rotSpeed: (rng() - 0.5) * (isIce ? 3.4 : 1.0),
  };
  state.items.push(item);
  return item;
}

function pushParticles(
  state: IcecreamScoopState,
  x: number,
  y: number,
  color: string,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.25;
    const speed = 105 + (i % 3) * 65;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 85,
      size: 6 + (i % 3) * 3,
      color,
      life: 0.46,
      maxLife: 0.46,
    });
  }
}

export function stepIcecreamScoop(
  state: IcecreamScoopState,
  dt: number,
  rng: () => number = Math.random,
): IcecreamStepResult {
  if (state.phase !== "playing") {
    return { scoreDelta: 0, ended: false, sfx: null };
  }

  let scoreDelta = 0;
  let sfx: "catch" | "bomb" | "win" | null = null;
  state.elapsedSec += dt;
  state.wobblePhase += dt * 7.2;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);

  if (state.keyDir !== 0) {
    const nextX = Math.max(
      CONE_MIN_X,
      Math.min(CONE_MAX_X, state.coneX + state.keyDir * 640 * dt),
    );
    state.coneVelX = (nextX - state.coneX) * 0.45;
    state.coneX = nextX;
  } else {
    state.coneVelX *= Math.max(0, 1 - dt * 12);
  }

  if (state.servedFlyout) {
    state.servedFlyout.timer += dt;
    state.servedFlyout.y -= 500 * dt;
    state.servedFlyout.x += 110 * dt;
    if (state.servedFlyout.timer >= state.servedFlyout.duration) {
      state.servedFlyout = null;
    }
  }

  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnScoopItem(state, rng);
    state.spawnTimer = Math.max(0.36, 0.62 - progress * 0.22);
  }

  const stackTopY = state.coneY - 40 - state.stack.length * SCOOP_STEP_Y;
  const catchHalfWidth = state.coneWidth * 0.56;
  const survivors: FallingScoopItem[] = [];

  for (const item of state.items) {
    item.y += item.vy * dt;
    item.rotation += item.rotSpeed * dt;

    const hitY = item.y >= stackTopY - 28 && item.y <= state.coneY + 14;
    const hitX = Math.abs(item.x - state.coneX) <= catchHalfWidth;

    if (hitY && hitX) {
      if (item.kind === "ice") {
        state.combo = 0;
        state.shakeTimer = 0.28;
        sfx = "bomb";
        if (state.stack.length > 0) {
          state.stack.pop();
          state.bannerText = "融冰砸落! 顶球融化";
        } else {
          state.bannerText = "躲开融冰! 连击清零";
        }
        state.bannerColor = "#93C5FD";
        state.bannerTimer = 0.72;
        state.popups.push({
          x: state.coneX,
          y: stackTopY - 24,
          text: "融冰! 连击清零",
          color: "#BAE6FD",
          life: 0.72,
          maxLife: 0.72,
        });
        pushParticles(state, item.x, stackTopY, "#38BDF8", 10);
      } else {
        state.combo += 1;
        state.stack.push(item.kind);
        const nextScore = clampScore(state.score + SCOOP_POINTS);
        const gained = nextScore - state.score;
        state.score = nextScore;
        scoreDelta += gained;
        if (sfx !== "win") sfx = "catch";

        state.popups.push({
          x: state.coneX,
          y: stackTopY - 26,
          text: `+${gained}`,
          color: "#FEF08A",
          life: 0.65,
          maxLife: 0.65,
        });
        pushParticles(state, item.x, stackTopY, FLAVOR_PARTICLE_COLORS[item.kind], 8);

        if (state.stack.length >= MEGA_SERVE_SCOOPS) {
          state.conesServed += 1;
          const megaBonus = MEGA_SERVE_BASE_BONUS + Math.min(25, state.combo);
          const afterBonus = clampScore(state.score + megaBonus);
          const bonusGained = afterBonus - state.score;
          state.score = afterBonus;
          scoreDelta += bonusGained;
          sfx = "win";
          state.servedFlyout = {
            scoops: [...state.stack],
            x: state.coneX,
            y: state.coneY - 36,
            timer: 0,
            duration: 0.62,
          };
          state.stack = [];
          state.bannerText = `金樱桃特调! +${bonusGained}`;
          state.bannerColor = "#FDE047";
          state.bannerTimer = 0.88;
          pushParticles(state, state.coneX, stackTopY - 34, "#FDE047", 14);
        }
      }
      continue;
    }

    if (item.y < 950) {
      survivors.push(item);
    }
  }
  state.items = survivors;

  state.popups = state.popups.filter((p) => {
    p.life -= dt;
    p.y -= 68 * dt;
    return p.life > 0;
  });

  state.particles = state.particles.filter((pt) => {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 320 * dt;
    return pt.life > 0;
  });

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta, ended: true, sfx };
  }

  return { scoreDelta, ended: false, sfx };
}
