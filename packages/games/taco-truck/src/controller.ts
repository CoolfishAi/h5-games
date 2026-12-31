import type { GameEvent } from "@h5-games/contract";
import { createScoreTimer, type DomScoreTimer, type ScoreTimerPhase } from "@h5-games/dom-kit";

export type TacoIngredientId = "beef" | "guac" | "salsa" | "cheese" | "lime";

export interface TacoIngredientMeta {
  readonly id: TacoIngredientId;
  readonly label: string;
  readonly badgeChar: string;
  readonly chipBg: string;
  readonly chipColor: string;
}

export interface TacoOrderTemplate {
  readonly id: string;
  readonly name: string;
  readonly layers: readonly [TacoIngredientId, TacoIngredientId, TacoIngredientId];
  readonly isRush: boolean;
}

export const TACO_INGREDIENTS: readonly TacoIngredientMeta[] = [
  { id: "beef", label: "烤牛肉", badgeChar: "牛", chipBg: "#B91C1C", chipColor: "#FEF2F2" },
  { id: "guac", label: "鳄梨酱", badgeChar: "酪", chipBg: "#22C55E", chipColor: "#052E16" },
  { id: "salsa", label: "番茄莎莎", badgeChar: "茄", chipBg: "#EF4444", chipColor: "#FFF1F2" },
  { id: "cheese", label: "芝士碎", badgeChar: "芝", chipBg: "#FACC15", chipColor: "#422006" },
  { id: "lime", label: "青柠汁", badgeChar: "柠", chipBg: "#84CC16", chipColor: "#1A2E05" },
];

export const TACO_INGREDIENT_MAP: Readonly<Record<TacoIngredientId, TacoIngredientMeta>> = {
  beef: TACO_INGREDIENTS[0]!,
  guac: TACO_INGREDIENTS[1]!,
  salsa: TACO_INGREDIENTS[2]!,
  cheese: TACO_INGREDIENTS[3]!,
  lime: TACO_INGREDIENTS[4]!,
};

export const TACO_ORDERS: readonly TacoOrderTemplate[] = [
  { id: "fiesta-classic", name: "墨西哥招牌牛肉卷", layers: ["beef", "salsa", "cheese"], isRush: false },
  { id: "sunset-rush", name: "热辣牛油果加急卷", layers: ["beef", "guac", "lime"], isRush: true },
  { id: "triple-cheese", name: "黄金芝士莎莎卷", layers: ["cheese", "salsa", "guac"], isRush: false },
  { id: "citrus-grill-rush", name: "炙烤青柠双椒加急", layers: ["beef", "cheese", "lime"], isRush: true },
  { id: "verde-special", name: "翡翠鳄梨清爽卷", layers: ["guac", "salsa", "lime"], isRush: false },
  { id: "street-king-rush", name: "街头霸王特辣加急", layers: ["salsa", "beef", "cheese"], isRush: true },
];

export const TACO_BASE_POINTS = 25;
export const TACO_COMBO_STEP = 5;
export const TACO_MAX_COMBO_BONUS = 25;
export const TACO_RUSH_BONUS = 10;
export const TACO_RUSH_WINDOW_MS = 6500;

const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 50;

export type TacoLayerOutcome = "layered" | "ready_to_serve" | "wrong" | "already_full" | "ignored";
export type TacoServeOutcome = "served" | "served_rush" | "incomplete" | "ignored";

