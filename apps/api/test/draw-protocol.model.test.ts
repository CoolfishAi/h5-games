import { describe, expect, it } from "vitest";

/**
 * Exhaustive bounded BFS state-space model checker for the Redis Lua + PostgreSQL
 * draw settlement protocol in apps/api/src/store/pg-redis-draw.ts.
 *
 * Synced against:
 *   - apps/api/db/draw_atomic.lua
 *   - apps/api/src/store/pg-redis-draw.ts
 *   - apps/api/db/schema.sql
 *
 * Scope & bounds:
 *   - 2 competing sessions (S1, S2) competing for InitialStock (1 or 2) units of 1 prize.
 *   - 3 workers: W1a (first request for S1), W1b (retry for S1 with same idempotencyKey), W2 (request for S2).
 *   - Models atomic Redis Lua eval, atomic PostgreSQL SELECT ... FOR UPDATE settlement,
 *     process crashes after Redis Lua, and PG rollback error paths.
 *   - Does NOT model Redis data loss / unpersisted Redis eviction after restart.
 */

type SessionKey = "S1" | "S2";
type WorkerKey = "W1a" | "W1b" | "W2";
type Decision = "none" | "win" | "miss";
type Reply = "none" | "win" | "miss" | "409";
type WorkerPc =
  | "idle"
  | "ran_lua_ok"
  | "ran_lua_replay"
  | "done_ok"
  | "done_409"
  | "crashed";

interface ModelState {
  readonly redisStock: number;
  readonly pgStock: number;
  readonly redisDecided: Readonly<Record<SessionKey, Decision>>;
  readonly pgSettled: Readonly<Record<SessionKey, Decision>>;
  readonly pc: Readonly<Record<WorkerKey, WorkerPc>>;
  readonly wChoice: Readonly<Record<WorkerKey, Decision>>;
  readonly replied: Readonly<Record<WorkerKey, Reply>>;
}

interface Transition {
  readonly action: string;
  readonly next: ModelState;
}

interface InvariantViolation {
  readonly invariant: string;
  readonly path: readonly string[];
  readonly state: ModelState;
}

interface ModelCheckResult {
  readonly statesExplored: number;
  readonly transitionsExplored: number;
  readonly violations: readonly InvariantViolation[];
}

const SESSIONS: readonly SessionKey[] = ["S1", "S2"];
const WORKERS: readonly WorkerKey[] = ["W1a", "W1b", "W2"];

function sessOf(w: WorkerKey): SessionKey {
  return w === "W2" ? "S2" : "S1";
}

function serializeState(s: ModelState): string {
  return [
    s.redisStock,
    s.pgStock,
    s.redisDecided.S1,
    s.redisDecided.S2,
    s.pgSettled.S1,
    s.pgSettled.S2,
    s.pc.W1a,
    s.pc.W1b,
    s.pc.W2,
    s.wChoice.W1a,
    s.wChoice.W1b,
    s.wChoice.W2,
    s.replied.W1a,
    s.replied.W1b,
    s.replied.W2,
  ].join("|");
}

function createInitialState(initialStock: number): ModelState {
  return {
    redisStock: initialStock,
    pgStock: initialStock,
    redisDecided: { S1: "none", S2: "none" },
    pgSettled: { S1: "none", S2: "none" },
    pc: { W1a: "idle", W1b: "idle", W2: "idle" },
    wChoice: { W1a: "none", W1b: "none", W2: "none" },
    replied: { W1a: "none", W1b: "none", W2: "none" },
  };
}

function checkInvariants(
  s: ModelState,
  initialStock: number,
): readonly string[] {
  const broken: string[] = [];

  const pgWins = SESSIONS.filter((sess) => s.pgSettled[sess] === "win").length;
  if (s.pgStock < 0 || s.redisStock < 0 || pgWins > initialStock) {
    broken.push("NoOversell");
  }

  for (const w of WORKERS) {
    if (s.replied[w] === "409") {
      broken.push("NoPermanent409Deadlock");
      break;
    }
  }

  for (const w of WORKERS) {
    if (s.replied[w] === "win" && s.pgSettled[sessOf(w)] !== "win") {
      broken.push("NoGhostWin");
      break;
    }
  }

  if (
    (s.replied.W1a === "win" || s.replied.W1a === "miss") &&
    (s.replied.W1b === "win" || s.replied.W1b === "miss") &&
    s.replied.W1a !== s.replied.W1b
  ) {
    broken.push("ConsistentRepliesPerSession");
  }

  if (
    s.pc.W1a === "crashed" &&
    (s.pc.W1b === "done_ok" || s.pc.W1b === "done_409") &&
    s.pgSettled.S1 === "none"
  ) {
    broken.push("NoStockLeakAfterRetry");
  }

  const allDecidedSettled = SESSIONS.every(
    (sess) => s.redisDecided[sess] === "none" || s.pgSettled[sess] !== "none",
  );
  if (allDecidedSettled && s.redisStock !== s.pgStock) {
    broken.push("RedisMatchesPgWhenAllDecidedSettled");
  }

  return broken;
}

