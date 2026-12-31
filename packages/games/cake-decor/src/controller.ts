import type { GameEvent } from "@h5-games/contract";

export type CakeTopping = "🍓" | "🧁" | "⭐" | "🍒";

export interface CakeSlotState {
  readonly index: number;
  readonly isTarget: boolean;
  topping: CakeTopping | null;
}

export interface CakeOrderTemplate {
  readonly id: string;
  readonly name: string;
  readonly targetIndices: readonly number[];
  readonly toppings: readonly CakeTopping[];
}

export const CAKE_SLOT_COUNT = 8;
export const CAKE_TARGET_COUNT = 6;
export const PIPE_BASE_POINTS = 15;
export const DELUXE_CAKE_BONUS = 40;

export const CAKE_ORDERS: readonly CakeOrderTemplate[] = [
  {
    id: "strawberry-crown",
    name: "法式草莓奶油塔",
    targetIndices: [0, 1, 2, 4, 5, 6],
    toppings: ["🍓", "🧁", "⭐", "🍒", "🍓", "⭐"],
  },
  {
    id: "macaron-waltz",
    name: "皇家马卡龙圆舞曲",
    targetIndices: [0, 1, 3, 4, 6, 7],
    toppings: ["🧁", "🍓", "🍒", "⭐", "🧁", "🍓"],
  },
  {
    id: "cherry-starlight",
    name: "星光樱桃慕斯",
    targetIndices: [1, 2, 3, 5, 6, 7],
    toppings: ["🍒", "⭐", "🍓", "🧁", "🍒", "⭐"],
  },
  {
    id: "velvet-rose",
    name: "丝绒莓果臻选",
    targetIndices: [0, 2, 3, 4, 5, 7],
    toppings: ["🍓", "⭐", "🧁", "🍒", "🍓", "🧁"],
  },
];

const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 40;

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export type PipeDecorOutcome = "placed" | "deluxe" | "duplicate" | "miss" | "ignored";

export class CakeDecorController {
  phase: "idle" | "playing" | "paused" | "ended" = "idle";
  score = 0;
  combo = 0;
  cakesServed = 0;
  elapsedMs = 0;
  orderIndex = 0;
  cursorAngleDeg = 0;
  nozzleIndex = 0;
  slots: CakeSlotState[] = [];
  nextToppingCursor = 0;
  statusText = "看准旋转裱花嘴对准发光槽，点击“点缀装饰”或按空格键";
  statusTone: "neutral" | "good" | "bad" = "neutral";

  private timer: ReturnType<typeof setInterval> | null = null;
  private lastWallMs: number | null = null;
  private lastProgressBucket = -1;
  private destroyed = false;

