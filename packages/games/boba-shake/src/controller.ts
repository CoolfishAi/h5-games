import type { GameEvent } from "@h5-games/contract";
import { createScoreTimer, type DomScoreTimer, type ScoreTimerPhase } from "@h5-games/dom-kit";

export type BobaToppingId = "pearl" | "taro" | "cheese" | "mango" | "matcha";

export interface BobaToppingMeta {
  readonly id: BobaToppingId;
  readonly label: string;
  readonly emoji: string;
  readonly color: string;
}

export interface BobaOrderTemplate {
  readonly id: string;
  readonly name: string;
  readonly toppings: readonly [BobaToppingId, BobaToppingId, BobaToppingId];
}

export const BOBA_TOPPINGS: readonly BobaToppingMeta[] = [
  { id: "pearl", label: "珍珠", emoji: "⚫", color: "#92400E" },
  { id: "taro", label: "芋圆", emoji: "🟣", color: "#A855F7" },
  { id: "cheese", label: "芝士奶盖", emoji: "🧀", color: "#FDE047" },
  { id: "mango", label: "芒果冻", emoji: "🥭", color: "#FB923C" },
  { id: "matcha", label: "抹茶冻", emoji: "🍵", color: "#4ADE80" },
];

export const BOBA_TOPPING_MAP: Readonly<Record<BobaToppingId, BobaToppingMeta>> = {
  pearl: BOBA_TOPPINGS[0]!,
  taro: BOBA_TOPPINGS[1]!,
  cheese: BOBA_TOPPINGS[2]!,
  mango: BOBA_TOPPINGS[3]!,
  matcha: BOBA_TOPPINGS[4]!,
};

export const BOBA_ORDERS: readonly BobaOrderTemplate[] = [
  { id: "brown-sugar-boba", name: "黑糖波霸芝士厚乳", toppings: ["pearl", "taro", "cheese"] },
  { id: "mango-pomelo", name: "杨枝甘露波霸特调", toppings: ["mango", "pearl", "cheese"] },
  { id: "uji-matcha", name: "宇治抹茶芋圆拿铁", toppings: ["matcha", "taro", "cheese"] },
  { id: "tropical-double", name: "双冻鲜芒啵啵茶", toppings: ["mango", "matcha", "pearl"] },
  { id: "taro-milk-foam", name: "手作芋泥波霸奶盖", toppings: ["taro", "pearl", "cheese"] },
  { id: "matcha-mango-fizz", name: "青岚芒芒满杯摇", toppings: ["matcha", "mango", "taro"] },
];

export const BOBA_SHAKES_REQUIRED = 3;
export const BOBA_CUP_BASE_POINTS = 25;
export const BOBA_COMBO_BONUS_STEP = 5;
export const BOBA_MAX_COMBO_BONUS = 25;

const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 50;

export type BobaToppingOutcome = "added" | "ready_to_shake" | "wrong" | "need_shake" | "ignored";
export type BobaShakeOutcome = "shaking" | "served" | "need_toppings" | "ignored";

export class BobaShakeController {
  cupsServed = 0;
  orderIndex = 0;
  addedToppings: BobaToppingId[] = [];
  shakeCount = 0;
  shakeDirection: -1 | 0 | 1 = 0;
  statusText = "按客单顺序点击 3 份配料，再连点摇摇杯 3 次出杯！";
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
      onTick: () => {
        this.onUi?.();
      },
      getFinishMetrics: () => ({ cupsServed: this.cupsServed }),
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

  get currentOrder(): BobaOrderTemplate {
    return BOBA_ORDERS[this.orderIndex % BOBA_ORDERS.length] ?? BOBA_ORDERS[0]!;
  }

  get isReadyToShake(): boolean {
    return this.addedToppings.length >= this.currentOrder.toppings.length;
  }

  get expectedTopping(): BobaToppingId | null {
    return this.currentOrder.toppings[this.addedToppings.length] ?? null;
  }

  private loadOrder(index: number): void {
    this.orderIndex = index % BOBA_ORDERS.length;
    this.addedToppings = [];
    this.shakeCount = 0;
    this.shakeDirection = 0;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.cupsServed = 0;
    this.loadOrder(0);
    this.statusText = `首单：${this.currentOrder.name}，按顺序加入 3 份配料！`;
    this.statusTone = "neutral";
    this.timer.start();
  }

  tapTopping(toppingId: BobaToppingId): BobaToppingOutcome {
    if (!this.timer.syncClock()) return "ignored";

    const expected = this.expectedTopping;
    if (expected === null) {
      this.statusText = "配料已加满，快连点摇摇杯 3 次摇匀出杯！";
      this.statusTone = "neutral";
      this.onUi?.();
      return "need_shake";
    }

    if (toppingId !== expected) {
      const expectedMeta = BOBA_TOPPING_MAP[expected];
      this.statusText = `配料放错啦！应加入 ${expectedMeta.emoji}${expectedMeta.label}，连击重置`;
      this.statusTone = "bad";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return "wrong";
    }

    this.addedToppings.push(toppingId);
    const meta = BOBA_TOPPING_MAP[toppingId];
    if (this.isReadyToShake) {
      this.statusText = `已加入 ${meta.emoji}${meta.label}！快连点摇摇杯 3 次出杯！`;
      this.statusTone = "good";
      this.onUi?.();
      return "ready_to_shake";
    }

    this.statusText = `精准加料 ${meta.emoji}${meta.label}（${this.addedToppings.length}/3）`;
    this.statusTone = "good";
    this.onUi?.();
    return "added";
  }

  shakeCup(): BobaShakeOutcome {
    if (!this.timer.syncClock()) return "ignored";

    if (!this.isReadyToShake) {
      const expected = this.expectedTopping;
      const hint = expected ? `${BOBA_TOPPING_MAP[expected].emoji}${BOBA_TOPPING_MAP[expected].label}` : "配料";
      this.statusText = `还差配料未放齐！下一份：${hint}`;
      this.statusTone = "neutral";
      this.onUi?.();
      return "need_toppings";
    }

    this.shakeCount += 1;
    this.shakeDirection = this.shakeCount % 2 === 1 ? -1 : 1;

    if (this.shakeCount < BOBA_SHAKES_REQUIRED) {
      this.statusText = `用力摇匀中...（${this.shakeCount}/${BOBA_SHAKES_REQUIRED}）`;
      this.statusTone = "good";
      this.onUi?.();
      return "shaking";
    }

    const prevCombo = this.combo;
    const nextCombo = prevCombo + 1;
    const comboBonus = Math.min(BOBA_MAX_COMBO_BONUS, prevCombo * BOBA_COMBO_BONUS_STEP);
    const gain = this.timer.addScore(BOBA_CUP_BASE_POINTS + comboBonus, nextCombo, {
      syncClock: false,
    });
    this.cupsServed += 1;
    this.loadOrder(this.orderIndex + 1);
    this.statusText = `丝滑出杯 +${gain}（${nextCombo}连击）！新单：${this.currentOrder.name}`;
    this.statusTone = "good";
    this.onUi?.();
    return "served";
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
    this.cupsServed = 0;
    this.loadOrder(0);
    this.statusText = "按客单顺序点击 3 份配料，再连点摇摇杯 3 次出杯！";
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
