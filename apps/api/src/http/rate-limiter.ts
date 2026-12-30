import { z } from "zod";

export interface RateLimitRule {
  readonly max: number;
  readonly windowMs: number;
}

export interface ApiRateLimitConfig {
  readonly guestAuthByIp: RateLimitRule;
  readonly gameplayByParticipant: RateLimitRule;
  readonly gameplayByIp: RateLimitRule;
  readonly adminRedeemByIp: RateLimitRule;
}

export const DEFAULT_API_RATE_LIMITS: ApiRateLimitConfig = {
  guestAuthByIp: { max: 30, windowMs: 60_000 },
  gameplayByParticipant: { max: 30, windowMs: 60_000 },
  gameplayByIp: { max: 300, windowMs: 60_000 },
  adminRedeemByIp: { max: 30, windowMs: 60_000 },
};

export interface RateLimitConsumeInput {
  readonly scope: string;
  readonly key: string;
  readonly limit: number;
  readonly windowMs: number;
}

export type RateLimitDecision =
  | {
      readonly allowed: true;
      readonly limit: number;
      readonly remaining: number;
      readonly resetAfterSec: number;
    }
  | {
      readonly allowed: false;
      readonly limit: number;
      readonly remaining: 0;
      readonly retryAfterSec: number;
    };

export interface RateLimiter {
  consume(input: RateLimitConsumeInput): Promise<RateLimitDecision>;
}

interface MemoryBucket {
  count: number;
  resetAtMs: number;
}

export interface InMemoryRateLimiterOptions {
  readonly now?: () => number;
  readonly maxBuckets?: number;
}

export class InMemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, MemoryBucket>();
  private readonly now: () => number;
  private readonly maxBuckets: number;

  constructor(options: InMemoryRateLimiterOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.maxBuckets = options.maxBuckets ?? 10_000;
  }

  async consume(input: RateLimitConsumeInput): Promise<RateLimitDecision> {
    const nowMs = this.now();
    if (this.buckets.size >= this.maxBuckets) {
      for (const [bucketKey, bucket] of this.buckets) {
        if (nowMs >= bucket.resetAtMs) {
          this.buckets.delete(bucketKey);
        }
      }
      if (this.buckets.size >= this.maxBuckets) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey !== undefined) {
          this.buckets.delete(oldestKey);
        }
      }
    }

    const bucketKey = `${input.scope}:${input.key}`;
    const existing = this.buckets.get(bucketKey);

    let bucket: MemoryBucket;
    if (existing === undefined || nowMs >= existing.resetAtMs) {
      bucket = {
        count: 1,
        resetAtMs: nowMs + input.windowMs,
      };
      this.buckets.set(bucketKey, bucket);
    } else {
      existing.count += 1;
      bucket = existing;
    }

    const resetAfterSec = Math.max(
      1,
      Math.ceil((bucket.resetAtMs - nowMs) / 1000),
    );
    if (bucket.count > input.limit) {
      return {
        allowed: false,
        limit: input.limit,
        remaining: 0,
        retryAfterSec: resetAfterSec,
      };
    }

    return {
      allowed: true,
      limit: input.limit,
      remaining: input.limit - bucket.count,
      resetAfterSec,
    };
  }
}

export const REDIS_RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local pttl = redis.call('PTTL', KEYS[1])
if pttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  pttl = tonumber(ARGV[1])
end
return { current, pttl }
`;

const RedisRateLimitReplySchema = z.tuple([
  z.coerce.number().int().nonnegative(),
  z.coerce.number().int(),
]);

export interface RedisEvalClient {
  eval(
    script: string,
    numkeys: number,
    ...args: (string | number)[]
  ): Promise<unknown>;
}

export interface RedisRateLimiterOptions {
  readonly redis: RedisEvalClient;
  readonly keyPrefix?: string;
}

export class RedisRateLimiter implements RateLimiter {
  private readonly redis: RedisEvalClient;
  private readonly keyPrefix: string;

  constructor(options: RedisRateLimiterOptions) {
    this.redis = options.redis;
    this.keyPrefix = options.keyPrefix ?? "h5g";
  }

  async consume(input: RateLimitConsumeInput): Promise<RateLimitDecision> {
    const redisKey = `${this.keyPrefix}:rl:${input.scope}:${input.key}`;
    const rawReply = await this.redis.eval(
      REDIS_RATE_LIMIT_LUA,
      1,
      redisKey,
      input.windowMs,
    );
    const [currentCount, pttlMs] = RedisRateLimitReplySchema.parse(rawReply);
    const resetAfterSec = Math.max(
      1,
      Math.ceil(Math.max(1, pttlMs) / 1000),
    );

    if (currentCount > input.limit) {
      return {
        allowed: false,
        limit: input.limit,
        remaining: 0,
        retryAfterSec: resetAfterSec,
      };
    }

    return {
      allowed: true,
      limit: input.limit,
      remaining: input.limit - currentCount,
      resetAfterSec,
    };
  }
}
