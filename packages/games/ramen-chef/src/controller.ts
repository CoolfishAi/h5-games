import type { GameEvent } from "@h5-games/contract";
import { createScoreTimer, type DomScoreTimer, type ScoreTimerPhase } from "@h5-games/dom-kit";

export type RamenBrothId = "tonkotsu" | "miso" | "spicy";
export type RamenToppingId = "chashu" | "egg" | "nori" | "bamboo";

export interface RamenBrothMeta {
  readonly id: RamenBrothId;
  readonly label: string;
  readonly emoji: string;
  readonly tint: string;
}

export interface RamenToppingMeta {
  readonly id: RamenToppingId;
  readonly label: string;
  readonly emoji: string;
}

export interface RamenOrderTemplate {
  readonly id: string;
  readonly name: string;
  readonly broth: RamenBrothId;
  readonly toppings: readonly [RamenToppingId, RamenToppingId];
  readonly isRush: boolean;
}

export const RAMEN_BROTHS: readonly RamenBrothMeta[] = [
  { id: "tonkotsu", label: "豚骨", emoji: "🥣", tint: "#FEF3C7" },
  { id: "miso", label: "味噌", emoji: "🍲", tint: "#F59E0B" },
  { id: "spicy", label: "辣汤", emoji: "🌶️", tint: "#EF4444" },
];

export const RAMEN_TOPPINGS: readonly RamenToppingMeta[] = [
  { id: "chashu", label: "叉烧", emoji: "🥩" },
  { id: "egg", label: "溏心蛋", emoji: "🥚" },
  { id: "nori", label: "海苔", emoji: "🌿" },
  { id: "bamboo", label: "竹笋", emoji: "🎋" },
];

export const RAMEN_BROTH_MAP: Readonly<Record<RamenBrothId, RamenBrothMeta>> = {
  tonkotsu: RAMEN_BROTHS[0]!,
  miso: RAMEN_BROTHS[1]!,
  spicy: RAMEN_BROTHS[2]!,
};

export const RAMEN_TOPPING_MAP: Readonly<Record<RamenToppingId, RamenToppingMeta>> = {
  chashu: RAMEN_TOPPINGS[0]!,
  egg: RAMEN_TOPPINGS[1]!,
  nori: RAMEN_TOPPINGS[2]!,
  bamboo: RAMEN_TOPPINGS[3]!,
};

export const RAMEN_ORDERS: readonly RamenOrderTemplate[] = [
  { id: "hakata-classic", name: "博多豚骨招牌面", broth: "tonkotsu", toppings: ["chashu", "egg"], isRush: false },
  { id: "sapporo-rush", name: "札幌浓味噌加急面", broth: "miso", toppings: ["chashu", "bamboo"], isRush: true },
  { id: "hell-spicy", name: "地狱赤辣溏心面", broth: "spicy", toppings: ["egg", "nori"], isRush: false },
  { id: "midnight-rush", name: "深夜豚骨海苔加急", broth: "tonkotsu", toppings: ["nori", "bamboo"], isRush: true },
  { id: "miso-egg", name: "醇香味噌玉子面", broth: "miso", toppings: ["egg", "nori"], isRush: false },
  { id: "spicy-chashu-rush", name: "爆辣叉烧竹笋加急", broth: "spicy", toppings: ["chashu", "bamboo"], isRush: true },
];

export const RAMEN_SERVE_BASE_POINTS = 25;
export const RAMEN_COMBO_STEP = 5;
export const RAMEN_MAX_COMBO_BONUS = 30;
export const RAMEN_RUSH_BONUS = 10;
export const RAMEN_RUSH_WINDOW_MS = 6500;

const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 50;

export type RamenSelectOutcome = "selected" | "removed" | "full" | "ignored";
export type RamenServeOutcome = "served" | "served_rush" | "mismatch" | "ignored";

export class RamenChefController {
  bowlsServed = 0;
  rushServed = 0;
  orderIndex = 0;
  selectedBroth: RamenBrothId | null = null;
  selectedToppings: RamenToppingId[] = [];
  rushRemainingMs = 0;
  statusText = "选好汤底 + 2 份配菜，点击“热腾腾上餐”！";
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
        bowlsServed: this.bowlsServed,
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

