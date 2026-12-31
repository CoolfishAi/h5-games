import type { GameEvent } from "@h5-games/contract";
import { createScoreTimer, type DomScoreTimer, type ScoreTimerPhase } from "@h5-games/dom-kit";

export type CocktailPourId = "curacao" | "peach" | "gin" | "grenadine" | "lime-fizz";

export interface CocktailPourMeta {
  readonly id: CocktailPourId;
  readonly label: string;
  readonly badgeChar: string;
  readonly liquidColor: string;
  readonly badgeTextColor: string;
}

export interface CocktailRecipeTemplate {
  readonly id: string;
  readonly name: string;
  readonly layers: readonly [CocktailPourId, CocktailPourId, CocktailPourId];
  readonly isRush: boolean;
}

export const COCKTAIL_POURS: readonly CocktailPourMeta[] = [
  { id: "curacao", label: "蓝柑", badgeChar: "蓝", liquidColor: "#0EA5E9", badgeTextColor: "#F0F9FF" },
  { id: "peach", label: "蜜桃", badgeChar: "桃", liquidColor: "#FB923C", badgeTextColor: "#431407" },
  { id: "gin", label: "金酒", badgeChar: "金", liquidColor: "#E2E8F0", badgeTextColor: "#0F172A" },
  { id: "grenadine", label: "石榴红", badgeChar: "榴", liquidColor: "#E11D48", badgeTextColor: "#FFF1F2" },
  { id: "lime-fizz", label: "青柠气泡", badgeChar: "柠", liquidColor: "#84CC16", badgeTextColor: "#1A2E05" },
];

export const COCKTAIL_POUR_MAP: Readonly<Record<CocktailPourId, CocktailPourMeta>> = {
  curacao: COCKTAIL_POURS[0]!,
  peach: COCKTAIL_POURS[1]!,
  gin: COCKTAIL_POURS[2]!,
  grenadine: COCKTAIL_POURS[3]!,
  "lime-fizz": COCKTAIL_POURS[4]!,
};

export const COCKTAIL_RECIPES: readonly CocktailRecipeTemplate[] = [
  { id: "starlight-lagoon", name: "星夜蓝湖分层特调", layers: ["grenadine", "curacao", "lime-fizz"], isRush: false },
  { id: "rooftop-sunset-rush", name: "天台落日VIP加急", layers: ["grenadine", "peach", "gin"], isRush: true },
  { id: "neon-fizz", name: "极光金酒气泡杯", layers: ["curacao", "gin", "lime-fizz"], isRush: false },
  { id: "ruby-velvet-rush", name: "绯红蜜桃VIP加急", layers: ["peach", "grenadine", "lime-fizz"], isRush: true },
  { id: "aurora-breeze", name: "微醺青柠蓝柑特调", layers: ["gin", "curacao", "peach"], isRush: false },
  { id: "midnight-spark-rush", name: "午夜星尘VIP加急", layers: ["grenadine", "gin", "curacao"], isRush: true },
];

export const COCKTAIL_SHAKES_REQUIRED = 2;
export const COCKTAIL_BASE_POINTS = 25;
export const COCKTAIL_COMBO_STEP = 5;
export const COCKTAIL_MAX_COMBO_BONUS = 25;
export const COCKTAIL_RUSH_BONUS = 10;
export const COCKTAIL_RUSH_WINDOW_MS = 6500;

const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 50;

export type CocktailPourOutcome = "poured" | "ready_to_shake" | "wrong" | "need_shake" | "ignored";
export type CocktailShakeOutcome = "shaking" | "served" | "served_rush" | "need_layers" | "ignored";