/**
 * Models the BROKEN pre-fix protocol:
 * - REPLAY polls PG and times out with 409 if original worker died.
 * - PG error catch block rolls back Redis stock & deletes idempKey (can race with REPLAY).
 */
function nextTransitionsBroken(s: ModelState): readonly Transition[] {
  const out: Transition[] = [];

  for (const w of WORKERS) {
    const sess = sessOf(w);
    const pc = s.pc[w];

    if (pc === "idle") {
      if (s.pgSettled[sess] !== "none") {
        out.push({
          action: `FastPathPgReplay(${w})`,
          next: {
            ...s,
            pc: { ...s.pc, [w]: "done_ok" },
            replied: { ...s.replied, [w]: s.pgSettled[sess] },
          },
        });
      } else if (s.redisDecided[sess] !== "none") {
        out.push({
          action: `RedisLuaReplay(${w})`,
          next: {
            ...s,
            pc: { ...s.pc, [w]: "ran_lua_replay" },
            wChoice: { ...s.wChoice, [w]: s.redisDecided[sess] },
          },
        });
      } else if (s.redisStock > 0) {
        out.push({
          action: `RedisLuaOkWin(${w})`,
          next: {
            ...s,
            redisStock: s.redisStock - 1,
            redisDecided: { ...s.redisDecided, [sess]: "win" },
            pc: { ...s.pc, [w]: "ran_lua_ok" },
            wChoice: { ...s.wChoice, [w]: "win" },
          },
        });
      } else {
        out.push({
          action: `RedisLuaOkMiss(${w})`,
          next: {
            ...s,
            redisDecided: { ...s.redisDecided, [sess]: "miss" },
            pc: { ...s.pc, [w]: "ran_lua_ok" },
            wChoice: { ...s.wChoice, [w]: "miss" },
          },
        });
      }
    } else if (pc === "ran_lua_ok") {
      if (s.pgSettled[sess] === "none") {
        if (s.wChoice[w] === "win" && s.pgStock > 0) {
          out.push({
            action: `PgCommitWin(${w})`,
            next: {
              ...s,
              pgStock: s.pgStock - 1,
              pgSettled: { ...s.pgSettled, [sess]: "win" },
              pc: { ...s.pc, [w]: "done_ok" },
              replied: { ...s.replied, [w]: "win" },
            },
          });
        } else {
          out.push({
            action: `PgCommitMiss(${w})`,
            next: {
              ...s,
              pgSettled: { ...s.pgSettled, [sess]: "miss" },
              pc: { ...s.pc, [w]: "done_ok" },
              replied: { ...s.replied, [w]: "miss" },
            },
          });
        }
      }

      // Catch-block rollback of Redis on PG error
      out.push({
        action: `PgFailRollbackRedis(${w})`,
        next: {
          ...s,
          redisStock: s.wChoice[w] === "win" ? s.redisStock + 1 : s.redisStock,
          redisDecided: { ...s.redisDecided, [sess]: "none" },
          pc: { ...s.pc, [w]: "crashed" },
        },
      });

      // Hard crash (SIGKILL / OOM) between Redis Lua and PG commit
      out.push({
        action: `ProcessCrashAfterLua(${w})`,
        next: {
          ...s,
          pc: { ...s.pc, [w]: "crashed" },
        },
      });
    } else if (pc === "ran_lua_replay") {
      if (s.pgSettled[sess] !== "none") {
        out.push({
          action: `ReplayPollSuccess(${w})`,
          next: {
            ...s,
            pc: { ...s.pc, [w]: "done_ok" },
            replied: { ...s.replied, [w]: s.pgSettled[sess] },
          },
        });
      } else {
        const siblingAlive = WORKERS.some(
          (other) =>
            other !== w &&
            sessOf(other) === sess &&
            s.pc[other] === "ran_lua_ok",
        );
        if (!siblingAlive) {
          out.push({
            action: `ReplayPollTimeout409(${w})`,
            next: {
              ...s,
              pc: { ...s.pc, [w]: "done_409" },
              replied: { ...s.replied, [w]: "409" },
            },
          });
        }
      }
    }
  }

  return out;
}

/**
 * Models the FIXED forward-convergent protocol:
 * - Redis Lua is a forward-only durable decision log (never rolled back in catch).
 * - Both OK and REPLAY enter atomic PG SELECT ... FOR UPDATE reconciliation on play_sessions.
 */
