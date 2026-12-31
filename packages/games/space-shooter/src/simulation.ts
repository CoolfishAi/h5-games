export type SpaceShooterStatus = "idle" | "running" | "paused" | "finished";
export type SpaceEnemyKind = "drone" | "boss";

export interface LaserBolt {
  readonly id: number;
  x: number;
  y: number;
  readonly vy: number;
}

export interface SpaceEnemy {
  readonly id: number;
  readonly kind: SpaceEnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly radius: number;
  hp: number;
  readonly maxHp: number;
}

export interface SpaceParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  ageSec: number;
  maxAgeSec: number;
}

export interface SpaceScorePopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type SpaceShooterEvent =
  | {
      readonly kind: "enemy_destroyed";
      readonly enemyKind: SpaceEnemyKind;
      readonly x: number;
      readonly y: number;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
    }
  | {
      readonly kind: "enemy_hit";
      readonly enemyKind: SpaceEnemyKind;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "player_hit";
      readonly x: number;
      readonly y: number;
      readonly penalty: number;
      readonly appliedDelta: number;
      readonly score: number;
    }
  | {
      readonly kind: "laser_fired";
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "finish";
      readonly score: number;
      readonly durationMs: number;
      readonly metrics: Readonly<Record<string, number>>;
    };

export interface SpaceShooterConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly enemyPoints?: number;
  readonly bossPoints?: number;
  readonly hitPenalty?: number;
}

export interface SpaceShooterSnapshot {
  readonly status: SpaceShooterStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly shipX: number;
  readonly shipY: number;
  readonly shieldSec: number;
  readonly shakeSec: number;
  readonly bolts: readonly LaserBolt[];
  readonly enemies: readonly SpaceEnemy[];
  readonly particles: readonly SpaceParticle[];
  readonly popups: readonly SpaceScorePopup[];
}

export interface SpaceShooterSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  setShipX(x: number): void;
  moveShipBy(dx: number): void;
  spawnEnemyForTest(kind: SpaceEnemyKind, x: number, y: number, vy?: number): void;
  spawnBoltForTest(x: number, y: number): void;
  step(dtMs: number): readonly SpaceShooterEvent[];
  getSnapshot(): SpaceShooterSnapshot;
}

const MAX_SCORE = 2000;
const FIRE_INTERVAL_SEC = 0.17;
const SHIELD_DURATION_SEC = 0.8;
const BOLT_SPEED = -920;

