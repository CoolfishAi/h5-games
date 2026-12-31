import { afterEach, describe, expect, it } from "vitest";
import {
  ActivitySnapshotSchema,
  parseActivityId,
  parseIdempotencyKey,
} from "@h5-games/contract";
import { createGameApiClient, GameApiError } from "@h5-games/shell";
import { installMockApi, resetMockApiForTests } from "../src/mock-api.js";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

function setupMockEnv(): Storage {
  const storage = createMemoryStorage();
  (globalThis as Record<string, unknown>).window = {
    location: { origin: "http://localhost:5173" },
    localStorage: storage,
  };
  installMockApi();
  return storage;
}

describe("mock-api admin CRUD, auth guards, draw invariants, and funnel analytics", () => {
  const hadWindow = "window" in globalThis;
  const originalWindow = (globalThis as Record<string, unknown>).window;

  afterEach(() => {
    resetMockApiForTests();
    if (hadWindow) {
      (globalThis as Record<string, unknown>).window = originalWindow;
    } else {
      delete (globalThis as Record<string, unknown>).window;
    }
  });

  it("handles admin CRUD, stock clamping after wins, removed-prize funnel breakdown, and paused gating", async () => {
    setupMockEnv();

    const api = createGameApiClient({
      baseUrl: "",
      getHeaders: () => ({
        "x-host-env": "browser",
        "x-participant-id": "mock_user_01",
        "x-participant-name": encodeURIComponent("演示玩家"),
      }),
    });

    const newActId = parseActivityId("act-mock-saas-01");
    const newActivity = ActivitySnapshotSchema.parse({
      activityId: newActId,
      title: "演示新建 SaaS 活动",
      engineId: "wheel-lottery",
      status: "active",
      startsAt: "2025-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#e11d48" },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
      share: {
        title: "演示活动",
        description: "描述",
        imageUrl: "/assets/saas/cover-spring-wheel.jpg",
      },
      prizes: [
        {
          prizeId: "mock-p1",
          kind: "redeem_code",
          name: "演示咖啡券",
          imageUrl: "/assets/nano-banana/prize-coffee.jpg",
          weight: 100,
          totalStock: 4,
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
      engineParams: {},
    });

    // Missing admin key -> 401 UNAUTHORIZED
    await expect(
      api.createAdminActivity({ activity: newActivity }),
    ).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });

    // Create succeeds with demo admin key
    const created = await api.createAdminActivity(
      { activity: newActivity },
      { adminKey: "demo-admin" },
    );
    expect(created.created).toBe(true);

    // Duplicate create -> 409 CONFLICT
    try {
      await api.createAdminActivity(
        { activity: newActivity },
        { adminKey: "demo-admin" },
      );
      throw new Error("Expected conflict");
    } catch (err) {
      expect(err).toBeInstanceOf(GameApiError);
      expect((err as GameApiError).status).toBe(409);
      expect((err as GameApiError).code).toBe("CONFLICT");
    }

    // Play & win once, then redeem
    await api.initActivity(newActId);
    const sess = await api.createSession(newActId, { hostEnv: "browser" });
    const draw = await api.draw(newActId, {
      idempotencyKey: parseIdempotencyKey("mock-idem-1"),
      sessionId: sess.sessionId,
      playToken: sess.playToken,
    });
    expect(draw.outcome.kind).toBe("win");
    if (draw.outcome.kind !== "win" || draw.outcome.record.status !== "issued") {
      throw new Error("Expected issued redeem_code win");
    }
    await api.verifyRedeem(
      { code: draw.outcome.record.redeemCode, operatorId: "mock-op" },
      { adminKey: "demo-admin" },
    );

    // Update totalStock 4 -> 6 preserves consumed win (remaining = 5)
    const updatedAct = ActivitySnapshotSchema.parse({
      ...newActivity,
      title: "演示已编辑标题",
      prizes: [
        {
          ...newActivity.prizes[0],
          totalStock: 6,
        },
      ],
    });
    const updated = await api.updateAdminActivity(
      newActId,
      { activity: updatedAct },
      { adminKey: "demo-admin" },
    );
    expect(updated.created).toBe(false);

    const fetched = await api.getAdminActivity(newActId, {
      adminKey: "demo-admin",
    });
    expect(fetched.activity.title).toBe("演示已编辑标题");
    expect(fetched.prizeInventory).toEqual([
      { prizeId: "mock-p1", remainingStock: 5 },
    ]);

    // Check 8-step funnel metrics
    const funnel = await api.getAnalyticsFunnel(newActId, {
      adminKey: "demo-admin",
    });
    expect(funnel.activityId).toBe(newActId);
    expect(funnel.uniqueParticipants).toBe(1);
    expect(funnel.steps.map((s) => [s.key, s.count])).toEqual([
      ["init", 1],
      ["session", 1],
      ["finished", 1],
      ["eligible", 1],
      ["drawn", 1],
      ["won", 1],
      ["lead_submitted", 0],
      ["redeemed", 1],
    ]);

    // Removing previously-won prize preserves sum(prizeBreakdown.wonCount) === steps[won]
    await api.updateAdminActivity(
      newActId,
      {
        activity: ActivitySnapshotSchema.parse({
          ...updatedAct,
          prizes: [
            {
              prizeId: "mock-p2",
              kind: "none",
              name: "谢谢参与",
              imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
              weight: 100,
            },
          ],
        }),
      },
      { adminKey: "demo-admin" },
    );
    const funnelAfterRemove = await api.getAnalyticsFunnel(newActId, {
      adminKey: "demo-admin",
    });
    const wonStep =
      funnelAfterRemove.steps.find((s) => s.key === "won")?.count ?? 0;
    expect(
      funnelAfterRemove.prizeBreakdown.reduce((sum, p) => sum + p.wonCount, 0),
    ).toBe(wonStep);
    expect(
      funnelAfterRemove.prizeBreakdown.find((p) => p.prizeId === "mock-p1"),
    ).toEqual({
      prizeId: "mock-p1",
      name: "演示咖啡券",
      kind: "redeem_code",
      weight: 0,
      totalStock: null,
      remainingStock: null,
      wonCount: 1,
      redeemedCount: 1,
    });

    // Pause activity after issuing a session -> blocks BOTH /sessions AND /draws
    const activeSess = await api.createSession(newActId);
    await api.updateAdminActivity(
      newActId,
      {
        activity: ActivitySnapshotSchema.parse({
          ...updatedAct,
          status: "paused",
        }),
      },
      { adminKey: "demo-admin" },
    );
    await expect(api.createSession(newActId)).rejects.toMatchObject({
      status: 400,
      code: "ACTIVITY_INACTIVE",
    });
    await expect(
      api.draw(newActId, {
        idempotencyKey: parseIdempotencyKey("mock-paused-draw"),
        sessionId: activeSess.sessionId,
        playToken: activeSess.playToken,
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "ACTIVITY_INACTIVE",
    });
  });

  it("rejects participant h5p.* Bearer tokens on admin routes and enforces zero-stock miss + single-draw-per-session conflict", async () => {
    setupMockEnv();

    // Direct fetch with participant h5p.* Bearer token must be rejected with 401
    const h5pRes = await fetch("/api/admin/analytics/funnel", {
      method: "GET",
      headers: { authorization: "Bearer h5p.mock.tok_abc123.demo" },
    });
    expect(h5pRes.status).toBe(401);

    // Client carrying a signed participant token in getHeaders MUST NOT pass it to admin routes
    const api = createGameApiClient({
      baseUrl: "",
      getHeaders: () => ({
        "x-host-env": "browser",
        authorization: "Bearer h5p.mock.tok_abc123.demo",
      }),
    });
    await expect(api.getAnalyticsFunnel()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });

    // Single-prize activity with totalStock: 1 and NO "none" prize
    const scarcityActId = parseActivityId("act-mock-zero-stock");
    await api.createAdminActivity(
      {
        activity: ActivitySnapshotSchema.parse({
          activityId: scarcityActId,
          title: "限量1份库存测试",
          engineId: "wheel-lottery",
          status: "active",
          startsAt: "2025-01-01T00:00:00+08:00",
          endsAt: "2028-12-31T23:59:59+08:00",
          skin: { themePrimary: "#2563eb" },
          rules: { maxPlaysPerDay: 5, rulesText: ["限量1份"] },
          share: {
            title: "限量",
            description: "限量",
            imageUrl: "/assets/saas/cover-spring-wheel.jpg",
          },
          prizes: [
            {
              prizeId: "scarcity-only-1",
              kind: "redeem_code",
              name: "仅此一份",
              imageUrl: "/assets/nano-banana/prize-coffee.jpg",
              weight: 100,
              totalStock: 1,
              instructions: "核销",
              expiresAt: "2028-12-31T23:59:59+08:00",
            },
          ],
          engineParams: {},
        }),
      },
      { adminKey: "demo-admin" },
    );

    // Session 1 wins the sole stock (1 -> 0)
    const s1 = await api.createSession(scarcityActId);
    const d1 = await api.draw(scarcityActId, {
      idempotencyKey: parseIdempotencyKey("scarcity-k1"),
      sessionId: s1.sessionId,
      playToken: s1.playToken,
    });
    expect(d1.outcome.kind).toBe("win");

    // Re-drawing session 1 with a different idempotencyKey -> 409 IDEMPOTENCY_CONFLICT
    await expect(
      api.draw(scarcityActId, {
        idempotencyKey: parseIdempotencyKey("scarcity-k1-other"),
        sessionId: s1.sessionId,
        playToken: s1.playToken,
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: "IDEMPOTENCY_CONFLICT",
    });

    // Session 2 draws when stock is 0 -> MUST return miss (never mint out-of-stock prize)
    const s2 = await api.createSession(scarcityActId);
    const d2 = await api.draw(scarcityActId, {
      idempotencyKey: parseIdempotencyKey("scarcity-k2"),
      sessionId: s2.sessionId,
      playToken: s2.playToken,
    });
    expect(d2.outcome).toEqual({
      kind: "miss",
      prizeId: null,
      prizeName: "奖品已领完",
      message: "奖品已领完，感谢参与",
    });

    // Verify only 1 win exists in my-prizes
    const prizes = await api.getMyPrizes(scarcityActId);
    expect(prizes.records).toHaveLength(1);
  });
});
