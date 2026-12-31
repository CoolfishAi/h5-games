import type { GameEvent } from "@h5-games/contract";
import { createScoreTimer, type DomScoreTimer, type ScoreTimerPhase } from "@h5-games/dom-kit";

export type FlowerTypeId = "rose" | "tulip" | "sunflower" | "babysbreath" | "hydrangea";

export interface FlowerMeta {
  readonly id: FlowerTypeId;
  readonly label: string;
  readonly emoji: string;
}

export interface BouquetRecipeTemplate {
  readonly id: string;
  readonly name: string;
  readonly flowers: readonly FlowerTypeId[];
}

export const FLOWER_TYPES: readonly FlowerMeta[] = [
  { id: "rose", label: "红玫瑰", emoji: "🌹" },
  { id: "tulip", label: "郁金香", emoji: "🌷" },
  { id: "sunflower", label: "向日葵", emoji: "🌻" },
  { id: "babysbreath", label: "满天星", emoji: "✨" },
  { id: "hydrangea", label: "绣球", emoji: "💐" },
];

export const FLOWER_META_MAP: Readonly<Record<FlowerTypeId, FlowerMeta>> = {
  rose: FLOWER_TYPES[0]!,
  tulip: FLOWER_TYPES[1]!,
  sunflower: FLOWER_TYPES[2]!,
  babysbreath: FLOWER_TYPES[3]!,
  hydrangea: FLOWER_TYPES[4]!,
};

export const BOUQUET_RECIPES: readonly BouquetRecipeTemplate[] = [
  { id: "first-love", name: "初恋玫瑰花束", flowers: ["rose", "tulip", "babysbreath"] },
  { id: "warm-sun", name: "向阳暖春花束", flowers: ["sunflower", "tulip", "hydrangea"] },
  { id: "royal-garden", name: "浪漫花园四枝礼束", flowers: ["rose", "tulip", "sunflower", "babysbreath"] },
  { id: "starry-tulip", name: "星光郁金香小束", flowers: ["tulip", "babysbreath", "hydrangea"] },
  { id: "spring-hydrangea", name: "春日绣球臻选束", flowers: ["hydrangea", "rose", "sunflower", "babysbreath"] },
  { id: "rose-galaxy", name: "双玫瑰星河大花束", flowers: ["rose", "rose", "babysbreath", "hydrangea"] },
];

export const BOUQUET_THREE_FLOWER_POINTS = 20;
export const BOUQUET_FOUR_FLOWER_POINTS = 30;
export const BOUQUET_COMBO_STEP = 5;
export const BOUQUET_MAX_COMBO_BONUS = 25;

const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 50;

export type FlowerPickOutcome = "picked" | "ready_to_wrap" | "wrong" | "already_full" | "ignored";
export type BouquetWrapOutcome = "wrapped" | "incomplete" | "ignored";

export class FlowerBouquetController {
  bouquetsWrapped = 0;
  recipeIndex = 0;
  filledSlots: boolean[] = [];
  pickedFlowers: FlowerTypeId[] = [];
  statusText = "按配方卡片采选鲜花，集齐后点击“系丝带打包”！";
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
      getFinishMetrics: () => ({ bouquetsWrapped: this.bouquetsWrapped }),
    });
    this.loadRecipe(0);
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

  get currentRecipe(): BouquetRecipeTemplate {
    return BOUQUET_RECIPES[this.recipeIndex % BOUQUET_RECIPES.length] ?? BOUQUET_RECIPES[0]!;
  }

  get remainingNeeded(): readonly FlowerTypeId[] {
    const out: FlowerTypeId[] = [];
    this.currentRecipe.flowers.forEach((f, idx) => {
      if (!this.filledSlots[idx]) out.push(f);
    });
    return out;
  }

  get isReadyToWrap(): boolean {
    return (
      this.filledSlots.length === this.currentRecipe.flowers.length &&
      this.filledSlots.every(Boolean)
    );
  }

  private loadRecipe(index: number): void {
    this.recipeIndex = index % BOUQUET_RECIPES.length;
    this.filledSlots = this.currentRecipe.flowers.map(() => false);
    this.pickedFlowers = [];
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.bouquetsWrapped = 0;
    this.loadRecipe(0);
    this.statusText = `首单花束：${this.currentRecipe.name}，采齐鲜花系丝带！`;
    this.statusTone = "neutral";
    this.timer.start();
  }

  pickFlower(flowerId: FlowerTypeId): FlowerPickOutcome {
    if (!this.timer.syncClock()) return "ignored";

    if (this.isReadyToWrap) {
      this.statusText = "花材已配齐！点击“系丝带打包”送出花束";
      this.statusTone = "neutral";
      this.onUi?.();
      return "already_full";
    }

    const matchIdx = this.currentRecipe.flowers.findIndex(
      (needed, idx) => needed === flowerId && !this.filledSlots[idx],
    );

    if (matchIdx === -1) {
      const meta = FLOWER_META_MAP[flowerId];
      this.statusText = `配方不需要更多 ${meta.emoji}${meta.label}，连击重置！`;
      this.statusTone = "bad";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return "wrong";
    }

    this.filledSlots[matchIdx] = true;
    this.pickedFlowers.push(flowerId);
    const meta = FLOWER_META_MAP[flowerId];

    if (this.isReadyToWrap) {
      this.statusText = `花材齐备！点击“系丝带打包”完成 ${this.currentRecipe.name}`;
      this.statusTone = "good";
      this.onUi?.();
      return "ready_to_wrap";
    }

    this.statusText = `已采选 ${meta.emoji}${meta.label}（${this.pickedFlowers.length}/${this.currentRecipe.flowers.length}）`;
    this.statusTone = "good";
    this.onUi?.();
    return "picked";
  }

  wrapBouquet(): BouquetWrapOutcome {
    if (!this.timer.syncClock()) return "ignored";

    if (!this.isReadyToWrap) {
      const left = this.remainingNeeded.length;
      this.statusText = `还差 ${left} 枝花材未放入，先采齐再系丝带！`;
      this.statusTone = "neutral";
      this.onUi?.();
      return "incomplete";
    }

    const isDeluxe = this.currentRecipe.flowers.length >= 4;
    const basePoints = isDeluxe ? BOUQUET_FOUR_FLOWER_POINTS : BOUQUET_THREE_FLOWER_POINTS;
    const prevCombo = this.combo;
    const nextCombo = prevCombo + 1;
    const comboBonus = Math.min(BOUQUET_MAX_COMBO_BONUS, prevCombo * BOUQUET_COMBO_STEP);
    const gain = this.timer.addScore(basePoints + comboBonus, nextCombo, {
      syncClock: false,
    });

    this.bouquetsWrapped += 1;
    this.loadRecipe(this.recipeIndex + 1);
    this.statusText = `🎀 打包礼成 +${gain}（${nextCombo}连击）！新订单：${this.currentRecipe.name}`;
    this.statusTone = "good";
    this.onUi?.();
    return "wrapped";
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
    this.bouquetsWrapped = 0;
    this.loadRecipe(0);
    this.statusText = "按配方卡片采选鲜花，集齐后点击“系丝带打包”！";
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
