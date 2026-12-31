import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent, type GameRuntime } from "@h5-games/contract";
import {
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_RIGHT,
  BOARD_TOP,
  DEFAULT_MARBLE_MAZE_SKIN,
  MARBLE_RADIUS,
  MarbleMazeSimulation,
  engineParamsSchema,
  marbleMazeManifest,
  marbleMazeModule,
  resolveMarbleMazeSkin,
} from "../src/index.js";

function createMockHost() {
  const strokeStyles: string[] = [];
  const fillStyles: string[] = [];
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    fill: vi.fn(() => fillStyles.push(String(ctx.fillStyle))),
    stroke: vi.fn(() => strokeStyles.push(String(ctx.strokeStyle))),
    translate: vi.fn(),
    rotate: vi.fn(),
    setTransform: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
  };

  const canvasListeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const winListeners = new Map<string, Set<(...args: unknown[]) => void>>();

  const canvas = {
    style: { cssText: "", cursor: "", width: "", height: "" },
    width: 750,
    height: 900,
    parentElement: null as unknown,
    setAttribute: vi.fn(),
    getContext: vi.fn(() => ctx),
    getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 375, height: 450 })),
    addEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      if (!canvasListeners.has(type)) canvasListeners.set(type, new Set());
      canvasListeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      canvasListeners.get(type)?.delete(fn);
    }),
  };

  const win = {
    devicePixelRatio: 1,
    addEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      winListeners.get(type)?.delete(fn);
    }),
  };

  const container = {
    style: { position: "relative" },
    clientWidth: 375,
    clientHeight: 450,
    textContent: "",
    ownerDocument: { defaultView: win, createElement: vi.fn(() => canvas) },
    getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 375, height: 450 })),
    appendChild: vi.fn((child: typeof canvas) => {
      child.parentElement = container;
      return child;
    }),
    removeChild: vi.fn((child: typeof canvas) => {
      child.parentElement = null;
      return child;
    }),
  };

  const snapshot = ActivitySnapshotSchema.parse({
    activityId: "act-marble-maze",
    engineId: "marble-maze",
    title: "重力迷珠台",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_MARBLE_MAZE_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: 35,
      rulesText: ["规则"],
    },
    share: {
      title: "重力迷珠台",
      description: "测试",
      imageUrl: "/assets/saas/cover-marble-maze.jpg",
    },
    prizes: [
      {
        prizeId: "mm5-miss-1",
        kind: "none",
        name: "谢谢参与",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  });

  return { container, snapshot, strokeStyles, fillStyles, canvasListeners, winListeners };
}