export class TacoTruckController {
  tacosServed = 0;
  rushServed = 0;
  orderIndex = 0;
  addedLayers: TacoIngredientId[] = [];
  rushRemainingMs = 0;
  statusText = "按顺序铺满 3 层馅料到玉米饼上，再点“热辣出餐”！";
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
        if (deltaMs > 0 && this.rushRemainingMs > 0) {
          this.rushRemainingMs = Math.max(0, this.rushRemainingMs - deltaMs);
        }
        this.onUi?.();
      },
      getFinishMetrics: () => ({
        tacosServed: this.tacosServed,
        rushServed: this.rushServed,
      }),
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

  get currentOrder(): TacoOrderTemplate {
    return TACO_ORDERS[this.orderIndex % TACO_ORDERS.length] ?? TACO_ORDERS[0]!;
  }

  get isReadyToServe(): boolean {
    return this.addedLayers.length >= this.currentOrder.layers.length;
  }

  get expectedIngredient(): TacoIngredientId | null {
    return this.currentOrder.layers[this.addedLayers.length] ?? null;
  }

  private loadOrder(index: number): void {
    this.orderIndex = index % TACO_ORDERS.length;
    this.addedLayers = [];
    this.rushRemainingMs = this.currentOrder.isRush ? TACO_RUSH_WINDOW_MS : 0;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.tacosServed = 0;
    this.rushServed = 0;
    this.loadOrder(0);
    this.statusText = `首单：${this.currentOrder.name}，按顺序装填 3 层馅料！`;
    this.statusTone = "neutral";
    this.timer.start();
  }

  addIngredient(ingredientId: TacoIngredientId): TacoLayerOutcome {
    if (!this.timer.syncClock()) return "ignored";

    const expected = this.expectedIngredient;
    if (expected === null) {
      this.statusText = "玉米饼馅料已装满，快点“热辣出餐”递给顾客！";
      this.statusTone = "neutral";
      this.onUi?.();
      return "already_full";
    }

    if (ingredientId !== expected) {
      const expectedMeta = TACO_INGREDIENT_MAP[expected];
      this.statusText = `配料顺序错啦！下一层应加「${expectedMeta.label}」，连击重置`;
      this.statusTone = "bad";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return "wrong";
    }

    this.addedLayers.push(ingredientId);
    const meta = TACO_INGREDIENT_MAP[ingredientId];
    if (this.isReadyToServe) {
      this.statusText = `铺好「${meta.label}」！快点击“热辣出餐”！`;
      this.statusTone = "good";
      this.onUi?.();
      return "ready_to_serve";
    }

    this.statusText = `精准铺层「${meta.label}」（${this.addedLayers.length}/3）`;
    this.statusTone = "good";
    this.onUi?.();
    return "layered";
  }

  serveTaco(): TacoServeOutcome {
    if (!this.timer.syncClock()) return "ignored";

    if (!this.isReadyToServe) {
      const expected = this.expectedIngredient;
      const hint = expected ? TACO_INGREDIENT_MAP[expected].label : "馅料";
      this.statusText = `塔可还没装满！下一层请加「${hint}」`;
      this.statusTone = "neutral";
      this.onUi?.();
      return "incomplete";
    }

    const order = this.currentOrder;
    const hitRush = order.isRush && this.rushRemainingMs > 0;
    const prevCombo = this.combo;
    const nextCombo = prevCombo + 1;
    const comboBonus = Math.min(TACO_MAX_COMBO_BONUS, prevCombo * TACO_COMBO_STEP);
    const rushBonus = hitRush ? TACO_RUSH_BONUS : 0;
    const gain = this.timer.addScore(
      TACO_BASE_POINTS + comboBonus + rushBonus,
      nextCombo,
      { syncClock: false },
    );

    this.tacosServed += 1;
    if (hitRush) this.rushServed += 1;
    this.loadOrder(this.orderIndex + 1);
    this.statusText = hitRush
      ? `加急极速出餐 +${gain}（${nextCombo}连击）！新单：${this.currentOrder.name}`
      : `热辣出餐 +${gain}（${nextCombo}连击）！新单：${this.currentOrder.name}`;
    this.statusTone = "good";
    this.onUi?.();
    return hitRush ? "served_rush" : "served";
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
    this.tacosServed = 0;
    this.rushServed = 0;
    this.loadOrder(0);
    this.statusText = "按顺序铺满 3 层馅料到玉米饼上，再点“热辣出餐”！";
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