function nextTransitionsFixed(s: ModelState): readonly Transition[] {
  const out: Transition[] = [];

  for (const w of WORKERS) {
    const sess = sessOf(w);
    const pc = s.pc[w];

    if (pc === "idle") {
      if (s.pgSettled[sess] !== "none") {
        out.push({
          action: `FastPathPgReplay(${w})`,
          next: {
            ...s,
            pc: { ...s.pc, [w]: "done_ok" },
            replied: { ...s.replied, [w]: s.pgSettled[sess] },
          },
        });
      } else if (s.redisDecided[sess] !== "none") {
        out.push({
          action: `RedisLuaReplay(${w})`,
          next: {
            ...s,
            pc: { ...s.pc, [w]: "ran_lua_replay" },
            wChoice: { ...s.wChoice, [w]: s.redisDecided[sess] },
          },
        });
      } else if (s.redisStock > 0) {
        out.push({
          action: `RedisLuaOkWin(${w})`,
          next: {
            ...s,
            redisStock: s.redisStock - 1,
            redisDecided: { ...s.redisDecided, [sess]: "win" },
            pc: { ...s.pc, [w]: "ran_lua_ok" },
            wChoice: { ...s.wChoice, [w]: "win" },
          },
        });
      } else {
        out.push({
          action: `RedisLuaOkMiss(${w})`,
          next: {
            ...s,
            redisDecided: { ...s.redisDecided, [sess]: "miss" },
            pc: { ...s.pc, [w]: "ran_lua_ok" },
            wChoice: { ...s.wChoice, [w]: "miss" },
          },
        });
      }
    } else if (pc === "ran_lua_ok" || pc === "ran_lua_replay") {
      // Atomic PostgreSQL SELECT ... FOR UPDATE settlement / replay
      if (s.pgSettled[sess] !== "none") {
        out.push({
          action: `PgForUpdateObserveCommitted(${w})`,
          next: {
            ...s,
            pc: { ...s.pc, [w]: "done_ok" },
            replied: { ...s.replied, [w]: s.pgSettled[sess] },
          },
        });
      } else if (s.wChoice[w] === "win" && s.pgStock > 0) {
        out.push({
          action: `PgForUpdateSettleWin(${w})`,
          next: {
            ...s,
            pgStock: s.pgStock - 1,
            pgSettled: { ...s.pgSettled, [sess]: "win" },
            pc: { ...s.pc, [w]: "done_ok" },
            replied: { ...s.replied, [w]: "win" },
          },
        });
      } else {
        out.push({
          action: `PgForUpdateSettleMiss(${w})`,
          next: {
            ...s,
            pgSettled: { ...s.pgSettled, [sess]: "miss" },
            pc: { ...s.pc, [w]: "done_ok" },
            replied: { ...s.replied, [w]: "miss" },
          },
        });
      }

      // Hard crash or transient PG rollback (Redis decision preserved forward-only)
      out.push({
        action: `ProcessCrashOrPgRollback(${w})`,
        next: {
          ...s,
          pc: { ...s.pc, [w]: "crashed" },
        },
      });
    }
  }

  return out;
}

function runBfsModelCheck(
  initialStock: number,
  stepFn: (s: ModelState) => readonly Transition[],
): ModelCheckResult {
  const start = createInitialState(initialStock);
  const visited = new Set<string>([serializeState(start)]);
  const queue: { readonly state: ModelState; readonly path: readonly string[] }[] = [
    { state: start, path: [] },
  ];

  let transitionsExplored = 0;
  const firstViolationByName = new Map<string, InvariantViolation>();

  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current === undefined) {
      continue;
    }

    for (const inv of checkInvariants(current.state, initialStock)) {
      if (!firstViolationByName.has(inv)) {
        firstViolationByName.set(inv, {
          invariant: inv,
          path: current.path,
          state: current.state,
        });
      }
    }

    for (const edge of stepFn(current.state)) {
      transitionsExplored += 1;
      const key = serializeState(edge.next);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({
          state: edge.next,
          path: [...current.path, edge.action],
        });
      }
    }
  }

  return {
    statesExplored: visited.size,
    transitionsExplored,
    violations: [...firstViolationByName.values()],
  };
}

describe("Draw crash-consistency bounded state-space model check", () => {
  it("proves the checker catches permanent 409 deadlock and stock leak on the broken pre-fix protocol", () => {
    const result = runBfsModelCheck(1, nextTransitionsBroken);
    const brokenNames = result.violations.map((v) => v.invariant);

    expect(result.statesExplored).toBeGreaterThan(50);
    expect(brokenNames).toContain("NoPermanent409Deadlock");
    expect(brokenNames).toContain("NoStockLeakAfterRetry");

    const deadlock = result.violations.find(
      (v) => v.invariant === "NoPermanent409Deadlock",
    );
    expect(deadlock?.path).toEqual([
      "RedisLuaOkWin(W1a)",
      "ProcessCrashAfterLua(W1a)",
      "RedisLuaReplay(W1b)",
      "ReplayPollTimeout409(W1b)",
    ]);
  });

  it("proves the forward-convergent PG FOR UPDATE protocol satisfies all invariants across every reachable state (stock=1 and stock=2)", () => {
    for (const initialStock of [1, 2]) {
      const result = runBfsModelCheck(initialStock, nextTransitionsFixed);

      expect(result.statesExplored).toBeGreaterThan(50);
      expect(result.violations).toEqual([]);
    }
  });
});
