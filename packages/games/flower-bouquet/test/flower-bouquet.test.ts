import { describe, expect, it, vi } from "vitest";
import type { ActivitySnapshot, GameEvent } from "@h5-games/contract";
import {
  BOUQUET_FOUR_FLOWER_POINTS,
  BOUQUET_THREE_FLOWER_POINTS,
  DEFAULT_FLOWER_BOUQUET_SKIN,
  FlowerBouquetController,
  engineParamsSchema,
  flowerBouquetManifest,
  flowerBouquetModule,
  resolveFlowerBouquetSkin,
  type FlowerTypeId,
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

describe("flower-bouquet DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(flowerBouquetManifest.engineId).toBe("flower-bouquet");
    expect(flowerBouquetManifest.mode).toBe("score");
    expect(flowerBouquetManifest.logicalWidth).toBe(390);
    expect(flowerBouquetManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: "bad" }).success).toBe(false);

    const resolved = resolveFlowerBouquetSkin({
      themePrimary: "#DB2777",
      propImage: "/assets/custom-bouquet.png",
    });
    expect(resolved.themePrimary).toBe("#DB2777");
    expect(resolved.accentColor).toBe(DEFAULT_FLOWER_BOUQUET_SKIN.accentColor);
    expect(resolved.propImage).toBe("/assets/custom-bouquet.png");
  });

  it("collects 3-flower (+20) and 4-flower (+30) bouquets with combo streak and resets combo on wrong flower", () => {
    const events: GameEvent[] = [];
    const ctrl = new FlowerBouquetController(35, (e) => events.push(e), undefined, () => 10_000);
    ctrl.start();

    expect(ctrl.wrapBouquet()).toBe("incomplete");

    // Recipe 0 (3 flowers): +20, combo 1
    const r0 = ctrl.currentRecipe;
    expect(r0.flowers.length).toBe(3);
    expect(ctrl.pickFlower(r0.flowers[0]!)).toBe("picked");
    expect(ctrl.pickFlower(r0.flowers[1]!)).toBe("picked");
    expect(ctrl.pickFlower(r0.flowers[2]!)).toBe("ready_to_wrap");
    expect(ctrl.pickFlower("rose")).toBe("already_full");
    expect(ctrl.wrapBouquet()).toBe("wrapped");
    expect(ctrl.bouquetsWrapped).toBe(1);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.score).toBe(BOUQUET_THREE_FLOWER_POINTS);

    // Recipe 1 (3 flowers): +20 + 5 = +25, combo 2
    const r1 = ctrl.currentRecipe;
    for (const f of r1.flowers) ctrl.pickFlower(f);
    expect(ctrl.wrapBouquet()).toBe("wrapped");
    expect(ctrl.combo).toBe(2);
    expect(ctrl.score).toBe(45);

    // Recipe 2 (4 flowers): +30 + 10 = +40, combo 3
    const r2 = ctrl.currentRecipe;
    expect(r2.flowers.length).toBe(4);
    for (const f of r2.flowers) ctrl.pickFlower(f);
    expect(ctrl.wrapBouquet()).toBe("wrapped");
    expect(ctrl.combo).toBe(3);
    expect(ctrl.score).toBe(45 + BOUQUET_FOUR_FLOWER_POINTS + 10);

    // Picking flower not needed in current recipe resets combo
    const needed = new Set(ctrl.remainingNeeded);
    const all: FlowerTypeId[] = ["rose", "tulip", "sunflower", "babysbreath", "hydrangea"];
    const wrong = all.find((f) => !needed.has(f))!;
    expect(ctrl.pickFlower(wrong)).toBe("wrong");
    expect(ctrl.combo).toBe(0);
    expect(events[events.length - 1]).toEqual({ kind: "score", score: ctrl.score, delta: 0, combo: 0 });
    ctrl.stop();
  });

  it("visibly updates DOM borders, accents, and propImage on live applySkin and cleans up on destroy", async () => {
    const env = createFakeDomEnv();
    const runtime = await flowerBouquetModule.mount({
      container: env.container as unknown as HTMLElement,
      snapshot: {
        skin: {},
        rules: { gameDurationSec: 35, minScoreToDraw: 60, maxPlaysPerDay: 5, rulesText: [] },
      } as unknown as ActivitySnapshot,
      hostEnv: "browser",
      muted: true,
      emit: () => {},
    });

    runtime.applySkin({
      themePrimary: "#F43F5E",
      accentColor: "#BEF264",
      themeBgTop: "#881337",
      themeBgBottom: "#250615",
      propImage: "/assets/custom-flowers.png",
    });

    const wrapBtn = env.created.find((el) => el.attrs["data-action"] === "wrap-bouquet");
    const bench = env.created.find((el) => el.attrs["data-role"] === "flower-wrap-stage");
    const imgEl = env.created.find((el) => el.tagName === "img");

    expect(wrapBtn?.style["background"]).toContain("#BEF264");
    expect(wrapBtn?.style["background"]).toContain("#F43F5E");
    expect(bench?.style["border"]).toContain("#BEF264");
    expect(imgEl?.src).toBe("/assets/custom-flowers.png");

    runtime.destroy();
    expect(env.getWinKeyListeners()).toBe(0);
    expect(wrapBtn?.listeners.get("click")).toBe(0);
    expect(env.created[0]?.removed).toBe(true);
  });

  it("excludes paused time and remains terminal once destroyed", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 15_000;
      const events: GameEvent[] = [];
      const ctrl = new FlowerBouquetController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      wallMs += 2500;
      vi.advanceTimersByTime(50);
      expect(ctrl.elapsedMs).toBe(2500);

      ctrl.pause();
      wallMs += 18_000;
      vi.advanceTimersByTime(250);
      expect(ctrl.pickFlower(ctrl.currentRecipe.flowers[0]!)).toBe("ignored");

      ctrl.resume();
      wallMs += 1500;
      vi.advanceTimersByTime(50);
      expect(ctrl.elapsedMs).toBe(4000);

      ctrl.pause();
      ctrl.destroy();
      const count = events.length;
      ctrl.resume();
      wallMs += 15_000;
      vi.advanceTimersByTime(300);
      expect(events.length).toBe(count);
    } finally {
      vi.useRealTimers();
    }
  });
});
