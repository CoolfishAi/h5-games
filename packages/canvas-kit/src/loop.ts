export type LoopState = "idle" | "running" | "paused" | "destroyed";

export type RequestFrameFn = (callback: (timestampMs: number) => void) => number;
export type CancelFrameFn = (handle: number) => void;

export interface FixedTimestepLoopOptions {
  readonly fixedDt?: number;
  readonly maxFrameDt?: number;
  readonly maxStepsPerFrame?: number;
  readonly update: (dt: number) => void;
  readonly render: (alpha: number) => void;
  readonly raf?: RequestFrameFn;
  readonly cancelRaf?: CancelFrameFn;
  readonly now?: () => number;
}

const DEFAULT_FIXED_DT = 1 / 60;
const DEFAULT_MAX_FRAME_DT = 0.1;
const DEFAULT_MAX_STEPS = 5;

function defaultNow(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

function createDefaultScheduler(now: () => number): {
  readonly raf: RequestFrameFn;
  readonly cancelRaf: CancelFrameFn;
} {
  if (
    typeof globalThis.requestAnimationFrame === "function" &&
    typeof globalThis.cancelAnimationFrame === "function"
  ) {
    return {
      raf: (cb) => globalThis.requestAnimationFrame(cb),
      cancelRaf: (handle) => globalThis.cancelAnimationFrame(handle),
    };
  }
  return {
    raf: (cb) => Number(setTimeout(() => cb(now()), 16)),
    cancelRaf: (handle) => clearTimeout(handle),
  };
}

export class FixedTimestepLoop {
  readonly fixedDt: number;
  readonly maxFrameDt: number;
  readonly maxStepsPerFrame: number;

  private readonly updateFn: (dt: number) => void;
  private readonly renderFn: (alpha: number) => void;
  private readonly rafFn: RequestFrameFn;
  private readonly cancelRafFn: CancelFrameFn;

  private state: LoopState = "idle";
  private frameHandle: number | null = null;
  private lastTimestampMs: number | null = null;
  private accumulator = 0;

  constructor(options: FixedTimestepLoopOptions) {
    const fixedDt = options.fixedDt ?? DEFAULT_FIXED_DT;
    const maxFrameDt = options.maxFrameDt ?? DEFAULT_MAX_FRAME_DT;
    const maxStepsPerFrame = options.maxStepsPerFrame ?? DEFAULT_MAX_STEPS;

    if (!Number.isFinite(fixedDt) || fixedDt <= 0) {
      throw new RangeError("fixedDt must be a positive finite number");
    }
    if (!Number.isFinite(maxFrameDt) || maxFrameDt <= 0) {
      throw new RangeError("maxFrameDt must be a positive finite number");
    }
    if (!Number.isInteger(maxStepsPerFrame) || maxStepsPerFrame <= 0) {
      throw new RangeError("maxStepsPerFrame must be a positive integer");
    }

    const nowFn = options.now ?? defaultNow;
    const defaultScheduler = createDefaultScheduler(nowFn);

    this.fixedDt = fixedDt;
    this.maxFrameDt = maxFrameDt;
    this.maxStepsPerFrame = maxStepsPerFrame;
    this.updateFn = options.update;
    this.renderFn = options.render;
    this.rafFn = options.raf ?? defaultScheduler.raf;
    this.cancelRafFn = options.cancelRaf ?? defaultScheduler.cancelRaf;
  }

  getState(): LoopState {
    return this.state;
  }

  start(): void {
    if (this.state !== "idle") {
      return;
    }
    this.state = "running";
    this.accumulator = 0;
    this.lastTimestampMs = null;
    this.scheduleNextFrame();
  }

  pause(): void {
    if (this.state !== "running") {
      return;
    }
    this.state = "paused";
    this.cancelPendingFrame();
    this.lastTimestampMs = null;
  }

  resume(): void {
    if (this.state !== "paused") {
      return;
    }
    this.state = "running";
    this.lastTimestampMs = null;
    this.scheduleNextFrame();
  }

  destroy(): void {
    if (this.state === "destroyed") {
      return;
    }
    this.state = "destroyed";
    this.cancelPendingFrame();
    this.lastTimestampMs = null;
    this.accumulator = 0;
  }

  private scheduleNextFrame(): void {
    if (this.state !== "running" || this.frameHandle !== null) {
      return;
    }
    this.frameHandle = this.rafFn(this.onFrame);
  }

  private cancelPendingFrame(): void {
    if (this.frameHandle !== null) {
      const handle = this.frameHandle;
      this.frameHandle = null;
      this.cancelRafFn(handle);
    }
  }

  private readonly onFrame = (timestampMs: number): void => {
    this.frameHandle = null;
    if (this.state !== "running") {
      return;
    }

    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = timestampMs;
      this.renderFn(this.accumulator / this.fixedDt);
      this.scheduleNextFrame();
      return;
    }

    const rawDt = Math.max(0, (timestampMs - this.lastTimestampMs) / 1000);
    this.lastTimestampMs = timestampMs;

    const clampedDt = Math.min(rawDt, this.maxFrameDt);
    this.accumulator += clampedDt;

    let steps = 0;
    while (
      this.accumulator >= this.fixedDt &&
      steps < this.maxStepsPerFrame &&
      this.state === "running"
    ) {
      this.updateFn(this.fixedDt);
      this.accumulator -= this.fixedDt;
      steps += 1;
    }

    if (steps === this.maxStepsPerFrame && this.accumulator >= this.fixedDt) {
      this.accumulator = 0;
    }

    if (this.state === "running") {
      this.renderFn(this.accumulator / this.fixedDt);
      this.scheduleNextFrame();
    }
  };
}
