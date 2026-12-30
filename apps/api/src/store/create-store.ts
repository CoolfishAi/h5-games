import { z } from "zod";
import {
  InMemoryRateLimiter,
  RedisRateLimiter,
  type RateLimiter,
} from "../http/rate-limiter.js";
import { InMemoryGameStore, type GameStore, type StoreDriver } from "./game-store.js";
import { PostgresRedisGameStore } from "./postgres-redis-store.js";

const StoreEnvSchema = z.object({
  STORE_DRIVER: z.enum(["memory", "postgres-redis"]).optional(),
  DATABASE_URL: z.string().trim().min(1).optional(),
  REDIS_URL: z.string().trim().min(1).optional(),
  REDIS_KEY_PREFIX: z.string().trim().min(1).default("h5g"),
});

export interface CreatedStoreBundle {
  readonly driver: StoreDriver;
  readonly store: GameStore;
  readonly rateLimiter: RateLimiter;
}

export async function createStoreFromEnv(
  rawEnv: Readonly<Record<string, string | undefined>> = process.env,
): Promise<CreatedStoreBundle> {
  const env = StoreEnvSchema.parse({
    STORE_DRIVER: rawEnv.STORE_DRIVER || undefined,
    DATABASE_URL: rawEnv.DATABASE_URL || undefined,
    REDIS_URL: rawEnv.REDIS_URL || undefined,
    REDIS_KEY_PREFIX: rawEnv.REDIS_KEY_PREFIX || undefined,
  });

  const requestedDriver: StoreDriver =
    env.STORE_DRIVER ??
    (env.DATABASE_URL !== undefined && env.REDIS_URL !== undefined
      ? "postgres-redis"
      : "memory");

  if (requestedDriver === "memory") {
    return {
      driver: "memory",
      store: new InMemoryGameStore(),
      rateLimiter: new InMemoryRateLimiter(),
    };
  }

  const databaseUrl =
    env.DATABASE_URL ?? "postgresql://h5games:h5games_dev@127.0.0.1:5432/h5games";
  const redisUrl = env.REDIS_URL ?? "redis://127.0.0.1:6379";

  const store = new PostgresRedisGameStore({
    databaseUrl,
    redisUrl,
    keyPrefix: env.REDIS_KEY_PREFIX,
  });
  await store.initialize();

  return {
    driver: "postgres-redis",
    store,
    rateLimiter: new RedisRateLimiter({
      redis: store.getRedisClient(),
      keyPrefix: store.getKeyPrefix(),
    }),
  };
}
