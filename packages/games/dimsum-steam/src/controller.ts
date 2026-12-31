import type { GameEvent } from "@h5-games/contract";
import { createScoreTimer, type DomScoreTimer, type ScoreTimerPhase } from "@h5-games/dom-kit";

export type DimsumItemId = "har-gow" | "siu-mai" | "char-siu" | "egg-tart" | "phoenix-claw";

export interface DimsumItemMeta {
  readonly id: DimsumItemId;
  readonly label: string;
  readonly badgeChar: string;
  readonly badgeBg: string;
  readonly badgeColor: string;
}

export interface DimsumOrderTemplate {
  readonly id: string;
  readonly name: string;
  readonly items: readonly [DimsumItemId, DimsumItemId, DimsumItemId];
  readonly isRush: boolean;
}

export const DIMSUM_ITEMS: readonly DimsumItemMeta[] = [
  { id: "har-gow", label: "虾饺", badgeChar: "虾", badgeBg: "#FB7185", badgeColor: "#FFF1F2" },
  { id: "siu-mai", label: "烧卖", badgeChar: "烧", badgeBg: "#FACC15", badgeColor: "#422006" },
  { id: "char-siu", label: "叉烧包", badgeChar: "包", badgeBg: "#F97316", badgeColor: "#FFFBEB" },
  { id: "egg-tart", label: "蛋挞", badgeChar: "挞", badgeBg: "#F59E0B", badgeColor: "#291404" },
  { id: "phoenix-claw", label: "凤爪", badgeChar: "爪", badgeBg: "#DC2626", badgeColor: "#FEF2F2" },
];

export const DIMSUM_ITEM_MAP: Readonly<Record<DimsumItemId, DimsumItemMeta>> = {
  "har-gow": DIMSUM_ITEMS[0]!,
  "siu-mai": DIMSUM_ITEMS[1]!,
  "char-siu": DIMSUM_ITEMS[2]!,
  "egg-tart": DIMSUM_ITEMS[3]!,
  "phoenix-claw": DIMSUM_ITEMS[4]!,
};

export const DIMSUM_ORDERS: readonly DimsumOrderTemplate[] = [
  { id: "canton-classic", name: "四大天王头笼", items: ["har-gow", "siu-mai", "char-siu"], isRush: false },
  { id: "morning-rush", name: "早市加急黄金笼", items: ["har-gow", "egg-tart", "siu-mai"], isRush: true },
  { id: "tea-house-deluxe", name: "西关茶楼招牌笼", items: ["char-siu", "phoenix-claw", "egg-tart"], isRush: false },
  { id: "double-shrimp-rush", name: "双拼虾饺加急笼", items: ["har-gow", "har-gow", "phoenix-claw"], isRush: true },
  { id: "golden-pastry", name: "酥香蛋挞烧卖笼", items: ["siu-mai", "egg-tart", "char-siu"], isRush: false },
  { id: "spicy-claw-rush", name: "豉汁凤爪加急笼", items: ["phoenix-claw", "siu-mai", "har-gow"], isRush: true },
];

export const DIMSUM_BASE_POINTS = 25;
export const DIMSUM_COMBO_STEP = 5;
export const DIMSUM_MAX_COMBO_BONUS = 25;
export const DIMSUM_RUSH_BONUS = 10;
export const DIMSUM_RUSH_WINDOW_MS = 6500;

const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 50;

export type DimsumPickOutcome = "picked" | "ready_to_serve" | "wrong" | "already_full" | "ignored";
export type DimsumServeOutcome = "served" | "served_rush" | "incomplete" | "ignored";

export class DimsumSteamController {
  basketsServed = 0;
  rushServed = 0;
  orderIndex = 0;
  filledSlots: [boolean, boolean, boolean] = [false, false, false];
  steamerItems: DimsumItemId[] = [];
  rushRemainingMs = 0;
  statusText = "按客单点击 3 件点心装入竹蒸笼，再点“揭盖出笼”！";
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
        basketsServed: this.basketsServed,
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

