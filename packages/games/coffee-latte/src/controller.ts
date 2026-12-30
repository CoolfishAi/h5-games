import type { GameEvent } from "@h5-games/contract";

export type LatteArtPatternId = "heart" | "tulip" | "rosetta";
export type CoffeeLatteStep = "froth" | "art";

export interface LattePearlPoint {
  readonly xPct: number;
  readonly yPct: number;
  readonly label: string;
}

export interface LatteArtPattern {
  readonly id: LatteArtPatternId;
  readonly name: string;
  readonly pearls: readonly [LattePearlPoint, LattePearlPoint, LattePearlPoint];
}

export const LATTE_ART_PATTERNS: readonly LatteArtPattern[] = [
  {
    id: "heart",
    name: "经典爱心拿铁",
    pearls: [
      { xPct: 33, yPct: 38, label: "左弧" },
      { xPct: 67, yPct: 38, label: "右弧" },
      { xPct: 50, yPct: 68, label: "收尖" },
    ],
  },
  {
    id: "tulip",
    name: "三层郁金香",
    pearls: [
      { xPct: 50, yPct: 30, label: "花冠" },
      { xPct: 50, yPct: 50, label: "中瓣" },
      { xPct: 50, yPct: 71, label: "底座" },
    ],
  },
  {
    id: "rosetta",
    name: "天鹅树叶拉花",
    pearls: [
      { xPct: 36, yPct: 64, label: "叶茎" },
      { xPct: 52, yPct: 48, label: "羽叶" },
      { xPct: 66, yPct: 31, label: "叶尖" },
    ],
  },
];

export const GOLDEN_ZONE_MIN = 65;
export const GOLDEN_ZONE_MAX = 85;
const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 40;

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export class CoffeeLatteController {
  phase: "idle" | "playing" | "ended" = "idle";
  step: CoffeeLatteStep = "froth";
  score = 0;
  combo = 0;
  cupsServed = 0;
  elapsedMs = 0;
  gauge = 18;
  gaugeDir = 1;
  pouring = false;
  patternIndex = 0;
  litPearls: [boolean, boolean, boolean] = [false, false, false];
  statusText = "按住或轻点“注入奶泡”，停在 65%–85% 黄金区";
  statusTone: "neutral" | "good" | "bad" = "neutral";

  private timer: ReturnType<typeof setInterval> | null = null;
  private lastProgressBucket = -1;

  constructor(
    private readonly durationSec: number,
    private readonly onEmit: (event: GameEvent) => void,
    private readonly onUi?: () => void,
  ) {}

  get currentPattern(): LatteArtPattern {
    return LATTE_ART_PATTERNS[this.patternIndex % LATTE_ART_PATTERNS.length] ?? LATTE_ART_PATTERNS[0]!;
  }

  start(): void {
    this.stop();
    this.phase = "playing";
    this.step = "froth";
    this.score = 0;
    this.combo = 0;
    this.cupsServed = 0;
    this.elapsedMs = 0;
    this.gauge = 18;
    this.gaugeDir = 1;
    this.pouring = false;
    this.patternIndex = 0;
    this.litPearls = [false, false, false];
    this.statusText = "按住或轻点“注入奶泡”，停在 65%–85% 黄金区";
    this.statusTone = "neutral";
    this.lastProgressBucket = -1;
    this.emitProgress();
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    this.timer = setInterval(() => this.tick(TICK_INTERVAL_MS), TICK_INTERVAL_MS);
    this.onUi?.();
  }

  startPour(): boolean {
    if (this.phase !== "playing" || this.step !== "froth") return false;
    this.pouring = true;
    this.statusText = "蒸汽打发中…在黄金区 (65%–85%) 松手！";
    this.statusTone = "neutral";
    this.onUi?.();
    return true;
  }

  releasePour(): boolean {
    if (this.phase !== "playing" || this.step !== "froth") return false;
    const wasPouring = this.pouring;
    this.pouring = false;
    if (!wasPouring) return false;
    return this.evaluateFrothGauge();
  }

  evaluateFrothGauge(): boolean {
    if (this.phase !== "playing" || this.step !== "froth") return false;
    this.pouring = false;
    if (this.gauge >= GOLDEN_ZONE_MIN && this.gauge <= GOLDEN_ZONE_MAX) {
      const gained = this.addScore(25);
      this.step = "art";
      this.litPearls = [false, false, false];
      this.statusText = `黄金奶泡 +${gained}！点击杯面 3 个拉花光点`;
      this.statusTone = "good";
      this.onUi?.();
      return true;
    }

    this.combo = 0;
    this.statusText =
      this.gauge < GOLDEN_ZONE_MIN
        ? `奶泡偏薄 (${Math.round(this.gauge)}%)，再瞄准 65%–85%`
        : `奶泡过溢 (${Math.round(this.gauge)}%)，再瞄准 65%–85%`;
    this.statusTone = "bad";
    this.gauge = 16;
    this.gaugeDir = 1;
    this.onUi?.();
    return false;
  }

  tapPearl(index: number): boolean {
    if (this.phase !== "playing" || this.step !== "art") return false;
    if (index < 0 || index > 2 || this.litPearls[index]) return false;

    this.litPearls[index] = true;
    const litCount = this.litPearls.filter(Boolean).length;

    if (litCount < 3) {
      this.statusText = `已点亮 ${litCount}/3 拉花节点，继续点亮！`;
      this.statusTone = "good";
      this.onUi?.();
      return true;
    }

    // Completed all 3 pearls -> serve cup and advance order
    this.combo += 1;
    this.cupsServed += 1;
    const bonus = 30 + Math.min(25, this.combo * 5);
    const gained = this.addScore(bonus);
    this.patternIndex = (this.patternIndex + 1) % LATTE_ART_PATTERNS.length;
    this.step = "froth";
    this.gauge = 18;
    this.gaugeDir = 1;
    this.pouring = false;
    this.litPearls = [false, false, false];
    this.statusText = `精品出杯 +${gained}！下一杯：${this.currentPattern.name}`;
    this.statusTone = "good";
    this.onUi?.();
    return true;
  }

  tick(ms: number): void {
    if (this.phase !== "playing") return;
    this.elapsedMs += ms;
    const dtSec = ms / 1000;

    if (this.step === "froth") {
      const baseSpeed = 86 + Math.min(44, this.cupsServed * 7);
      const speed = this.pouring ? baseSpeed * 1.18 : baseSpeed * 0.72;
      this.gauge += this.gaugeDir * speed * dtSec;
      if (this.gauge >= 100) {
        this.gauge = 100;
        this.gaugeDir = -1;
      } else if (this.gauge <= 8) {
        this.gauge = 8;
        this.gaugeDir = 1;
      }
    }

    this.emitProgress();

    const totalMs = Math.max(1, Math.round(this.durationSec * 1000));
    if (this.elapsedMs >= totalMs) {
      this.phase = "ended";
      this.pouring = false;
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
    this.pouring = false;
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
    this.step = "froth";
    this.score = 0;
    this.combo = 0;
    this.cupsServed = 0;
    this.elapsedMs = 0;
    this.gauge = 18;
    this.gaugeDir = 1;
    this.pouring = false;
    this.patternIndex = 0;
    this.litPearls = [false, false, false];
    this.statusText = "按住或轻点“注入奶泡”，停在 65%–85% 黄金区";
    this.statusTone = "neutral";
    this.onUi?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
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
