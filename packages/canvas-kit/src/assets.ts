export interface AssetImageLike {
  src: string;
  onload: ((event: Event) => unknown) | null;
  onerror: ((event: Event | string) => unknown) | null;
  readonly naturalWidth?: number;
  readonly naturalHeight?: number;
}

export type AssetFailureReason = "timeout" | "error" | "unsupported";

export type AssetLoadEntry =
  | {
      readonly status: "loaded";
      readonly key: string;
      readonly url: string;
      readonly image: AssetImageLike;
    }
  | {
      readonly status: "failed";
      readonly key: string;
      readonly url: string;
      readonly reason: AssetFailureReason;
    };

export interface AssetLoadReport {
  readonly images: ReadonlyMap<string, AssetImageLike>;
  readonly entries: ReadonlyMap<string, AssetLoadEntry>;
  readonly loadedCount: number;
  readonly failedCount: number;
  readonly totalCount: number;
}

export type ScheduleTimeoutFn = (
  callback: () => void,
  ms: number,
) => () => void;

export interface AssetLoaderOptions {
  readonly timeoutMs?: number;
  readonly createImage?: () => AssetImageLike;
  readonly scheduleTimeout?: ScheduleTimeoutFn;
}

const DEFAULT_TIMEOUT_MS = 8000;

function defaultCreateImage(): AssetImageLike | null {
  if (typeof Image === "function") {
    return new Image();
  }
  return null;
}

const defaultScheduleTimeout: ScheduleTimeoutFn = (callback, ms) => {
  const handle = setTimeout(callback, ms);
  return () => clearTimeout(handle);
};

export class AssetLoader {
  private readonly timeoutMs: number;
  private readonly createImageFn: () => AssetImageLike | null;
  private readonly scheduleTimeoutFn: ScheduleTimeoutFn;
  private readonly cache = new Map<string, AssetImageLike>();

  constructor(options: AssetLoaderOptions = {}) {
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new RangeError("timeoutMs must be a positive finite number");
    }
    this.timeoutMs = timeoutMs;
    this.createImageFn = options.createImage ?? defaultCreateImage;
    this.scheduleTimeoutFn = options.scheduleTimeout ?? defaultScheduleTimeout;
  }

  get(key: string): AssetImageLike | undefined {
    return this.cache.get(key);
  }

  clear(): void {
    this.cache.clear();
  }

  async load(
    manifest: Readonly<Record<string, string>>,
    onProgress?: (percent: number) => void,
  ): Promise<AssetLoadReport> {
    const pairs = Object.entries(manifest);
    const totalCount = pairs.length;
    const images = new Map<string, AssetImageLike>();
    const entries = new Map<string, AssetLoadEntry>();

    if (totalCount === 0) {
      onProgress?.(100);
      return {
        images,
        entries,
        loadedCount: 0,
        failedCount: 0,
        totalCount: 0,
      };
    }

    onProgress?.(0);

    let settledCount = 0;
    let loadedCount = 0;
    let failedCount = 0;

    const loadSingle = (key: string, url: string): Promise<void> =>
      new Promise<void>((resolve) => {
        const cached = this.cache.get(key);
        if (cached && cached.src === url) {
          images.set(key, cached);
          entries.set(key, { status: "loaded", key, url, image: cached });
          loadedCount += 1;
          settledCount += 1;
          onProgress?.(Math.round((settledCount / totalCount) * 100));
          resolve();
          return;
        }

        const image = this.createImageFn();
        if (!image) {
          entries.set(key, {
            status: "failed",
            key,
            url,
            reason: "unsupported",
          });
          failedCount += 1;
          settledCount += 1;
          onProgress?.(Math.round((settledCount / totalCount) * 100));
          resolve();
          return;
        }

        let settled = false;
        let cancelTimer: () => void = () => {};

        const finish = (entry: AssetLoadEntry): void => {
          if (settled) {
            return;
          }
          settled = true;
          cancelTimer();
          image.onload = null;
          image.onerror = null;
          entries.set(key, entry);
          if (entry.status === "loaded") {
            images.set(key, entry.image);
            this.cache.set(key, entry.image);
            loadedCount += 1;
          } else {
            failedCount += 1;
          }
          settledCount += 1;
          onProgress?.(Math.round((settledCount / totalCount) * 100));
          resolve();
        };

        cancelTimer = this.scheduleTimeoutFn(() => {
          finish({ status: "failed", key, url, reason: "timeout" });
        }, this.timeoutMs);

        image.onload = () => {
          finish({ status: "loaded", key, url, image });
        };

        image.onerror = () => {
          finish({ status: "failed", key, url, reason: "error" });
        };

        image.src = url;
      });

    await Promise.all(pairs.map(([key, url]) => loadSingle(key, url)));

    return {
      images,
      entries,
      loadedCount,
      failedCount,
      totalCount,
    };
  }
}
