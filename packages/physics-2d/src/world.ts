import Matter from "matter-js";

export interface PhysicsWorldOptions {
  readonly gravityX?: number;
  readonly gravityY?: number;
  readonly gravityScale?: number;
  readonly fixedDtMs?: number;
}

export interface CircleBodyOptions {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly label?: string;
  readonly restitution?: number;
  readonly friction?: number;
  readonly frictionAir?: number;
  readonly density?: number;
  readonly isStatic?: boolean;
  readonly isSensor?: boolean;
}

export interface RectBodyOptions {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly label?: string;
  readonly restitution?: number;
  readonly friction?: number;
  readonly frictionAir?: number;
  readonly density?: number;
  readonly angle?: number;
  readonly isStatic?: boolean;
  readonly isSensor?: boolean;
}

export interface WallBoundsOptions {
  readonly width: number;
  readonly height: number;
  readonly thickness?: number;
  readonly includeTop?: boolean;
  readonly restitution?: number;
  readonly friction?: number;
}

export interface PhysicsBodySnapshot {
  readonly id: number;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly vx: number;
  readonly vy: number;
  readonly isStatic: boolean;
  readonly radius?: number;
  readonly width?: number;
  readonly height?: number;
}

export interface PhysicsCollisionPair {
  readonly bodyAId: number;
  readonly bodyBId: number;
  readonly labelA: string;
  readonly labelB: string;
}

interface BodyMeta {
  readonly body: Matter.Body;
  readonly radius?: number;
  readonly width?: number;
  readonly height?: number;
}

const DEFAULT_FIXED_DT_MS = 1000 / 60;
const MAX_SUBSTEP_MS = 1000 / 60;
const MAX_FRAME_MS = 1000 / 20;

export class PhysicsWorld2D {
  private readonly engine: Matter.Engine;
  private readonly fixedDtMs: number;
  private readonly bodies = new Map<number, BodyMeta>();
  private readonly collisionListeners = new Set<
    (pairs: readonly PhysicsCollisionPair[]) => void
  >();
  private readonly handleCollisionStart: (
    event: Matter.IEventCollision<Matter.Engine>,
  ) => void;
  private destroyed = false;

  constructor(options: PhysicsWorldOptions = {}) {
    this.engine = Matter.Engine.create({
      gravity: {
        x: options.gravityX ?? 0,
        y: options.gravityY ?? 1,
        scale: options.gravityScale ?? 0.001,
      },
    });
    const rawFixedDt = options.fixedDtMs;
    this.fixedDtMs =
      rawFixedDt !== undefined && Number.isFinite(rawFixedDt) && rawFixedDt > 0
        ? Math.max(4, rawFixedDt)
        : DEFAULT_FIXED_DT_MS;

    this.handleCollisionStart = (event): void => {
      if (this.destroyed || this.collisionListeners.size === 0) {
        return;
      }
      const pairs: PhysicsCollisionPair[] = event.pairs.map((pair) => ({
        bodyAId: pair.bodyA.id,
        bodyBId: pair.bodyB.id,
        labelA: pair.bodyA.label,
        labelB: pair.bodyB.label,
      }));
      if (pairs.length === 0) {
        return;
      }
      for (const listener of [...this.collisionListeners]) {
        listener(pairs);
      }
    };

    Matter.Events.on(this.engine, "collisionStart", this.handleCollisionStart);
  }

  addCircle(options: CircleBodyOptions): number {
    this.assertNotDestroyed();
    const body = Matter.Bodies.circle(options.x, options.y, options.radius, {
      label: options.label ?? "circle",
      restitution: options.restitution ?? 0.35,
      friction: options.friction ?? 0.12,
      frictionAir: options.frictionAir ?? 0.01,
      density: options.density ?? 0.001,
      isStatic: options.isStatic ?? false,
      isSensor: options.isSensor ?? false,
    });
    Matter.Composite.add(this.engine.world, body);
    this.bodies.set(body.id, { body, radius: options.radius });
    return body.id;
  }

  addRect(options: RectBodyOptions): number {
    this.assertNotDestroyed();
    const body = Matter.Bodies.rectangle(
      options.x,
      options.y,
      options.width,
      options.height,
      {
        label: options.label ?? "rect",
        restitution: options.restitution ?? 0.25,
        friction: options.friction ?? 0.2,
        frictionAir: options.frictionAir ?? 0.01,
        density: options.density ?? 0.001,
        angle: options.angle ?? 0,
        isStatic: options.isStatic ?? false,
        isSensor: options.isSensor ?? false,
      },
    );
    Matter.Composite.add(this.engine.world, body);
    this.bodies.set(body.id, {
      body,
      width: options.width,
      height: options.height,
    });
    return body.id;
  }

