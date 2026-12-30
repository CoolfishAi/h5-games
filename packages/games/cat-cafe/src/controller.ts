import type { GameEvent } from "@h5-games/contract";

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

const CAT_NAMES = ["布偶喵", "橘猫团", "三花酱", "奶牛喵"] as const;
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

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export class CatCafeController {
  phase: "idle" | "playing" | "ended" = "idle";
  score = 0;
  combo = 0;
  servedCount = 0;
  elapsedMs = 0;
  seats: CatCounterSeat[] = [];
  statusText = "点击下方甜品餐盘，优先送给最着急的萌猫！";
  statusTone: "neutral" | "good" | "bad" = "neutral";

  private timer: ReturnType<typeof setInterval> | null = null;
  private lastProgressBucket = -1;

  constructor(
    private readonly durationSec: number,
    private readonly onEmit: (event: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly rng: () => number = Math.random,
  ) {
    this.seats = this.createInitialSeats();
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
    this.stop();
    this.phase = "playing";
    this.score = 0;
    this.combo = 0;
    this.servedCount = 0;
    this.elapsedMs = 0;
    this.seats = this.createInitialSeats();
    this.statusText = "萌猫已就座！快按点单气泡上餐";
    this.statusTone = "neutral";
    this.lastProgressBucket = -1;
    this.emitProgress();
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    this.timer = setInterval(() => this.tick(TICK_INTERVAL_MS), TICK_INTERVAL_MS);
    this.onUi?.();
  }

  serveTreat(treat: CatTreatId): boolean {
    if (this.phase !== "playing") return false;

    let mostUrgent: CatCounterSeat | null = null;
    for (const seat of this.seats) {
      if (seat.mood !== "waiting" || seat.treat !== treat) continue;
      if (!mostUrgent || seat.patienceMs < mostUrgent.patienceMs) {
        mostUrgent = seat;
      }
    }

    if (!mostUrgent) {
      this.combo = 0;
      const meta = CAT_TREAT_MAP[treat];
      this.statusText = `目前没有猫咪点${meta.label}，连击清零！`;
      this.statusTone = "bad";
      this.onUi?.();
      return false;
    }

    this.combo += 1;
    this.servedCount += 1;
    const points = 15 + Math.min(20, (this.combo - 1) * 3);
    const nextScore = clampScore(this.score + points);
    const delta = nextScore - this.score;
    this.score = nextScore;

    mostUrgent.mood = "happy";
    mostUrgent.feedbackTimerMs = 420;
    mostUrgent.lastGain = delta;

    const meta = CAT_TREAT_MAP[treat];
    this.statusText = `${mostUrgent.catName}收到${meta.icon}${meta.label}！呼噜 +${delta}`;
    this.statusTone = "good";

    if (delta !== 0) {
      this.onEmit({ kind: "score", score: this.score, delta, combo: this.combo });
    }
    this.onUi?.();
    return true;
  }

  tick(ms: number): void {
    if (this.phase !== "playing") return;
    this.elapsedMs += ms;

    for (let i = 0; i < this.seats.length; i += 1) {
      const seat = this.seats[i];
      if (!seat) continue;

      if (seat.mood === "waiting") {
        seat.patienceMs = Math.max(0, seat.patienceMs - ms);
        if (seat.patienceMs <= 0) {
          seat.mood = "angry";
          seat.feedbackTimerMs = 520;
          this.combo = 0;
          this.statusText = `${seat.catName}等急了跑掉啦，连击清零！`;
          this.statusTone = "bad";
        }
      } else {
        seat.feedbackTimerMs -= ms;
        if (seat.feedbackTimerMs <= 0) {
          this.seats[i] = this.createSeat(seat.seatIndex, Math.round(this.rng() * 1400), seat.treat);
        }
      }
    }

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
    this.stop();
  }

  resume(): void {
    if (this.phase === "playing" && !this.timer) {
      this.timer = setInterval(() => this.tick(TICK_INTERVAL_MS), TICK_INTERVAL_MS);
    }
  }

  reset(): void {
    this.stop();
    this.phase = "idle";
    this.score = 0;
    this.combo = 0;
    this.servedCount = 0;
    this.elapsedMs = 0;
    this.seats = this.createInitialSeats();
    this.statusText = "点击下方甜品餐盘，优先送给最着急的萌猫！";
    this.statusTone = "neutral";
    this.onUi?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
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