  get currentOrder(): RamenOrderTemplate {
    return RAMEN_ORDERS[this.orderIndex % RAMEN_ORDERS.length] ?? RAMEN_ORDERS[0]!;
  }

  get isBowlReady(): boolean {
    return this.selectedBroth !== null && this.selectedToppings.length === 2;
  }

  private loadOrder(index: number): void {
    this.orderIndex = index % RAMEN_ORDERS.length;
    this.selectedBroth = null;
    this.selectedToppings = [];
    this.rushRemainingMs = this.currentOrder.isRush ? RAMEN_RUSH_WINDOW_MS : 0;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.bowlsServed = 0;
    this.rushServed = 0;
    this.loadOrder(0);
    this.statusText = `首单：${this.currentOrder.name}，浇汤加菜后点击上餐！`;
    this.statusTone = "neutral";
    this.timer.start();
  }

  selectBroth(brothId: RamenBrothId): RamenSelectOutcome {
    if (!this.timer.syncClock()) return "ignored";
    this.selectedBroth = brothId;
    const meta = RAMEN_BROTH_MAP[brothId];
    this.statusText = `已注入 ${meta.emoji}${meta.label} 汤底`;
    this.statusTone = "neutral";
    this.onUi?.();
    return "selected";
  }

  toggleTopping(toppingId: RamenToppingId): RamenSelectOutcome {
    if (!this.timer.syncClock()) return "ignored";
    const existingIdx = this.selectedToppings.indexOf(toppingId);
    if (existingIdx !== -1) {
      this.selectedToppings.splice(existingIdx, 1);
      this.statusText = `已取下 ${RAMEN_TOPPING_MAP[toppingId].label}`;
      this.statusTone = "neutral";
      this.onUi?.();
      return "removed";
    }
    if (this.selectedToppings.length >= 2) {
      this.statusText = "配菜已满 2 份，可点击已选配菜替换或直接上餐";
      this.statusTone = "neutral";
      this.onUi?.();
      return "full";
    }
    this.selectedToppings.push(toppingId);
    const meta = RAMEN_TOPPING_MAP[toppingId];
    this.statusText = `加入 ${meta.emoji}${meta.label}（${this.selectedToppings.length}/2）`;
    this.statusTone = "good";
    this.onUi?.();
    return "selected";
  }

  serveBowl(): RamenServeOutcome {
    if (!this.timer.syncClock()) return "ignored";
    const order = this.currentOrder;
    const brothMatches = this.selectedBroth === order.broth;
    const requiredSet = new Set<RamenToppingId>(order.toppings);
    const toppingsMatch =
      this.selectedToppings.length === order.toppings.length &&
      this.selectedToppings.every((t) => requiredSet.has(t));

    if (!brothMatches || !toppingsMatch) {
      this.selectedBroth = null;
      this.selectedToppings = [];
      this.statusText = "口味不符或配菜未齐！已清碗重做，连击重置";
      this.statusTone = "bad";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return "mismatch";
    }

    const hitRush = order.isRush && this.rushRemainingMs > 0;
    const nextCombo = this.combo + 1;
    const comboBonus = Math.min(RAMEN_MAX_COMBO_BONUS, nextCombo * RAMEN_COMBO_STEP);
    const rushBonus = hitRush ? RAMEN_RUSH_BONUS : 0;
    const gain = this.timer.addScore(
      RAMEN_SERVE_BASE_POINTS + comboBonus + rushBonus,
      nextCombo,
      { syncClock: false },
    );

    this.bowlsServed += 1;
    if (hitRush) this.rushServed += 1;
    this.loadOrder(this.orderIndex + 1);
    this.statusText = hitRush
      ? `🔥 热卖加急秒上 +${gain}！新单：${this.currentOrder.name}`
      : `热腾腾上餐 +${gain}（${nextCombo}连击）！新单：${this.currentOrder.name}`;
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
    this.bowlsServed = 0;
    this.rushServed = 0;
    this.loadOrder(0);
    this.statusText = "选好汤底 + 2 份配菜，点击“热腾腾上餐”！";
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
