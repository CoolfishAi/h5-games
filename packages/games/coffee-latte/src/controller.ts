import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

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

export class CoffeeLatteController {
  step: CoffeeLatteStep = "froth";
  cupsServed = 0;
  gauge = 18;
  gaugeDir = 1;
  pouring = false;
  patternIndex = 0;
  litPearls: [boolean, boolean, boolean] = [false, false, false];
  statusText = "按住或轻点“注入奶泡”，停在 65%–85% 黄金区";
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
      onTick: (snap, deltaMs) => {
        if (snap.phase === "ended") {
          this.pouring = false;
        } else if (deltaMs > 0 && this.step === "froth") {
          const dtSec = deltaMs / 1000;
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
        this.onUi?.();
      },
    });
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

  get currentPattern(): LatteArtPattern {
    return LATTE_ART_PATTERNS[this.patternIndex % LATTE_ART_PATTERNS.length] ?? LATTE_ART_PATTERNS[0]!;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.step = "froth";
    this.cupsServed = 0;
    this.gauge = 18;
    this.gaugeDir = 1;
    this.pouring = false;
    this.patternIndex = 0;
    this.litPearls = [false, false, false];
    this.statusText = "按住或轻点“注入奶泡”，停在 65%–85% 黄金区";
    this.statusTone = "neutral";
    this.timer.start();
  }

  startPour(): boolean {
    if (!this.timer.expireIfPastDeadline() || this.step !== "froth") return false;
    this.pouring = true;
    this.statusText = "蒸汽打发中…在黄金区 (65%–85%) 松手！";
    this.statusTone = "neutral";
    this.onUi?.();
    return true;
  }

  releasePour(): boolean {
    if (!this.timer.expireIfPastDeadline() || this.step !== "froth") return false;
    const wasPouring = this.pouring;
    this.pouring = false;
    if (!wasPouring) return false;
    return this.evaluateFrothGauge();
  }

  evaluateFrothGauge(): boolean {
    if (!this.timer.expireIfPastDeadline() || this.step !== "froth") return false;
    this.pouring = false;
    if (this.gauge >= GOLDEN_ZONE_MIN && this.gauge <= GOLDEN_ZONE_MAX) {
      const gained = this.timer.addScore(25, undefined, { syncClock: false });
      this.step = "art";
      this.litPearls = [false, false, false];
      this.statusText = `黄金奶泡 +${gained}！点击杯面 3 个拉花光点`;
      this.statusTone = "good";
      this.onUi?.();
      return true;
    }

    this.timer.resetCombo({ emit: true, syncClock: false });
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
    if (!this.timer.expireIfPastDeadline() || this.step !== "art") return false;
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
    const nextCombo = this.combo + 1;
    this.cupsServed += 1;
    const bonus = 30 + Math.min(25, nextCombo * 5);
    const gained = this.timer.addScore(bonus, nextCombo, { syncClock: false });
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
    this.timer.tick(ms);
  }

  pause(): void {
    if (this.timer.isDestroyed || this.phase !== "playing") return;
    this.pouring = false;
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
    this.step = "froth";
    this.cupsServed = 0;
    this.gauge = 18;
    this.gaugeDir = 1;
    this.pouring = false;
    this.patternIndex = 0;
    this.litPearls = [false, false, false];
    this.statusText = "按住或轻点“注入奶泡”，停在 65%–85% 黄金区";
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