  addWalls(bounds: WallBoundsOptions): readonly number[] {
    const thickness = Math.max(8, bounds.thickness ?? 40);
    const half = thickness / 2;
    const restitution = bounds.restitution ?? 0.4;
    const friction = bounds.friction ?? 0.2;
    const ids: number[] = [];

    ids.push(
      this.addRect({
        x: bounds.width / 2,
        y: bounds.height + half,
        width: bounds.width + thickness * 2,
        height: thickness,
        label: "wall-bottom",
        isStatic: true,
        restitution,
        friction,
      }),
    );
    ids.push(
      this.addRect({
        x: -half,
        y: bounds.height / 2,
        width: thickness,
        height: bounds.height + thickness * 2,
        label: "wall-left",
        isStatic: true,
        restitution,
        friction,
      }),
    );
    ids.push(
      this.addRect({
        x: bounds.width + half,
        y: bounds.height / 2,
        width: thickness,
        height: bounds.height + thickness * 2,
        label: "wall-right",
        isStatic: true,
        restitution,
        friction,
      }),
    );
    if (bounds.includeTop === true) {
      ids.push(
        this.addRect({
          x: bounds.width / 2,
          y: -half,
          width: bounds.width + thickness * 2,
          height: thickness,
          label: "wall-top",
          isStatic: true,
          restitution,
          friction,
        }),
      );
    }

    return ids;
  }

  removeBody(id: number): boolean {
    const meta = this.bodies.get(id);
    if (!meta) {
      return false;
    }
    this.bodies.delete(id);
    Matter.Composite.remove(this.engine.world, meta.body);
    return true;
  }

  getBody(id: number): PhysicsBodySnapshot | undefined {
    const meta = this.bodies.get(id);
    return meta ? this.toSnapshot(meta) : undefined;
  }

  listBodies(): readonly PhysicsBodySnapshot[] {
    const list: PhysicsBodySnapshot[] = [];
    for (const meta of this.bodies.values()) {
      list.push(this.toSnapshot(meta));
    }
    return list;
  }

  setPosition(id: number, x: number, y: number): boolean {
    const meta = this.bodies.get(id);
    if (!meta) {
      return false;
    }
    Matter.Body.setPosition(meta.body, { x, y });
    return true;
  }

  setVelocity(id: number, vx: number, vy: number): boolean {
    const meta = this.bodies.get(id);
    if (!meta) {
      return false;
    }
    Matter.Body.setVelocity(meta.body, { x: vx, y: vy });
    return true;
  }

  applyForce(id: number, fx: number, fy: number): boolean {
    const meta = this.bodies.get(id);
    if (!meta) {
      return false;
    }
    Matter.Body.applyForce(meta.body, meta.body.position, { x: fx, y: fy });
    return true;
  }

  onCollisionStart(
    listener: (pairs: readonly PhysicsCollisionPair[]) => void,
  ): () => void {
    this.collisionListeners.add(listener);
    return () => {
      this.collisionListeners.delete(listener);
    };
  }

  step(dtSec?: number): void {
    if (this.destroyed) {
      return;
    }
    const rawMs = dtSec !== undefined ? dtSec * 1000 : this.fixedDtMs;
    if (!Number.isFinite(rawMs) || rawMs <= 0) {
      return;
    }
    const clampedMs = Math.min(MAX_FRAME_MS, rawMs);
    const substepLimit = Math.min(this.fixedDtMs, MAX_SUBSTEP_MS);
    let remaining = clampedMs;
    while (remaining > 0.001) {
      const slice = Math.min(substepLimit, remaining);
      Matter.Engine.update(this.engine, slice);
      remaining -= slice;
    }
  }

  clear(): void {
    if (this.destroyed) {
      return;
    }
    this.bodies.clear();
    Matter.Composite.clear(this.engine.world, false);
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.collisionListeners.clear();
    this.bodies.clear();
    Matter.Events.off(this.engine, "collisionStart", this.handleCollisionStart);
    Matter.Composite.clear(this.engine.world, false);
    Matter.Engine.clear(this.engine);
  }

  private assertNotDestroyed(): void {
    if (this.destroyed) {
      throw new Error("PhysicsWorld2D has already been destroyed");
    }
  }

  private toSnapshot(meta: BodyMeta): PhysicsBodySnapshot {
    const { body } = meta;
    return {
      id: body.id,
      label: body.label,
      x: body.position.x,
      y: body.position.y,
      angle: body.angle,
      vx: body.velocity.x,
      vy: body.velocity.y,
      isStatic: body.isStatic,
      ...(meta.radius !== undefined ? { radius: meta.radius } : {}),
      ...(meta.width !== undefined ? { width: meta.width } : {}),
      ...(meta.height !== undefined ? { height: meta.height } : {}),
    };
  }
}

export function createPhysicsWorld2D(
  options?: PhysicsWorldOptions,
): PhysicsWorld2D {
  return new PhysicsWorld2D(options);
}
