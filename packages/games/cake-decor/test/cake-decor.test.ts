import { describe, expect, it, vi } from "vitest";
import type { ActivitySnapshot, GameEvent } from "@h5-games/contract";
import {
  CAKE_TARGET_COUNT,
  CakeDecorController,
  DEFAULT_CAKE_DECOR_SKIN,
  cakeDecorManifest,
  cakeDecorModule,
  engineParamsSchema,
  resolveCakeDecorSkin,
} from "../src/index.js";

interface FakeEl {
  tagName: string;
  style: Record<string, string>;
  attrs: Record<string, string>;
  children: FakeEl[];
  textContent: string;
  src: string;
  alt: string;
  draggable: boolean;
  type: string;
  disabled: boolean;
  removed: boolean;
  listeners: Map<string, number>;
  setAttribute(k: string, v: string): void;
  removeAttribute(k: string): void;
  append(...els: FakeEl[]): void;
  appendChild(el: FakeEl): FakeEl;
  addEventListener(name: string): void;
  removeEventListener(name: string): void;
  remove(): void;
}

function createFakeDomEnv() {
  const created: FakeEl[] = [];
  const makeEl = (tagName: string): FakeEl => {
    const el: FakeEl = {
      tagName,
      style: {},
      attrs: {},
      children: [],
      textContent: "",
      src: "",
      alt: "",
      draggable: false,
      type: "",
      disabled: false,
      removed: false,
      listeners: new Map<string, number>(),
      setAttribute(k: string, v: string) {
        el.attrs[k] = v;
      },
      removeAttribute(k: string) {
        delete el.attrs[k];
        if (k === "src") el.src = "";
      },
      append(...els: FakeEl[]) {
        el.children.push(...els);
      },
      appendChild(child: FakeEl) {
        el.children.push(child);
        return child;
      },
      addEventListener(name: string) {
        el.listeners.set(name, (el.listeners.get(name) ?? 0) + 1);
      },
      removeEventListener(name: string) {
        el.listeners.set(name, Math.max(0, (el.listeners.get(name) ?? 0) - 1));
      },
      remove() {
        el.removed = true;
      },
    };
    created.push(el);
    return el;
  };

  let winKeyListeners = 0;
  const container = {
    textContent: "",
    children: [] as FakeEl[],
    ownerDocument: {
      defaultView: {
        addEventListener: () => {
          winKeyListeners += 1;
        },
        removeEventListener: () => {
          winKeyListeners = Math.max(0, winKeyListeners - 1);
        },
      },
      createElement: makeEl,
    },
    appendChild(child: FakeEl) {
      container.children.push(child);
      return child;
    },
  };

  return { container, created, getWinKeyListeners: () => winKeyListeners };
}

