import type { GameEvent } from "@h5-games/contract";

const MAX_PLAUSIBLE_SCORE = 2000;
const TICK_MS = 100;
const ROW_COUNT = 5;
const LANE_COUNT = 4;

export interface PianoTilesState {
  readonly kind: "idle" | "running" | "finished";
  readonly rows: readonly number[];
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly hits: number;
  readonly mistakes: number;
  readonly remainingMs: number;
  readonly totalMs: number;
  readonly lastFeedback:
    | { readonly kind: "hit"; readonly lane: number; readonly bonus: boolean; readonly seq: number }
    | { readonly kind: "wrong"; readonly lane: number; readonly seq: number }
    | null;
}

export interface PianoTilesControllerOptions {
  readonly durationSec?: number;
  readonly pointsPerTile?: number;
  readonly wrongTilePenalty?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: PianoTilesState) => void;
}

export class PianoTilesController {
  private readonly totalMs: number;
  private readonly pointsPerTile: number;
  private readonly wrongTilePenalty: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: PianoTilesState) => void) | undefined;

  private state: PianoTilesState;
  private paused = false;
  private elapsedMs = 0;
  private feedbackSeq = 0;
  private rng = 20260412;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: PianoTilesControllerOptions) {
    const durationSec = Math.max(5, options.durationSec ?? 20);
    this.totalMs = Math.round(durationSec * 1000);
    this.pointsPerTile = Math.max(5, Math.min(20, options.pointsPerTile ?? 10));
    this.wrongTilePenalty = Math.max(
      5,
      Math.min(20, options.wrongTilePenalty ?? 10),
    );
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.state = {
      kind: "idle",
      rows: this.createInitialRows(),
      score: 0,
      combo: 0,
      maxCombo: 0,
      hits: 0,
      mistakes: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
      lastFeedback: null,
    };
  }

  getState(): PianoTilesState {
    return this.state;
  }

  isActive(): boolean {
    return this.state.kind === "running" && !this.paused;
  }

  start(): void {
    this.clearTimer();
    this.paused = false;
    this.elapsedMs = 0;
    this.setState({
      kind: "running",
      rows: this.createInitialRows(),
      score: 0,
      combo: 0,
      maxCombo: 0,
      hits: 0,
      mistakes: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
      lastFeedback: null,
    });
    this.onEmit({
      kind: "progress",
      remainingMs: this.totalMs,
      elapsedMs: 0,
      progress: 0,
    });
    this.tickTimer = setInterval(() => {
      this.stepTick();
    }, TICK_MS);
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  reset(): void {
    this.clearTimer();
    this.paused = false;
    this.elapsedMs = 0;
    this.setState({
      kind: "idle",
      rows: this.createInitialRows(),
      score: 0,
      combo: 0,
      maxCombo: 0,
      hits: 0,
      mistakes: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
      lastFeedback: null,
    });
  }

  tapLane(lane: number): "hit" | "wrong" | "ignored" {
    if (
      this.state.kind !== "running" ||
      this.paused ||
      lane < 0 ||
      lane >= LANE_COUNT
    ) {
      return "ignored";
    }
    const targetLane = this.state.rows[ROW_COUNT - 1];
    this.feedbackSeq += 1;

    if (lane === targetLane) {
      const nextCombo = this.state.combo + 1;
      const isStreakBonus = nextCombo % 5 === 0;
      const rawDelta = this.pointsPerTile + (isStreakBonus ? 5 : 0);
      const nextScore = Math.min(MAX_PLAUSIBLE_SCORE, this.state.score + rawDelta);
      const appliedDelta = nextScore - this.state.score;
      const nextRows = [
        this.nextLane(this.state.rows[0]),
        ...this.state.rows.slice(0, ROW_COUNT - 1),
      ];

      this.setState({
        ...this.state,
        rows: nextRows,
        score: nextScore,
        combo: nextCombo,
        maxCombo: Math.max(this.state.maxCombo, nextCombo),
        hits: this.state.hits + 1,
        lastFeedback: {
          kind: "hit",
          lane,
          bonus: isStreakBonus,
          seq: this.feedbackSeq,
        },
      });
      this.onEmit({
        kind: "score",
        score: nextScore,
        delta: appliedDelta,
        combo: nextCombo,
      });
      return "hit";
    }

    // Wrong white-tile tap: deduct penalty (floor 0), reset combo, keep game running
    const nextScore = Math.max(0, this.state.score - this.wrongTilePenalty);
    const appliedDelta = nextScore - this.state.score;
    this.setState({
      ...this.state,
      score: nextScore,
      combo: 0,
      mistakes: this.state.mistakes + 1,
      lastFeedback: {
        kind: "wrong",
        lane,
        seq: this.feedbackSeq,
      },
    });
    this.onEmit({
      kind: "score",
      score: nextScore,
      delta: appliedDelta,
      combo: 0,
    });
    return "wrong";
  }

  destroy(): void {
    this.clearTimer();
  }

  private createInitialRows(): number[] {
    const rows: number[] = [];
    let prev: number | undefined;
    for (let i = 0; i < ROW_COUNT; i += 1) {
      const lane = this.nextLane(prev);
      rows.push(lane);
      prev = lane;
    }
    return rows;
  }

  private nextLane(avoid?: number): number {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    let lane = (this.rng >>> 24) % LANE_COUNT;
    if (avoid !== undefined && lane === avoid) {
      lane = (lane + 1 + ((this.rng >>> 20) % (LANE_COUNT - 1))) % LANE_COUNT;
    }
    return lane;
  }

  private stepTick(): void {
    if (this.state.kind !== "running" || this.paused) {
      return;
    }
    this.elapsedMs = Math.min(this.totalMs, this.elapsedMs + TICK_MS);
    const remainingMs = Math.max(0, this.totalMs - this.elapsedMs);
    const progress = this.totalMs > 0 ? Math.min(1, this.elapsedMs / this.totalMs) : 1;

    if (remainingMs <= 0) {
      this.clearTimer();
      this.setState({
        ...this.state,
        kind: "finished",
        remainingMs: 0,
      });
      this.onEmit({
        kind: "progress",
        remainingMs: 0,
        elapsedMs: this.elapsedMs,
        progress: 1,
      });
      this.onEmit({
        kind: "finish",
        score: this.state.score,
        durationMs: Math.max(1500, this.elapsedMs),
        metrics: {
          hits: this.state.hits,
          mistakes: this.state.mistakes,
          maxCombo: this.state.maxCombo,
        },
      });
      return;
    }

    this.setState({
      ...this.state,
      remainingMs,
    });
    this.onEmit({
      kind: "progress",
      remainingMs,
      elapsedMs: this.elapsedMs,
      progress,
    });
  }

  private clearTimer(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private setState(next: PianoTilesState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