  get currentOrder(): DimsumOrderTemplate {
    return DIMSUM_ORDERS[this.orderIndex % DIMSUM_ORDERS.length] ?? DIMSUM_ORDERS[0]!;
  }

  get isReadyToServe(): boolean {
    return this.filledSlots[0] && this.filledSlots[1] && this.filledSlots[2];
  }

  get remainingNeeded(): readonly DimsumItemId[] {
    const out: DimsumItemId[] = [];
    this.currentOrder.items.forEach((item, idx) => {
      if (!this.filledSlots[idx]) out.push(item);
    });
    return out;
  }

  private loadOrder(index: number): void {
    this.orderIndex = index % DIMSUM_ORDERS.length;
    this.filledSlots = [false, false, false];
    this.steamerItems = [];
    this.rushRemainingMs = this.currentOrder.isRush ? DIMSUM_RUSH_WINDOW_MS : 0;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.basketsServed = 0;
    this.rushServed = 0;
    this.loadOrder(0);
    this.statusText = `首笼客单：${this.currentOrder.name}，快拣选 3 件点心入笼！`;
    this.statusTone = "neutral";
    this.timer.start();
  }

  pickItem(itemId: DimsumItemId): DimsumPickOutcome {
    if (!this.timer.syncClock()) return "ignored";

    if (this.isReadyToServe) {
      this.statusText = "蒸笼已码齐 3 件点心，点击“揭盖出笼”热气上桌！";
      this.statusTone = "neutral";
      this.onUi?.();
      return "already_full";
    }

    const matchIdx = this.currentOrder.items.findIndex(
      (needed, idx) => needed === itemId && !this.filledSlots[idx],
    );

    if (matchIdx === -1) {
      const meta = DIMSUM_ITEM_MAP[itemId];
      this.statusText = `本笼不需要更多「${meta.label}」，连击重置！`;
      this.statusTone = "bad";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return "wrong";
    }

    this.filledSlots[matchIdx] = true;
    this.steamerItems.push(itemId);
    const meta = DIMSUM_ITEM_MAP[itemId];

    if (this.isReadyToServe) {
      this.statusText = `已装入「${meta.label}」！蒸气升腾，点击“揭盖出笼”！`;
      this.statusTone = "good";
      this.onUi?.();
      return "ready_to_serve";
    }

    this.statusText = `已装入「${meta.label}」（${this.steamerItems.length}/3）`;
    this.statusTone = "good";
    this.onUi?.();
    return "picked";
  }

  serveSteamer(): DimsumServeOutcome {
    if (!this.timer.syncClock()) return "ignored";

    if (!this.isReadyToServe) {
      const left = this.remainingNeeded.length;
      this.statusText = `蒸笼还差 ${left} 件点心，装齐后再揭盖出笼！`;
      this.statusTone = "neutral";
      this.onUi?.();
      return "incomplete";
    }

    const order = this.currentOrder;
    const hitRush = order.isRush && this.rushRemainingMs > 0;
    const prevCombo = this.combo;
    const nextCombo = prevCombo + 1;
    const comboBonus = Math.min(DIMSUM_MAX_COMBO_BONUS, prevCombo * DIMSUM_COMBO_STEP);
    const rushBonus = hitRush ? DIMSUM_RUSH_BONUS : 0;
    const gain = this.timer.addScore(
      DIMSUM_BASE_POINTS + comboBonus + rushBonus,
      nextCombo,
      { syncClock: false },
    );

    this.basketsServed += 1;
    if (hitRush) this.rushServed += 1;
    this.loadOrder(this.orderIndex + 1);
    this.statusText = hitRush
      ? `加急头笼出锅 +${gain}（${nextCombo}连击）！新单：${this.currentOrder.name}`
      : `热气腾腾出笼 +${gain}（${nextCombo}连击）！新单：${this.currentOrder.name}`;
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
    this.basketsServed = 0;
    this.rushServed = 0;
    this.loadOrder(0);
    this.statusText = "按客单点击 3 件点心装入竹蒸笼，再点“揭盖出笼”！";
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