export class CocktailMixController {
  drinksServed = 0;
  rushServed = 0;
  recipeIndex = 0;
  pouredLayers: CocktailPourId[] = [];
  shakeCount = 0;
  shakeTilt: -1 | 0 | 1 = 0;
  rushRemainingMs = 0;
  statusText = "按配方顺序倒入 3 层基酒，再连点雪克杯 2 次摇匀出品！";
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
        drinksServed: this.drinksServed,
        rushServed: this.rushServed,
      }),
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

  get currentRecipe(): CocktailRecipeTemplate {
    return COCKTAIL_RECIPES[this.recipeIndex % COCKTAIL_RECIPES.length] ?? COCKTAIL_RECIPES[0]!;
  }

  get isReadyToShake(): boolean {
    return this.pouredLayers.length >= this.currentRecipe.layers.length;
  }

  get expectedPour(): CocktailPourId | null {
    return this.currentRecipe.layers[this.pouredLayers.length] ?? null;
  }

  private loadRecipe(index: number): void {
    this.recipeIndex = index % COCKTAIL_RECIPES.length;
    this.pouredLayers = [];
    this.shakeCount = 0;
    this.shakeTilt = 0;
    this.rushRemainingMs = this.currentRecipe.isRush ? COCKTAIL_RUSH_WINDOW_MS : 0;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.drinksServed = 0;
    this.rushServed = 0;
    this.loadRecipe(0);
    this.statusText = `首杯特调：${this.currentRecipe.name}，按顺序倒入 3 层酒液！`;
    this.statusTone = "neutral";
    this.timer.start();
  }

  pourIngredient(pourId: CocktailPourId): CocktailPourOutcome {
    if (!this.timer.syncClock()) return "ignored";

    const expected = this.expectedPour;
    if (expected === null) {
      this.statusText = "3 层酒液已分层倒满，快连点雪克杯 2 次点缀出品！";
      this.statusTone = "neutral";
      this.onUi?.();
      return "need_shake";
    }

    if (pourId !== expected) {
      const expectedMeta = COCKTAIL_POUR_MAP[expected];
      this.statusText = `层次倒错啦！下一层应倒入「${expectedMeta.label}」，连击重置`;
      this.statusTone = "bad";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return "wrong";
    }

    this.pouredLayers.push(pourId);
    const meta = COCKTAIL_POUR_MAP[pourId];
    if (this.isReadyToShake) {
      this.statusText = `已注入「${meta.label}」！快轻摇雪克杯 2 次出品！`;
      this.statusTone = "good";
      this.onUi?.();
      return "ready_to_shake";
    }

    this.statusText = `精准分层注入「${meta.label}」（${this.pouredLayers.length}/3）`;
    this.statusTone = "good";
    this.onUi?.();
    return "poured";
  }

  shakeCocktail(): CocktailShakeOutcome {
    if (!this.timer.syncClock()) return "ignored";

    if (!this.isReadyToShake) {
      const expected = this.expectedPour;
      const hint = expected ? COCKTAIL_POUR_MAP[expected].label : "基酒";
      this.statusText = `还没倒齐 3 层酒液！下一层请加「${hint}」`;
      this.statusTone = "neutral";
      this.onUi?.();
      return "need_layers";
    }

    this.shakeCount += 1;
    this.shakeTilt = this.shakeCount % 2 === 1 ? -1 : 1;

    if (this.shakeCount < COCKTAIL_SHAKES_REQUIRED) {
      this.statusText = `冰摇融合中...（${this.shakeCount}/${COCKTAIL_SHAKES_REQUIRED}）`;
      this.statusTone = "good";
      this.onUi?.();
      return "shaking";
    }

    const recipe = this.currentRecipe;
    const hitRush = recipe.isRush && this.rushRemainingMs > 0;
    const prevCombo = this.combo;
    const nextCombo = prevCombo + 1;
    const comboBonus = Math.min(COCKTAIL_MAX_COMBO_BONUS, prevCombo * COCKTAIL_COMBO_STEP);
    const rushBonus = hitRush ? COCKTAIL_RUSH_BONUS : 0;
    const gain = this.timer.addScore(
      COCKTAIL_BASE_POINTS + comboBonus + rushBonus,
      nextCombo,
      { syncClock: false },
    );

    this.drinksServed += 1;
    if (hitRush) this.rushServed += 1;
    this.loadRecipe(this.recipeIndex + 1);
    this.statusText = hitRush
      ? `VIP 加急特调出品 +${gain}（${nextCombo}连击）！新单：${this.currentRecipe.name}`
      : `星夜特调点缀出品 +${gain}（${nextCombo}连击）！新单：${this.currentRecipe.name}`;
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
    this.drinksServed = 0;
    this.rushServed = 0;
    this.loadRecipe(0);
    this.statusText = "按配方顺序倒入 3 层基酒，再连点雪克杯 2 次摇匀出品！";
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
