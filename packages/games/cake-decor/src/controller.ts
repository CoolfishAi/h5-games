import type { GameEvent } from "@h5-games/contract";
import { createScoreTimer, type DomScoreTimer, type ScoreTimerPhase } from "@h5-games/dom-kit";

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

export type PipeDecorOutcome = "placed" | "deluxe" | "duplicate" | "miss" | "ignored";

export class CakeDecorController {
  cakesServed = 0;
  orderIndex = 0;
  cursorAngleDeg = 0;
  nozzleIndex = 0;
  slots: CakeSlotState[] = [];
  nextToppingCursor = 0;
  statusText = "看准旋转裱花嘴对准发光槽，点击“点缀装饰”或按空格键";
  statusTone: "neutral" | "good" | "bad" = "neutral";

  private readonly timer: DomScoreTimer;

  constructor(
    durationSec: number,
    onEmit: (event: GameEvent) => void,
    private readonly onUi?: () => void,
    now: () => number = () => Date.now(),
  ) {
    this.timer = createScoreTimer({
      durationSec,
      tickIntervalMs: TICK_INTERVAL_MS,
      progressEmitIntervalMs: 100,
      maxScore: MAX_SCORE,
      now,
      onEmit,
      onTick: (_snap, deltaMs) => {
        if (deltaMs > 0) {
          const dtSec = deltaMs / 1000;
          const degPerSec = 112 + Math.min(72, this.cakesServed * 12);
          this.cursorAngleDeg = (this.cursorAngleDeg + degPerSec * dtSec) % 360;
          this.nozzleIndex =
            Math.floor(this.cursorAngleDeg / (360 / CAKE_SLOT_COUNT)) % CAKE_SLOT_COUNT;
        }
        this.onUi?.();
      },
    });
    this.loadOrder(0);
  }

  get phase(): ScoreTimerPhase {
    return this.timer.getSnapshot().phase;
  }

  get score(): number {
    return this.timer.getSnapshot().score;
  }

  set score(value: number) {
    this.timer.setScore(value);
  }

  get combo(): number {
    return this.timer.getSnapshot().combo;
  }

  get elapsedMs(): number {
    return this.timer.getSnapshot().elapsedMs;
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

  start(): void {
    if (this.timer.isDestroyed) return;
    this.cakesServed = 0;
    this.cursorAngleDeg = 0;
    this.nozzleIndex = 0;
    this.loadOrder(0);
    this.statusText = "对准发光裱花槽点缀草莓马卡龙，集齐 6 颗出炉豪华蛋糕！";
    this.statusTone = "neutral";
    this.timer.start();
  }

  pipeCurrentSlot(): PipeDecorOutcome {
    if (!this.timer.expireIfPastDeadline()) return "ignored";
    const slot = this.slots[this.nozzleIndex];
    if (!slot) return "ignored";

    if (slot.topping !== null) {
      this.statusText = "该槽已点缀，重复裱花重置连击！";
      this.statusTone = "bad";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return "duplicate";
    }

    if (!slot.isTarget) {
      this.statusText = "非发光裱花槽，连击重置！瞄准亮起槽位";
      this.statusTone = "bad";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return "miss";
    }

    const topping = this.nextTopping;
    slot.topping = topping;
    this.nextToppingCursor += 1;
    const nextCombo = this.combo + 1;
    const stepGain = this.timer.addScore(
      PIPE_BASE_POINTS + Math.min(20, nextCombo),
      nextCombo,
      { syncClock: false },
    );

    if (this.filledTargetCount >= CAKE_TARGET_COUNT) {
      this.cakesServed += 1;
      const bonusGain = this.timer.addScore(DELUXE_CAKE_BONUS, nextCombo, {
        syncClock: false,
      });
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
    this.timer.tick(ms);
  }

  pause(): void {
    if (this.timer.isDestroyed || this.phase !== "playing") return;
    this.timer.pause();
    this.onUi?.();
  }

  resume(): void {
    if (this.timer.isDestroyed || this.phase !== "paused") return;
    this.timer.resume();
    this.onUi?.();
  }

  reset(): void {
    if (this.timer.isDestroyed) return;
    this.cakesServed = 0;
    this.cursorAngleDeg = 0;
    this.nozzleIndex = 0;
    this.loadOrder(0);
    this.statusText = "看准旋转裱花嘴对准发光槽，点击“点缀装饰”或按空格键";
    this.statusTone = "neutral";
    this.timer.reset();
  }

  stop(): void {
    this.timer.stop();
  }

  destroy(): void {
    this.timer.destroy();
  }
}
