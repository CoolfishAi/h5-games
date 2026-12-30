import { ObjectPool } from "./pool.js";

export type ParticleShape = "circle" | "rect" | "star";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  drag: number;
  shape: ParticleShape;
}

export interface ParticleBurstOptions {
  readonly x: number;
  readonly y: number;
  readonly count?: number;
  readonly colors: readonly [string, ...string[]];
  readonly speedMin?: number;
  readonly speedMax?: number;
  readonly angleMin?: number;
  readonly angleMax?: number;
  readonly sizeMin?: number;
  readonly sizeMax?: number;
  readonly lifeMin?: number;
  readonly lifeMax?: number;
  readonly gravity?: number;
  readonly drag?: number;
  readonly shapes?: readonly [ParticleShape, ...ParticleShape[]];
}

export interface ParticleSystemOptions {
  readonly maxParticles?: number;
  readonly rng?: () => number;
}

const DEFAULT_MAX_PARTICLES = 180;
const DEFAULT_SHAPES: readonly [ParticleShape, ...ParticleShape[]] = [
  "circle",
  "rect",
];

function createEmptyParticle(): Particle {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 4,
    rotation: 0,
    vRot: 0,
    life: 0,
    maxLife: 1,
    color: "#FFFFFF",
    gravity: 0,
    drag: 1,
    shape: "circle",
  };
}

function resetParticle(p: Particle): void {
  p.x = 0;
  p.y = 0;
  p.vx = 0;
  p.vy = 0;
  p.size = 4;
  p.rotation = 0;
  p.vRot = 0;
  p.life = 0;
  p.maxLife = 1;
  p.color = "#FFFFFF";
  p.gravity = 0;
  p.drag = 1;
  p.shape = "circle";
}

function drawStar(
  ctx: Pick<
    CanvasRenderingContext2D,
    "beginPath" | "moveTo" | "lineTo" | "closePath" | "fill"
  >,
  radius: number,
): void {
  const spikes = 5;
  const inner = radius * 0.45;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i += 1) {
    const r = i % 2 === 0 ? radius : inner;
    const angle = (i * Math.PI) / spikes - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fill();
}

export class ParticleSystem {
  private readonly maxParticles: number;
  private readonly rng: () => number;
  private readonly pool: ObjectPool<Particle>;

  constructor(options: ParticleSystemOptions = {}) {
    const maxParticles = options.maxParticles ?? DEFAULT_MAX_PARTICLES;
    if (!Number.isInteger(maxParticles) || maxParticles <= 0) {
      throw new RangeError("maxParticles must be a positive integer");
    }
    this.maxParticles = maxParticles;
    this.rng = options.rng ?? Math.random;
    this.pool = new ObjectPool<Particle>({
      create: createEmptyParticle,
      reset: resetParticle,
      initialSize: Math.min(32, maxParticles),
      maxSize: maxParticles,
    });
  }

  getActiveCount(): number {
    return this.pool.getActiveCount();
  }

  burst(options: ParticleBurstOptions): number {
    const requested = Math.max(0, Math.floor(options.count ?? 16));
    const availableCapacity = Math.max(
      0,
      this.maxParticles - this.pool.getActiveCount(),
    );
    const spawnCount = Math.min(requested, availableCapacity);
    if (spawnCount === 0) {
      return 0;
    }

    const speedMin = options.speedMin ?? 90;
    const speedMax = options.speedMax ?? 320;
    const angleMin = options.angleMin ?? 0;
    const angleMax = options.angleMax ?? Math.PI * 2;
    const sizeMin = options.sizeMin ?? 4;
    const sizeMax = options.sizeMax ?? 11;
    const lifeMin = options.lifeMin ?? 0.35;
    const lifeMax = options.lifeMax ?? 0.85;
    const gravity = options.gravity ?? 420;
    const drag = options.drag ?? 0.98;
    const shapes = options.shapes ?? DEFAULT_SHAPES;

    for (let i = 0; i < spawnCount; i += 1) {
      const p = this.pool.acquire();
      const angle = angleMin + this.rng() * (angleMax - angleMin);
      const speed = speedMin + this.rng() * (speedMax - speedMin);
      const life = Math.max(0.05, lifeMin + this.rng() * (lifeMax - lifeMin));
      const colorIdx = Math.min(
        options.colors.length - 1,
        Math.floor(this.rng() * options.colors.length),
      );
      const shapeIdx = Math.min(
        shapes.length - 1,
        Math.floor(this.rng() * shapes.length),
      );

      p.x = options.x;
      p.y = options.y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = sizeMin + this.rng() * (sizeMax - sizeMin);
      p.rotation = this.rng() * Math.PI * 2;
      p.vRot = (this.rng() - 0.5) * 10;
      p.life = life;
      p.maxLife = life;
      p.color = options.colors[colorIdx] ?? options.colors[0];
      p.gravity = gravity;
      p.drag = drag;
      p.shape = shapes[shapeIdx] ?? shapes[0];
    }

    return spawnCount;
  }

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) {
      return;
    }
    const frameDragFactor = dt * 60;
    this.pool.forEachActive((p) => {
      p.life -= dt;
      if (p.life <= 0) {
        this.pool.release(p);
        return;
      }
      const damping = Math.pow(p.drag, frameDragFactor);
      p.vx *= damping;
      p.vy = p.vy * damping + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    });
  }

  render(
    ctx: Pick<
      CanvasRenderingContext2D,
      | "save"
      | "restore"
      | "translate"
      | "rotate"
      | "beginPath"
      | "arc"
      | "moveTo"
      | "lineTo"
      | "closePath"
      | "fill"
      | "fillRect"
      | "fillStyle"
      | "globalAlpha"
    >,
  ): void {
    if (this.pool.getActiveCount() === 0) {
      return;
    }
    ctx.save();
    this.pool.forEachActive((p) => {
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      if (p.shape === "circle") {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === "star") {
        drawStar(ctx, p.size * 0.65);
      } else {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.35, p.size, p.size * 0.7);
      }
      ctx.restore();
    });
    ctx.restore();
  }

  clear(): void {
    this.pool.releaseAll();
  }
}
