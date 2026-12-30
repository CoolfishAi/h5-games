export type BurgerIngredientKind = "patty" | "cheese" | "lettuce" | "tomato" | "bun";
export type FallingItemKind = BurgerIngredientKind | "coal";

export interface FallingBurgerItem {
  id: number;
  kind: FallingItemKind;
  x: number;
  y: number;
  vy: number;
  rotation: number;
  rotSpeed: number;
}

export interface BurgerFloatPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface BurgerBurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ServedBurgerFlyout {
  layers: BurgerIngredientKind[];
  x: number;
  y: number;
  timer: number;
  duration: number;
}

export interface BurgerStackState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  plateX: number;
  plateY: number;
  plateWidth: number;
  plateVelX: number;
  keyDir: number;
  stack: BurgerIngredientKind[];
  burgersServed: number;
  items: FallingBurgerItem[];
  nextItemId: number;
  spawnTimer: number;
  wobblePhase: number;
  shakeTimer: number;
  bannerText: string;
  bannerColor: string;
  bannerTimer: number;
  popups: BurgerFloatPopup[];
  particles: BurgerBurstParticle[];
  servedFlyout: ServedBurgerFlyout | null;
}

export interface BurgerStepResult {
  readonly scoreDelta: number;
  readonly ended: boolean;
  readonly sfx: "catch" | "bomb" | "win" | null;
}

const MAX_SCORE = 2000;
const PLATE_MIN_X = 115;
const PLATE_MAX_X = 635;
const LAYER_HEIGHT = 24;
const MEGA_BURGER_LAYERS = 5;
const MEGA_BURGER_BONUS = 35;

const INGREDIENT_POOL: readonly BurgerIngredientKind[] = [
  "patty",
  "cheese",
  "lettuce",
  "tomato",
  "bun",
];

const INGREDIENT_POINTS: Readonly<Record<BurgerIngredientKind, number>> = {
  patty: 12,
  cheese: 10,
  lettuce: 10,
  tomato: 10,
  bun: 14,
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export function createBurgerStackState(durationSec = 30): BurgerStackState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec,
    plateX: 375,
    plateY: 782,
    plateWidth: 184,
    plateVelX: 0,
    keyDir: 0,
    stack: [],
    burgersServed: 0,
    items: [],
    nextItemId: 1,
    spawnTimer: 0.2,
    wobblePhase: 0,
    shakeTimer: 0,
    bannerText: "",
    bannerColor: "#FACC15",
    bannerTimer: 0,
    popups: [],
    particles: [],
    servedFlyout: null,
  };
}

export function startBurgerStack(state: BurgerStackState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.elapsedSec = 0;
  state.plateX = 375;
  state.plateVelX = 0;
  state.keyDir = 0;
  state.stack = [];
  state.burgersServed = 0;
  state.items = [];
  state.nextItemId = 1;
  state.spawnTimer = 0.15;
  state.wobblePhase = 0;
  state.shakeTimer = 0;
  state.bannerText = "";
  state.bannerTimer = 0;
  state.popups = [];
  state.particles = [];
  state.servedFlyout = null;
}

export function moveBurgerPlateTo(state: BurgerStackState, targetX: number): void {
  if (state.phase !== "playing") return;
  const clamped = Math.max(PLATE_MIN_X, Math.min(PLATE_MAX_X, targetX));
  state.plateVelX = clamped - state.plateX;
  state.plateX = clamped;
}

export function setBurgerPlateKeyDir(state: BurgerStackState, dir: number): void {
  state.keyDir = Math.max(-1, Math.min(1, dir));
}

export function spawnBurgerItem(
  state: BurgerStackState,
  rng: () => number = Math.random,
  forcedKind?: FallingItemKind,
  forcedX?: number,
): FallingBurgerItem {
  const isCoal = forcedKind ? forcedKind === "coal" : rng() < 0.2;
  const kind: FallingItemKind = forcedKind
    ? forcedKind
    : isCoal
      ? "coal"
      : (INGREDIENT_POOL[Math.floor(rng() * INGREDIENT_POOL.length)] ?? "patty");
  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  const x =
    forcedX !== undefined
      ? Math.max(95, Math.min(655, forcedX))
      : 105 + rng() * 540;
  const baseVy = isCoal ? 390 : 340;
  const vy = baseVy + progress * 150 + rng() * 75;
  const item: FallingBurgerItem = {
    id: state.nextItemId++,
    kind,
    x,
    y: -36,
    vy,
    rotation: (rng() - 0.5) * 0.28,
    rotSpeed: (rng() - 0.5) * (isCoal ? 3.2 : 1.1),
  };
  state.items.push(item);
  return item;
}