  constructor(
    private readonly durationSec: number,
    private readonly onEmit: (event: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.loadOrder(0);
  }

  get currentOrder(): CakeOrderTemplate {
    return CAKE_ORDERS[this.orderIndex % CAKE_ORDERS.length] ?? CAKE_ORDERS[0]!;
  }

  get filledTargetCount(): number {
    return this.slots.filter((s) => s.isTarget && s.topping !== null).length;
  }

  get nextTopping(): CakeTopping {
    const order = this.currentOrder;
    return order.toppings[this.nextToppingCursor % order.toppings.length] ?? "🍓";
  }

  private loadOrder(index: number): void {
    this.orderIndex = index % CAKE_ORDERS.length;
    const order = this.currentOrder;
    const targetSet = new Set(order.targetIndices);
    this.slots = Array.from({ length: CAKE_SLOT_COUNT }, (_, i) => ({
      index: i,
      isTarget: targetSet.has(i),
      topping: null,
    }));
    this.nextToppingCursor = 0;
  }

  private startInterval(): void {
    if (this.destroyed || this.timer !== null) return;
    this.lastWallMs = this.now();
    this.timer = setInterval(() => {
      if (this.destroyed || this.phase !== "playing") return;
      const cur = this.now();
      const prev = this.lastWallMs ?? cur;
      this.lastWallMs = cur;
      const wallDelta = cur - prev;
      if (Number.isFinite(wallDelta) && wallDelta > 0) {
        this.tick(wallDelta);
      }
    }, TICK_INTERVAL_MS);
  }

  private syncWallClock(): void {
    if (this.destroyed || this.phase !== "playing" || this.lastWallMs === null) {
      return;
    }
    const cur = this.now();
    const wallDelta = cur - this.lastWallMs;
    this.lastWallMs = cur;
    if (Number.isFinite(wallDelta) && wallDelta > 0) {
      this.tick(wallDelta);
    }
  }

  private expireIfPastDeadline(): void {
    if (this.destroyed || this.phase !== "playing" || this.lastWallMs === null) {
      return;
    }
    const cur = this.now();
    const wallDelta = cur - this.lastWallMs;
    const totalMs = Math.max(1, Math.round(this.durationSec * 1000));
    if (
      Number.isFinite(wallDelta) &&
      wallDelta > 0 &&
      this.elapsedMs + wallDelta >= totalMs
    ) {
      this.lastWallMs = cur;
      this.tick(wallDelta);
    }
  }

  start(): void {
    if (this.destroyed) return;
    this.stop();
    this.phase = "playing";
    this.score = 0;
    this.combo = 0;
    this.cakesServed = 0;
    this.elapsedMs = 0;
    this.cursorAngleDeg = 0;
    this.nozzleIndex = 0;
    this.loadOrder(0);
    this.statusText = "对准发光裱花槽点缀草莓马卡龙，集齐 6 颗出炉豪华蛋糕！";
    this.statusTone = "neutral";
    this.lastProgressBucket = -1;
    this.emitProgress();
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    this.startInterval();
    this.onUi?.();
  }

  pipeCurrentSlot(): PipeDecorOutcome {
    this.expireIfPastDeadline();
    if (this.destroyed || this.phase !== "playing") return "ignored";
    const slot = this.slots[this.nozzleIndex];
    if (!slot) return "ignored";

    if (slot.topping !== null) {
      const hadCombo = this.combo > 0;
      this.combo = 0;
      this.statusText = "该槽已点缀，重复裱花重置连击！";
      this.statusTone = "bad";
      if (hadCombo) {
        this.onEmit({ kind: "score", score: this.score, delta: 0, combo: 0 });
      }
      this.onUi?.();
      return "duplicate";
    }

    if (!slot.isTarget) {
      const hadCombo = this.combo > 0;
      this.combo = 0;
      this.statusText = "非发光裱花槽，连击重置！瞄准亮起槽位";
      this.statusTone = "bad";
      if (hadCombo) {
        this.onEmit({ kind: "score", score: this.score, delta: 0, combo: 0 });
      }
      this.onUi?.();
      return "miss";
    }

    const topping = this.nextTopping;
    slot.topping = topping;
    this.nextToppingCursor += 1;
    this.combo += 1;
    const stepGain = this.addScore(PIPE_BASE_POINTS + Math.min(20, this.combo));

    if (this.filledTargetCount >= CAKE_TARGET_COUNT) {
      this.cakesServed += 1;
      const bonusGain = this.addScore(DELUXE_CAKE_BONUS);
      const nextIdx = (this.orderIndex + 1) % CAKE_ORDERS.length;
      this.loadOrder(nextIdx);
      this.statusText = `豪华蛋糕出炉 +${stepGain + bonusGain}！新订单：${this.currentOrder.name}`;
      this.statusTone = "good";
      this.onUi?.();
      return "deluxe";
    }

    this.statusText = `精准点缀 ${topping} +${stepGain}（${this.filledTargetCount}/${CAKE_TARGET_COUNT}）`;
    this.statusTone = "good";
    this.onUi?.();
    return "placed";
  }

  tick(ms: number): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.elapsedMs += ms;
    const dtSec = ms / 1000;

    // Smooth circular turntable rotation (deg/s) gently ramping with cakesServed
    const degPerSec = 112 + Math.min(72, this.cakesServed * 12);
    this.cursorAngleDeg = (this.cursorAngleDeg + degPerSec * dtSec) % 360;
    this.nozzleIndex = Math.floor(this.cursorAngleDeg / (360 / CAKE_SLOT_COUNT)) % CAKE_SLOT_COUNT;

    this.emitProgress();

    const totalMs = Math.max(1, Math.round(this.durationSec * 1000));
    if (this.elapsedMs >= totalMs) {
      this.phase = "ended";
      this.stop();
      this.onEmit({
        kind: "finish",
        score: this.score,
        durationMs: Math.min(totalMs, Math.round(this.elapsedMs)),
      });
    }
    this.onUi?.();
  }

  pause(): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.syncWallClock();
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.stop();
    this.onUi?.();
  }

  resume(): void {
    if (this.destroyed || this.phase !== "paused") return;
    this.phase = "playing";
    this.startInterval();
    this.onUi?.();
  }

  reset(): void {
    if (this.destroyed) return;
    this.stop();
    this.phase = "idle";
    this.score = 0;
    this.combo = 0;
    this.cakesServed = 0;
    this.elapsedMs = 0;
    this.cursorAngleDeg = 0;
    this.nozzleIndex = 0;
    this.loadOrder(0);
    this.statusText = "看准旋转裱花嘴对准发光槽，点击“点缀装饰”或按空格键";
    this.statusTone = "neutral";
    this.onUi?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.lastWallMs = null;
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
  }

  private addScore(points: number): number {
    const next = clampScore(this.score + points);
    const delta = next - this.score;
    this.score = next;
    if (delta !== 0) {
      this.onEmit({ kind: "score", score: this.score, delta, combo: this.combo });
    }
    return delta;
  }

  private emitProgress(): void {
    const totalMs = Math.max(1, Math.round(this.durationSec * 1000));
    const clampedElapsed = Math.min(totalMs, Math.round(this.elapsedMs));
    const bucket = Math.floor(clampedElapsed / 100);
    if (bucket === this.lastProgressBucket && clampedElapsed < totalMs) return;
    this.lastProgressBucket = bucket;
    this.onEmit({
      kind: "progress",
      remainingMs: Math.max(0, totalMs - clampedElapsed),
      elapsedMs: clampedElapsed,
      progress: Math.min(1, clampedElapsed / totalMs),
    });
  }
}