export function createSpaceShooterSimulation(
  config: SpaceShooterConfig = {},
): SpaceShooterSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 25);
  const enemyPoints = config.enemyPoints ?? 10;
  const bossPoints = config.bossPoints ?? 30;
  const hitPenalty = config.hitPenalty ?? 15;

  const shipY = 824;
  const shipRadius = 40;

  let status: SpaceShooterStatus = "idle";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let dronesDestroyed = 0;
  let bossesDestroyed = 0;
  let hitsTaken = 0;
  let shipX = logicalWidth / 2;
  let shieldSec = 0;
  let shakeSec = 0;
  let fireAccumSec = 0;
  let spawnAccumSec = 0;
  let nextId = 1;
  let rngState = 0x3c6ef372;

  const bolts: LaserBolt[] = [];
  const enemies: SpaceEnemy[] = [];
  const particles: SpaceParticle[] = [];
  const popups: SpaceScorePopup[] = [];

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const clampShipX = (x: number): number =>
    Math.max(56, Math.min(logicalWidth - 56, x));

  const spawnExplosion = (x: number, y: number, color: string, count: number): void => {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + nextRand() * 0.4;
      const spd = 80 + nextRand() * 240;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 4 + nextRand() * 6,
        color,
        ageSec: 0,
        maxAgeSec: 0.46,
      });
    }
  };

  const spawnWave = (): void => {
    const roll = nextRand();
    if (roll < 0.24) {
      const x = 110 + nextRand() * (logicalWidth - 220);
      enemies.push({
        id: nextId++,
        kind: "boss",
        x,
        y: -70,
        vx: (nextRand() < 0.5 ? -1 : 1) * 55,
        vy: 120 + nextRand() * 35,
        radius: 56,
        hp: 3,
        maxHp: 3,
      });
    } else {
      const count = nextRand() < 0.5 ? 2 : 1;
      for (let i = 0; i < count; i += 1) {
        const x = 80 + nextRand() * (logicalWidth - 160);
        enemies.push({
          id: nextId++,
          kind: "drone",
          x,
          y: -50 - i * 48,
          vx: (nextRand() - 0.5) * 90,
          vy: 210 + nextRand() * 90,
          radius: 36,
          hp: 1,
          maxHp: 1,
        });
      }
    }
  };

  const resetInternal = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    dronesDestroyed = 0;
    bossesDestroyed = 0;
    hitsTaken = 0;
    shipX = logicalWidth / 2;
    shieldSec = 0;
    shakeSec = 0;
    fireAccumSec = 0;
    spawnAccumSec = 0;
    bolts.length = 0;
    enemies.length = 0;
    particles.length = 0;
    popups.length = 0;
  };

  return {
    start(): void {
      resetInternal();
      status = "running";
      spawnWave();
    },

    pause(): void {
      if (status === "running") status = "paused";
    },

    resume(): void {
      if (status === "paused") status = "running";
    },

    reset(): void {
      resetInternal();
      status = "idle";
    },

    setShipX(x: number): void {
      if (!Number.isFinite(x)) return;
      shipX = clampShipX(x);
    },

    moveShipBy(dx: number): void {
      if (!Number.isFinite(dx)) return;
      shipX = clampShipX(shipX + dx);
    },

    spawnEnemyForTest(kind, x, y, vy = 160): void {
      enemies.push({
        id: nextId++,
        kind,
        x,
        y,
        vx: 0,
        vy,
        radius: kind === "boss" ? 56 : 36,
        hp: kind === "boss" ? 3 : 1,
        maxHp: kind === "boss" ? 3 : 1,
      });
    },

    spawnBoltForTest(x, y): void {
      bolts.push({ id: nextId++, x, y, vy: BOLT_SPEED });
    },

    step(dtMs: number): readonly SpaceShooterEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, Math.min(50, dtMs)) / 1000;
      elapsedSec += dt;
      shieldSec = Math.max(0, shieldSec - dt);
      shakeSec = Math.max(0, shakeSec - dt);

      const events: SpaceShooterEvent[] = [];

      // Auto-fire laser bolts every 170ms
      fireAccumSec += dt;
      if (fireAccumSec >= FIRE_INTERVAL_SEC) {
        fireAccumSec -= FIRE_INTERVAL_SEC;
        const boltY = shipY - 46;
        bolts.push({ id: nextId++, x: shipX, y: boltY, vy: BOLT_SPEED });
        events.push({ kind: "laser_fired", x: shipX, y: boltY });
      }

      // Spawn enemies
      spawnAccumSec += dt;
      const spawnInterval = Math.max(0.55, 0.9 - (elapsedSec / durationSec) * 0.25);
      if (spawnAccumSec >= spawnInterval) {
        spawnAccumSec -= spawnInterval;
        spawnWave();
      }

      // Update bolts
      for (let i = bolts.length - 1; i >= 0; i -= 1) {
        const b = bolts[i]!;
        b.y += b.vy * dt;
        if (b.y < -40) bolts.splice(i, 1);
      }

      // Update particles & popups
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i]!;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const pop = popups[i]!;
        pop.ageSec += dt;
        if (pop.ageSec >= pop.maxAgeSec) popups.splice(i, 1);
      }

      // Update enemies & collisions
      for (let i = enemies.length - 1; i >= 0; i -= 1) {
        const en = enemies[i]!;
        en.x += en.vx * dt;
        en.y += en.vy * dt;
        if (en.x - en.radius < 24) {
          en.x = 24 + en.radius;
          en.vx = Math.abs(en.vx);
        } else if (en.x + en.radius > logicalWidth - 24) {
          en.x = logicalWidth - 24 - en.radius;
          en.vx = -Math.abs(en.vx);
        }

        // Bolt hits enemy
        let destroyed = false;
        for (let j = bolts.length - 1; j >= 0; j -= 1) {
          const b = bolts[j]!;
          const dx = b.x - en.x;
          const dy = b.y - en.y;
          const hitR = en.radius + 14;
          if (dx * dx + dy * dy <= hitR * hitR) {
            bolts.splice(j, 1);
            en.hp -= 1;
            if (en.hp <= 0) {
              destroyed = true;
              const pts = en.kind === "boss" ? bossPoints : enemyPoints;
              const prev = score;
              score = Math.min(MAX_SCORE, score + pts);
              const appliedDelta = score - prev;
              combo += 1;
              if (combo > maxCombo) maxCombo = combo;
              if (en.kind === "boss") bossesDestroyed += 1;
              else dronesDestroyed += 1;
              spawnExplosion(
                en.x,
                en.y,
                en.kind === "boss" ? "#FDE047" : "#38BDF8",
                en.kind === "boss" ? 16 : 9,
              );
              popups.push({
                x: en.x,
                y: en.y,
                text: en.kind === "boss" ? `母舰 +${pts}` : `+${pts}`,
                color: en.kind === "boss" ? "#FDE047" : "#E0F2FE",
                ageSec: 0,
                maxAgeSec: 0.72,
              });
              events.push({
                kind: "enemy_destroyed",
                enemyKind: en.kind,
                x: en.x,
                y: en.y,
                points: pts,
                appliedDelta,
                score,
                combo,
              });
              break;
            }
            spawnExplosion(b.x, b.y, "#FDE047", 4);
            events.push({
              kind: "enemy_hit",
              enemyKind: en.kind,
              x: b.x,
              y: b.y,
            });
          }
        }

        if (destroyed) {
          enemies.splice(i, 1);
          continue;
        }

        // Enemy hits player ship
        const sdx = en.x - shipX;
        const sdy = en.y - shipY;
        const crashR = en.radius + shipRadius - 10;
        if (sdx * sdx + sdy * sdy <= crashR * crashR) {
          enemies.splice(i, 1);
          if (shieldSec <= 0) {
            hitsTaken += 1;
            combo = 0;
            shieldSec = SHIELD_DURATION_SEC;
            shakeSec = 0.34;
            const prev = score;
            score = Math.max(0, score - hitPenalty);
            const appliedDelta = score - prev;
            spawnExplosion(shipX, shipY, "#FB923C", 12);
            popups.push({
              x: shipX,
              y: shipY - 64,
              text: `受损 -${hitPenalty}`,
              color: "#FCA5A5",
              ageSec: 0,
              maxAgeSec: 0.78,
            });
            events.push({
              kind: "player_hit",
              x: shipX,
              y: shipY,
              penalty: hitPenalty,
              appliedDelta,
              score,
            });
          }
          continue;
        }

        if (en.y > logicalHeight + 100) {
          enemies.splice(i, 1);
        }
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        const durationMs = Math.round(elapsedSec * 1000);
        events.push({
          kind: "finish",
          score,
          durationMs,
          metrics: { dronesDestroyed, bossesDestroyed, hitsTaken, maxCombo },
        });
      }

      return events;
    },

    getSnapshot(): SpaceShooterSnapshot {
      const remainingMs = Math.max(
        0,
        Math.round((durationSec - elapsedSec) * 1000),
      );
      return {
        status,
        logicalWidth,
        logicalHeight,
        durationSec,
        elapsedSec,
        remainingMs,
        score,
        combo,
        maxCombo,
        shipX,
        shipY,
        shieldSec,
        shakeSec,
        bolts,
        enemies,
        particles,
        popups,
      };
    },
  };
}
