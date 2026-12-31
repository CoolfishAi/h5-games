import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

export type CatTreatId = "fish" | "milk" | "cake" | "matcha";
export type CatSeatMood = "waiting" | "happy" | "angry";

export interface CatTreatMeta {
  readonly id: CatTreatId;
  readonly icon: string;
  readonly label: string;
  readonly badgeBg: string;
}

export const CAT_TREATS: readonly CatTreatMeta[] = [
  { id: "fish", icon: "🐟", label: "小鱼干", badgeBg: "#0EA5E9" },
  { id: "milk", icon: "🥛", label: "鲜牛奶", badgeBg: "#6366F1" },
  { id: "cake", icon: "🍰", label: "草莓糕", badgeBg: "#EC4899" },
  { id: "matcha", icon: "🧁", label: "抹茶卷", badgeBg: "#10B981" },
];

export const CAT_TREAT_MAP: Readonly<Record<CatTreatId, CatTreatMeta>> = {
  fish: CAT_TREATS[0]!,
  milk: CAT_TREATS[1]!,
  cake: CAT_TREATS[2]!,
  matcha: CAT_TREATS[3]!,
};

const CAT_NAMES: readonly string[] = ["布偶喵", "橘猫团", "三花酱", "奶牛喵"];
const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 100;

export interface CatCounterSeat {
  readonly seatIndex: number;
  readonly catName: string;
  treat: CatTreatId;
  patienceMs: number;
  maxPatienceMs: number;
  mood: CatSeatMood;
  feedbackTimerMs: number;
  lastGain: number;
}

export class CatCafeController {
  servedCount = 0;
  seats: CatCounterSeat[] = [];
  statusText = "点击下方甜品餐盘，优先送给最着急的萌猫！";
  statusTone: "neutral" | "good" | "bad" = "neutral";

  private readonly timer: DomScoreTimer;

  constructor(
    durationSec: number,
    onEmit: (event: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly rng: () => number = Math.random,
    now: () => number = () => Date.now(),
  ) {
    this.timer = createScoreTimer({
      durationSec,
      tickIntervalMs: TICK_INTERVAL_MS,
      progressEmitIntervalMs: 100,
      maxScore: MAX_SCORE,
      now,
      onEmit,
      onTick: (snap, deltaMs) => {
        if (deltaMs > 0 && snap.phase === "playing") {
          let angryOccurred = false;
          for (let i = 0; i < this.seats.length; i += 1) {
            const seat = this.seats[i];
            if (!seat) continue;

            if (seat.mood === "waiting") {
              seat.patienceMs = Math.max(0, seat.patienceMs - deltaMs);
              if (seat.patienceMs <= 0) {
                seat.mood = "angry";
                seat.feedbackTimerMs = 520;
                angryOccurred = true;
                this.statusText = `${seat.catName}等急了跑掉啦，连击清零！`;
                this.statusTone = "bad";
              }
            } else {
              seat.feedbackTimerMs -= deltaMs;
              if (seat.feedbackTimerMs <= 0) {
                this.seats[i] = this.createSeat(
                  seat.seatIndex,
                  Math.round(this.rng() * 1400),
                  seat.treat,
                );
              }
            }
          }
          if (angryOccurred) {
            this.timer.resetCombo({ emit: true, syncClock: false });
          }
        }
        this.onUi?.();
      },
    });
    this.seats = this.createInitialSeats();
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

  set combo(value: number) {
    this.timer.setScore(this.score, value);
  }

  get elapsedMs(): number {
    return this.timer.getSnapshot().elapsedMs;
  }

  private pickTreat(avoid?: CatTreatId): CatTreatId {
    const idx = Math.floor(this.rng() * CAT_TREATS.length);
    const chosen = CAT_TREATS[idx]?.id ?? "fish";
    if (avoid && chosen === avoid) {
      return CAT_TREATS[(idx + 1) % CAT_TREATS.length]?.id ?? "milk";
    }
    return chosen;
  }

  private createSeat(seatIndex: number, staggerMs: number, avoid?: CatTreatId): CatCounterSeat {
    const speedFactor = Math.max(0.68, 1 - this.servedCount * 0.015);
    const maxPatienceMs = Math.round((7400 + staggerMs) * speedFactor);
    return {
      seatIndex,
      catName: CAT_NAMES[seatIndex % CAT_NAMES.length] ?? "布偶喵",
      treat: this.pickTreat(avoid),
      patienceMs: maxPatienceMs,
      maxPatienceMs,
      mood: "waiting",
      feedbackTimerMs: 0,
      lastGain: 0,
    };
  }

  private createInitialSeats(): CatCounterSeat[] {
    return [0, 1, 2, 3].map((i) => this.createSeat(i, i * 650));
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.servedCount = 0;
    this.seats = this.createInitialSeats();
    this.statusText = "萌猫已就座！快按点单气泡上餐";
    this.statusTone = "neutral";
    this.timer.start();
  }

  serveTreat(treat: CatTreatId): boolean {
    if (!this.timer.syncClock()) return false;

    let mostUrgent: CatCounterSeat | null = null;
    for (const seat of this.seats) {
      if (seat.mood !== "waiting" || seat.treat !== treat) continue;
      if (!mostUrgent || seat.patienceMs < mostUrgent.patienceMs) {
        mostUrgent = seat;
      }
    }

    if (!mostUrgent) {
      const meta = CAT_TREAT_MAP[treat];
      this.statusText = `目前没有猫咪点${meta.label}，连击清零！`;
      this.statusTone = "bad";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return false;
    }

    const nextCombo = this.combo + 1;
    this.servedCount += 1;
    const points = 15 + Math.min(20, (nextCombo - 1) * 3);
    const delta = this.timer.addScore(points, nextCombo, { syncClock: false });

    mostUrgent.mood = "happy";
    mostUrgent.feedbackTimerMs = 420;
    mostUrgent.lastGain = delta;

    const meta = CAT_TREAT_MAP[treat];
    this.statusText = `${mostUrgent.catName}收到${meta.icon}${meta.label}！呼噜 +${delta}`;
    this.statusTone = "good";

    this.onUi?.();
    return true;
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
    this.servedCount = 0;
    this.seats = this.createInitialSeats();
    this.statusText = "点击下方甜品餐盘，优先送给最着急的萌猫！";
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