function pushParticles(
  state: BurgerStackState,
  x: number,
  y: number,
  color: string,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.3;
    const speed = 110 + (i % 3) * 65;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 80,
      size: 6 + (i % 3) * 3,
      color,
      life: 0.45,
      maxLife: 0.45,
    });
  }
}

export function stepBurgerStack(
  state: BurgerStackState,
  dt: number,
  rng: () => number = Math.random,
): BurgerStepResult {
  if (state.phase !== "playing") {
    return { scoreDelta: 0, ended: false, sfx: null };
  }

  let scoreDelta = 0;
  let sfx: "catch" | "bomb" | "win" | null = null;
  state.elapsedSec += dt;
  state.wobblePhase += dt * 7.5;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);

  if (state.keyDir !== 0) {
    const nextX = Math.max(
      PLATE_MIN_X,
      Math.min(PLATE_MAX_X, state.plateX + state.keyDir * 640 * dt),
    );
    state.plateVelX = (nextX - state.plateX) * 0.45;
    state.plateX = nextX;
  } else {
    state.plateVelX *= Math.max(0, 1 - dt * 12);
  }

  if (state.servedFlyout) {
    state.servedFlyout.timer += dt;
    state.servedFlyout.y -= 520 * dt;
    state.servedFlyout.x += 120 * dt;
    if (state.servedFlyout.timer >= state.servedFlyout.duration) {
      state.servedFlyout = null;
    }
  }

  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnBurgerItem(state, rng);
    state.spawnTimer = Math.max(0.36, 0.62 - progress * 0.22);
  }

  const stackTopY = state.plateY - 30 - state.stack.length * LAYER_HEIGHT;
  const catchHalfWidth = state.plateWidth * 0.54;
  const survivors: FallingBurgerItem[] = [];

  for (const item of state.items) {
    item.y += item.vy * dt;
    item.rotation += item.rotSpeed * dt;

    const hitY = item.y >= stackTopY - 26 && item.y <= state.plateY + 10;
    const hitX = Math.abs(item.x - state.plateX) <= catchHalfWidth;

    if (hitY && hitX) {
      if (item.kind === "coal") {
        state.combo = 0;
        state.shakeTimer = 0.28;
        sfx = "bomb";
        if (state.stack.length > 0) {
          state.stack.pop();
          state.bannerText = "焦炭砸落! 顶层滑落";
        } else {
          state.bannerText = "躲开焦炭! 连击中断";
        }
        state.bannerColor = "#FB7185";
        state.bannerTimer = 0.7;
        state.popups.push({
          x: state.plateX,
          y: stackTopY - 24,
          text: "焦炭! 连击清零",
          color: "#FDA4AF",
          life: 0.75,
          maxLife: 0.75,
        });
        pushParticles(state, item.x, stackTopY, "#EF4444", 10);
      } else {
        state.combo += 1;
        state.stack.push(item.kind);
        const baseGain = INGREDIENT_POINTS[item.kind] + Math.min(8, state.combo);
        const nextScore = clampScore(state.score + baseGain);
        const gained = nextScore - state.score;
        state.score = nextScore;
        scoreDelta += gained;
        if (sfx !== "win") sfx = "catch";

        state.popups.push({
          x: state.plateX,
          y: stackTopY - 26,
          text: `+${gained}`,
          color: "#FEF08A",
          life: 0.65,
          maxLife: 0.65,
        });
        pushParticles(state, item.x, stackTopY, "#FACC15", 7);

        if (state.stack.length >= MEGA_BURGER_LAYERS) {
          state.burgersServed += 1;
          const afterBonus = clampScore(state.score + MEGA_BURGER_BONUS);
          const bonusGained = afterBonus - state.score;
          state.score = afterBonus;
          scoreDelta += bonusGained;
          sfx = "win";
          state.servedFlyout = {
            layers: [...state.stack],
            x: state.plateX,
            y: state.plateY - 30,
            timer: 0,
            duration: 0.58,
          };
          state.stack = [];
          state.bannerText = `巨无霸出餐! +${MEGA_BURGER_BONUS}`;
          state.bannerColor = "#FACC15";
          state.bannerTimer = 0.85;
          pushParticles(state, state.plateX, stackTopY - 30, "#F97316", 14);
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