describe("cake-decor DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(cakeDecorManifest.engineId).toBe("cake-decor");
    expect(cakeDecorManifest.mode).toBe("score");
    expect(cakeDecorManifest.logicalWidth).toBe(390);
    expect(cakeDecorManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);

    const resolved = resolveCakeDecorSkin({
      themePrimary: "#E11D48",
      cakeImage: "/assets/custom-cake.png",
    });
    expect(resolved.themePrimary).toBe("#E11D48");
    expect(resolved.accentColor).toBe(DEFAULT_CAKE_DECOR_SKIN.accentColor);
    expect(resolved.cakeImage).toBe("/assets/custom-cake.png");
  });

  it("rotates nozzle, scores +15+combo on target slots, awards +40 Deluxe Cake bonus, and resets combo on double-pipe", () => {
    const events: GameEvent[] = [];
    const ctrl = new CakeDecorController(35, (e) => events.push(e), undefined, () => 10_000);
    ctrl.start();

    // Advance turntable via tick so nozzle rotates
    const initialAngle = ctrl.cursorAngleDeg;
    ctrl.tick(500);
    expect(ctrl.cursorAngleDeg).toBeGreaterThan(initialAngle);

    // Pipe first empty target slot
    const targets = [...ctrl.currentOrder.targetIndices];
    expect(targets.length).toBe(CAKE_TARGET_COUNT);

    ctrl.nozzleIndex = targets[0]!;
    expect(ctrl.pipeCurrentSlot()).toBe("placed");
    expect(ctrl.combo).toBe(1);
    expect(ctrl.score).toBe(16); // 15 + 1

    // Double-piping occupied slot resets combo cleanly
    expect(ctrl.pipeCurrentSlot()).toBe("duplicate");
    expect(ctrl.combo).toBe(0);
    expect(ctrl.score).toBe(16);

    // Complete remaining 5 target slots to serve a Deluxe Cake (+40 bonus)
    const firstOrderId = ctrl.currentOrder.id;
    for (let i = 1; i < targets.length; i += 1) {
      ctrl.nozzleIndex = targets[i]!;
      const outcome = ctrl.pipeCurrentSlot();
      expect(outcome).toBe(i === targets.length - 1 ? "deluxe" : "placed");
    }

    expect(ctrl.cakesServed).toBe(1);
    expect(ctrl.currentOrder.id).not.toBe(firstOrderId);
    expect(ctrl.filledTargetCount).toBe(0);
    expect(ctrl.score).toBeGreaterThanOrEqual(16 + 5 * 15 + 40);
    ctrl.stop();
  });

  it("visibly updates DOM borders, accents, and cakeImage on live applySkin and cleans up on destroy", async () => {
    const env = createFakeDomEnv();
    const runtime = await cakeDecorModule.mount({
      container: env.container as unknown as HTMLElement,
      snapshot: {
        skin: {},
        rules: { gameDurationSec: 35, minScoreToDraw: 50, maxPlaysPerDay: 5, rulesText: [] },
      } as unknown as ActivitySnapshot,
      hostEnv: "browser",
      muted: true,
      emit: () => {},
    });

    runtime.applySkin({
      themePrimary: "#0EA5E9",
      accentColor: "#A3E635",
      themeBgTop: "#0F172A",
      themeBgBottom: "#020617",
      cakeImage: "/assets/custom-berry-cake.png",
    });

    const pipeBtn = env.created.find((el) => el.attrs["data-action"] === "pipe-decor");
    const imgEl = env.created.find((el) => el.tagName === "img");
    const turntable = env.created.find((el) => el.attrs["data-role"] === "cake-turntable");

    expect(pipeBtn?.style["background"]).toContain("#A3E635");
    expect(pipeBtn?.style["background"]).toContain("#0EA5E9");
    expect(turntable?.style["border"]).toContain("#A3E635");
    expect(imgEl?.src).toBe("/assets/custom-berry-cake.png");

    runtime.destroy();
    expect(env.getWinKeyListeners()).toBe(0);
    expect(pipeBtn?.listeners.get("click")).toBe(0);
    expect(env.created[0]?.removed).toBe(true);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const events: GameEvent[] = [];
    const ctrl = new CakeDecorController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1995;
    ctrl.nozzleIndex = ctrl.currentOrder.targetIndices[0]!;
    ctrl.pipeCurrentSlot();
    expect(ctrl.score).toBe(2000);

    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish" && e.score === 2000)).toBe(true);
    ctrl.stop();
  });

  it("enforces wall-clock deadline under throttled callbacks, avoids coincident-input drift, excludes paused time, emits combo=0 on miss, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 10_000;
      const events: GameEvent[] = [];
      const ctrl = new CakeDecorController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();
      const targetSlot = ctrl.currentOrder.targetIndices[1]!;
      const untouchedSlot = ctrl.currentOrder.targetIndices[0]!;
      expect(targetSlot).not.toBe(0);
      ctrl.nozzleIndex = targetSlot;
      // +1ms wall advance before click must preserve manual nozzleIndex without mid-click snap
      wallMs += 1;
      expect(ctrl.pipeCurrentSlot()).toBe("placed");
      expect(ctrl.slots[targetSlot]?.topping).not.toBeNull();
      expect(ctrl.slots[untouchedSlot]?.topping).toBeNull();
      expect(ctrl.pipeCurrentSlot()).toBe("duplicate");
      expect(events[events.length - 1]).toEqual({ kind: "score", score: ctrl.score, delta: 0, combo: 0 });

      // Coincident zero-delta interval tick must not fabricate extra elapsed time
      wallMs += 3999;
      vi.advanceTimersByTime(40);
      expect(ctrl.elapsedMs).toBe(4000);
      vi.advanceTimersByTime(40);
      expect(ctrl.elapsedMs).toBe(4000);

      ctrl.pause();
      expect(ctrl.phase).toBe("paused");
      wallMs += 25_000;
      vi.advanceTimersByTime(400);
      expect(ctrl.pipeCurrentSlot()).toBe("ignored");

      ctrl.resume();
      wallMs += 2000;
      vi.advanceTimersByTime(40);
      expect(ctrl.phase).toBe("playing");
      expect(ctrl.elapsedMs).toBe(6000);
      ctrl.destroy();

      // Post-deadline input before interval callback expires immediately without adding score
      const ctrlLate = new CakeDecorController(10, () => {}, undefined, () => wallMs);
      ctrlLate.start();
      wallMs += 10_001;
      ctrlLate.nozzleIndex = ctrlLate.currentOrder.targetIndices[1]!;
      expect(ctrlLate.pipeCurrentSlot()).toBe("ignored");
      expect(ctrlLate.phase).toBe("ended");
      expect(ctrlLate.score).toBe(0);
      ctrlLate.destroy();

      // Destroy while paused (from a genuinely active controller) must permanently prevent resume() timer resurrection
      const pausedEvents: GameEvent[] = [];
      const ctrlPaused = new CakeDecorController(10, (e) => pausedEvents.push(e), undefined, () => wallMs);
      ctrlPaused.start();
      wallMs += 2000;
      ctrlPaused.pause();
      expect(ctrlPaused.phase).toBe("paused");
      expect(ctrlPaused.elapsedMs).toBe(2000);
      ctrlPaused.destroy();
      const countBeforeStale = pausedEvents.length;
      ctrlPaused.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(400);
      expect(pausedEvents.length).toBe(countBeforeStale);
    } finally {
      vi.useRealTimers();
    }
  });
});