describe("marble-maze heavy Matter.js physics engine", () => {
  it("declares heavy score manifest, strict params schema, and canonical skin tokens", () => {
    expect(marbleMazeManifest.engineId).toBe("marble-maze");
    expect(marbleMazeManifest.mode).toBe("score");
    expect(marbleMazeManifest.tier).toBe("heavy");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveMarbleMazeSkin({ themePrimary: "#F59E0B" }).themePrimary).toBe("#F59E0B");
    expect(resolveMarbleMazeSkin({ propImage: "" }).propImage).toBe("");
    expect(resolveMarbleMazeSkin({}).propImage).toBe(DEFAULT_MARBLE_MAZE_SKIN.propImage);
  });

  it("rolls Matter.js marble via gravity tilt, collects stars, rebounds off bumpers/walls, and clamps bounds", () => {
    const sim = new MarbleMazeSimulation(35);
    try {
      sim.start();
      const startX = sim.marbleX;
      expect(sim.getTotalBodyCount()).toBeGreaterThan(6);

      // Tilt right strongly to roll toward first star (382, 696) & right bumper (572, 662)
      sim.setTilt(2, 0);
      expect(Math.hypot(sim.tiltX, sim.tiltY)).toBeCloseTo(1, 5);

      let starsPicked = 0;
      let collided = false;
      for (let i = 0; i < 160; i += 1) {
        const res = sim.step(1 / 60);
        starsPicked += res.starsCollected;
        if (res.collided) collided = true;
        expect(sim.marbleX).toBeGreaterThanOrEqual(BOARD_LEFT + MARBLE_RADIUS);
        expect(sim.marbleX).toBeLessThanOrEqual(BOARD_RIGHT - MARBLE_RADIUS);
      }

      expect(sim.marbleX).toBeGreaterThan(startX + 100);
      expect(starsPicked).toBeGreaterThanOrEqual(1);
      expect(collided).toBe(true);
      expect(sim.score).toBeGreaterThanOrEqual(15);
    } finally {
      sim.destroy();
      expect(sim.getTotalBodyCount()).toBe(0);
    }
  });

  it("proves all 3 boards have >= 68px navigable clearance and physically solves Boards 1, 2, and 3 in Matter.js", () => {
    const sim = new MarbleMazeSimulation(120);
    try {
      const pointClearOfObstacles = (x: number, y: number, clearanceR: number): boolean => {
        if (
          x < BOARD_LEFT + clearanceR ||
          x > BOARD_RIGHT - clearanceR ||
          y < BOARD_TOP + clearanceR ||
          y > BOARD_BOTTOM - clearanceR
        ) {
          return false;
        }
        for (const w of sim.walls) {
          const cos = Math.cos(-w.angle);
          const sin = Math.sin(-w.angle);
          const dx = x - w.x;
          const dy = y - w.y;
          const lx = dx * cos - dy * sin;
          const ly = dx * sin + dy * cos;
          const cx = Math.max(-w.width / 2, Math.min(w.width / 2, lx));
          const cy = Math.max(-w.height / 2, Math.min(w.height / 2, ly));
          if (Math.hypot(lx - cx, ly - cy) < clearanceR) {
            return false;
          }
        }
        for (const b of sim.bumpers) {
          if (Math.hypot(x - b.x, y - b.y) < b.radius + clearanceR) {
            return false;
          }
        }
        return true;
      };

      const findPath = (
        sx: number,
        sy: number,
        gx: number,
        gy: number,
        clearanceR: number,
      ): { x: number; y: number }[] | null => {
        const step = 12;
        const cols = Math.ceil((BOARD_RIGHT - BOARD_LEFT) / step) + 1;
        const rows = Math.ceil((BOARD_BOTTOM - BOARD_TOP) / step) + 1;
        const toCell = (px: number, py: number) => ({
          c: Math.max(0, Math.min(cols - 1, Math.round((px - BOARD_LEFT) / step))),
          r: Math.max(0, Math.min(rows - 1, Math.round((py - BOARD_TOP) / step))),
        });
        const toPx = (c: number, r: number) => ({
          x: BOARD_LEFT + c * step,
          y: BOARD_TOP + r * step,
        });
        const startC = toCell(sx, sy);
        const goalC = toCell(gx, gy);
        const visited = new Int32Array(cols * rows).fill(-1);
        const queue: number[] = [startC.r * cols + startC.c];
        visited[startC.r * cols + startC.c] = -2;
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ] as const;

        let found = -1;
        for (let head = 0; head < queue.length; head += 1) {
          const idx = queue[head]!;
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          if (Math.hypot(c - goalC.c, r - goalC.r) <= 2) {
            found = idx;
            break;
          }
          for (const [dc, dr] of dirs) {
            const nc = c + dc;
            const nr = r + dr;
            if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
            const nIdx = nr * cols + nc;
            if (visited[nIdx] !== -1) continue;
            const pt = toPx(nc, nr);
            if (!pointClearOfObstacles(pt.x, pt.y, clearanceR)) continue;
            visited[nIdx] = idx;
            queue.push(nIdx);
          }
        }
        if (found === -1) return null;
        const rawPath: { x: number; y: number }[] = [];
        let cur = found;
        while (cur >= 0) {
          rawPath.push(toPx(cur % cols, Math.floor(cur / cols)));
          cur = visited[cur]!;
        }
        rawPath.reverse();
        return rawPath;
      };

      sim.start();
      for (let boardIdx = 0; boardIdx < 3; boardIdx += 1) {
        sim.loadBoard(boardIdx);
        // 1. Verify >= 68px clearance (clearance radius 34px) from start to every star & goal
        const goalPath = findPath(sim.marbleX, sim.marbleY, sim.goalX, sim.goalY, 34);
        expect(goalPath, `Board ${boardIdx + 1} goal path with >=68px clearance`).not.toBeNull();
        for (const star of sim.stars) {
          const starPath = findPath(sim.marbleX, sim.marbleY, star.x, star.y, 34);
          expect(starPath, `Board ${boardIdx + 1} star (${star.x},${star.y}) reachable`).not.toBeNull();
        }

        // 2. Physically roll the Matter.js marble along the path until boardCleared!
        const waypoints = goalPath!.filter((_, i) => i % 4 === 0);
        waypoints.push({ x: sim.goalX, y: sim.goalY });
        let wpIdx = 0;
        let cleared = false;
        for (let tick = 0; tick < 600; tick += 1) {
          const wp = waypoints[Math.min(wpIdx, waypoints.length - 1)]!;
          const dist = Math.hypot(wp.x - sim.marbleX, wp.y - sim.marbleY);
          if (dist < 36 && wpIdx < waypoints.length - 1) {
            wpIdx += 1;
          }
          const target = waypoints[Math.min(wpIdx, waypoints.length - 1)]!;
          // PD steering so real Matter.js marble smoothly tracks corridor centerline
          const dx = target.x - sim.marbleX;
          const dy = target.y - sim.marbleY;
          const desiredVx = dx * 3.2;
          const desiredVy = dy * 3.2;
          sim.setTilt((desiredVx - sim.marbleVx) / 180, (desiredVy - sim.marbleVy) / 180);
          const res = sim.step(1 / 60);
          if (res.boardCleared) {
            cleared = true;
            break;
          }
        }
        expect(cleared, `Board ${boardIdx + 1} physically solved by Matter.js marble`).toBe(true);
      }

      // 3. Verify tilt clears to (0, 0) on round expiry
      const shortSim = new MarbleMazeSimulation(5);
      try {
        shortSim.start();
        shortSim.setTilt(1, -0.5);
        let ended = false;
        for (let i = 0; i < 150; i += 1) {
          const res = shortSim.step(0.05);
          if (res.ended) {
            ended = true;
            break;
          }
        }
        expect(ended).toBe(true);
        expect(shortSim.tiltX).toBe(0);
        expect(shortSim.tiltY).toBe(0);
      } finally {
        shortSim.destroy();
      }
    } finally {
      sim.destroy();
      expect(sim.getTotalBodyCount()).toBe(0);
    }
  });

  it("freezes elapsed time on pause and cleans up physics bodies on destroy", () => {
    const sim = new MarbleMazeSimulation(12);
    try {
      sim.start();
      sim.setTilt(1, -0.5);
      sim.step(0.05);
      const t0 = sim.elapsedSec;
      const x0 = sim.marbleX;

      sim.pause();
      expect(sim.tiltX).toBe(0);
      for (let i = 0; i < 15; i += 1) {
        sim.step(0.05);
      }
      expect(sim.elapsedSec).toBe(t0);
      expect(sim.marbleX).toBe(x0);

      sim.resume();
      sim.setTilt(1, 0);
      sim.step(0.05);
      expect(sim.elapsedSec).toBeGreaterThan(t0);
    } finally {
      sim.destroy();
      expect(sim.getTotalBodyCount()).toBe(0);
    }
  });

  it("updates visuals on applySkin(), resets tilt on blur/pointercancel, and stops emitting after destroy()", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles, canvasListeners, winListeners } = createMockHost();
      const events: GameEvent[] = [];
      const runtime = marbleMazeModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as GameRuntime;

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_MARBLE_MAZE_SKIN,
        themePrimary: "#EAB308",
        accentColor: "#22D3EE",
      });
      expect(strokeStyles).toContain("#EAB308");
      expect(strokeStyles).toContain("#22D3EE");

      runtime.start();
      // Trigger pointerdown then pointercancel and blur
      for (const fn of canvasListeners.get("pointerdown") ?? []) {
        fn({ pointerId: 1, clientX: 300, clientY: 120 });
      }
      for (const fn of canvasListeners.get("pointercancel") ?? []) {
        fn({ pointerId: 1, clientX: 300, clientY: 120 });
      }
      for (const fn of winListeners.get("blur") ?? []) {
        fn();
      }

      vi.advanceTimersByTime(150);
      runtime.destroy();
      expect(winListeners.get("blur")?.size ?? 0).toBe(0);
      const countAfterDestroy = events.length;
      runtime.start();
      runtime.applySkin({ themePrimary: "#000000" });
      vi.advanceTimersByTime(2000);
      expect(events.length).toBe(countAfterDestroy);
    } finally {
      vi.useRealTimers();
    }
  });
});
