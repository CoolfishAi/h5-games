export interface ObjectPoolOptions<T> {
  readonly create: () => T;
  readonly reset: (item: T) => void;
  readonly initialSize?: number;
  readonly maxSize?: number;
}

export class ObjectPool<T> {
  private readonly createFn: () => T;
  private readonly resetFn: (item: T) => void;
  private readonly maxSize: number;
  private readonly available: T[] = [];
  private readonly active = new Set<T>();

  constructor(options: ObjectPoolOptions<T>) {
    const initialSize = options.initialSize ?? 0;
    const maxSize = options.maxSize ?? Number.POSITIVE_INFINITY;

    if (!Number.isInteger(initialSize) || initialSize < 0) {
      throw new RangeError("initialSize must be a non-negative integer");
    }
    if (maxSize !== Number.POSITIVE_INFINITY && (!Number.isInteger(maxSize) || maxSize < 0)) {
      throw new RangeError("maxSize must be a non-negative integer or Infinity");
    }

    this.createFn = options.create;
    this.resetFn = options.reset;
    this.maxSize = maxSize;

    const prewarmCount = Math.min(initialSize, maxSize);
    for (let i = 0; i < prewarmCount; i += 1) {
      this.available.push(this.createFn());
    }
  }

  acquire(): T {
    const item = this.available.pop() ?? this.createFn();
    this.active.add(item);
    return item;
  }

  release(item: T): void {
    if (!this.active.delete(item)) {
      return;
    }
    this.resetFn(item);
    if (this.available.length < this.maxSize) {
      this.available.push(item);
    }
  }

  releaseAll(): void {
    for (const item of [...this.active]) {
      this.release(item);
    }
  }

  getActiveCount(): number {
    return this.active.size;
  }

  getAvailableCount(): number {
    return this.available.length;
  }

  forEachActive(callback: (item: T) => void): void {
    for (const item of [...this.active]) {
      if (this.active.has(item)) {
        callback(item);
      }
    }
  }
}
