import { describe, expect, it } from "vitest";
import {
  ActivitySnapshotSchema,
  parseActivityId,
  parseParticipantId,
  parsePrizeId,
  parsePrizeRecordId,
  parseRedeemCode,
  type GameEvent,
} from "@h5-games/contract";
import {
  propTapLotteryEngineParamsSchema,
  propTapLotteryManifest,
  propTapLotteryModule,
  resolvePropTapLotterySkin,
} from "../src/index.js";

interface FakeEl {
  tagName: string;
  type: string;
  alt: string;
  src: string;
  draggable: boolean;
  textContent: string;
  parentElement: FakeEl | null;
  style: {
    cssText: string;
    background: string;
    border: string;
    borderColor: string;
    boxShadow: string;
    color: string;
    display: string;
    opacity: string;
    transform: string;
    animation: string;
    setProperty(k: string, v: string): void;
  };
  onerror: (() => void) | null;
  onload: (() => void) | null;
  listeners: Map<string, Array<() => void>>;
  setAttribute(k: string, v: string): void;
  getAttribute(k: string): string | null;
  addEventListener(type: string, fn: () => void): void;
  appendChild(child: FakeEl): FakeEl;
  removeChild(child: FakeEl): FakeEl;
  children: FakeEl[];
}

function createFakeDomContainer() {
  const attrs = new Map<string, string>();
  const cssProps = new Map<string, string>();
  const makeEl = (tag: string): FakeEl => {
    const children: FakeEl[] = [];
    const elAttrs = new Map<string, string>();
    const el: FakeEl = {
      tagName: tag.toUpperCase(),
      type: "",
      alt: "",
      src: "",
      draggable: true,
      textContent: "",
      parentElement: null,
      style: {
        cssText: "",
        background: "",
        border: "",
        borderColor: "",
        boxShadow: "",
        color: "",
        display: "",
        opacity: "",
        transform: "",
        animation: "",
        setProperty(k: string, v: string) {
          cssProps.set(k, v);
        },
      },
      onerror: null,
      onload: null,
      listeners: new Map<string, Array<() => void>>(),
      setAttribute(k: string, v: string) {
        elAttrs.set(k, v);
        attrs.set(k, v);
      },
      getAttribute(k: string) {
        if (k === "src") return el.src;
        return elAttrs.get(k) ?? null;
      },
      addEventListener(type: string, fn: () => void) {
        const list = el.listeners.get(type) ?? [];
        list.push(fn);
        el.listeners.set(type, list);
      },
      appendChild(child: FakeEl) {
        child.parentElement = el;
        children.push(child);
        return child;
      },
      removeChild(child: FakeEl) {
        child.parentElement = null;
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        return child;
      },
      children,
    };
    return el;
  };
  const container = makeEl("div");
  const ownerDocument = { createElement: (tag: string) => makeEl(tag) };
  Object.assign(container, { ownerDocument });
  return { container: container as unknown as HTMLElement, attrs, cssProps };
}

describe("prop-tap-lottery parameterized archetype engine", () => {
  it("validates animPreset engineParams and resolves canonical skin", () => {
    expect(propTapLotteryManifest.engineId).toBe("prop-tap-lottery");
    expect(propTapLotteryManifest.mode).toBe("lottery");
    expect(
      propTapLotteryEngineParamsSchema.parse({
        animPreset: "bloom",
        revealDurationMs: 1400,
      }),
    ).toEqual({ animPreset: "bloom", revealDurationMs: 1400 });
    expect(
      resolvePropTapLotterySkin({
        themePrimary: "#0D9488",
        propImage: "/assets/nano-banana/prop-bloom-flower.png",
      }),
    ).toMatchObject({
      themePrimary: "#0D9488",
      propImage: "/assets/nano-banana/prop-bloom-flower.png",
    });
  });

  it("mounts, updates DOM CSS vars on applySkin, and completes draw reveal", async () => {
    const { container, attrs, cssProps } = createFakeDomContainer();
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-candy-jar",
      engineId: "prop-tap-lottery",
      title: "糖果盲罐",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#EC4899",
        accentColor: "#FDE047",
        themeBgTop: "#9D174D",
        themeBgBottom: "#3B0726",
        centerButtonText: "摇开糖果罐",
        propImage: "/assets/nano-banana/prop-candy-jar.png",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "糖果盲罐",
        description: "说明",
        imageUrl: "/assets/saas/cover-candy-jar.jpg",
      },
      prizes: [
        {
          prizeId: "p-1",
          kind: "none",
          name: "再试一次",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 100,
        },
      ],
      engineParams: { animPreset: "shake", revealDurationMs: 700 },
    });

    const runtime = await propTapLotteryModule.mount({
      container,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    expect(attrs.get("data-anim-preset")).toBe("shake");
    expect(cssProps.get("--h5-theme-primary")).toBe("#EC4899");

    runtime.applySkin({
      themePrimary: "#06B6D4",
      accentColor: "#FBBF24",
      centerButtonText: "开启马卡龙",
    });
    expect(cssProps.get("--h5-theme-primary")).toBe("#06B6D4");
    expect(attrs.get("data-skin-primary")).toBe("#06B6D4");
    expect(attrs.get("aria-label")).toBe("开启马卡龙");

    runtime.start();
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    const prizeId = parsePrizeId("p-1");
    runtime.dispatch({
      kind: "reveal_draw",
      prizeId,
      outcome: {
        kind: "win",
        record: {
          recordId: parsePrizeRecordId("rec-1"),
          activityId: parseActivityId("act-candy-jar"),
          participantId: parseParticipantId("u-1"),
          prizeId,
          prizeName: "头奖",
          prizeImageUrl: "/assets/nano-banana/prize-coffee.jpg",
          wonAt: "2026-06-01T10:00:00+08:00",
          status: "issued",
          kind: "redeem_code",
          redeemCode: parseRedeemCode("CF-1111-2222"),
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      },
    });
    runtime.setMuted(false);
    runtime.reset();
    runtime.destroy();

    // Post-destroy applySkin must be a no-op
    runtime.applySkin({
      themePrimary: "#000000",
      accentColor: "#111111",
      centerButtonText: "已销毁不应更新",
    });
    expect(cssProps.get("--h5-theme-primary")).toBe("#06B6D4");
    expect(attrs.get("data-skin-primary")).toBe("#06B6D4");
    expect(attrs.get("aria-label")).toBe("开启马卡龙");
  });

  it("supports all 5 Batch 7 consolidated animPresets (prism, ribbon, pot, seal, compass) end to end", async () => {
    const batch7Cases = [
      { animPreset: "prism", propImage: "/assets/nano-banana/prop-crystal-prism.png", expectedTransform: "scale(1.18) rotate(8deg)" },
      { animPreset: "ribbon", propImage: "/assets/nano-banana/prop-gift-ribbon.png", expectedTransform: "scale(1.08) translateY(-6px)" },
      { animPreset: "pot", propImage: "/assets/nano-banana/prop-lucky-pot.png", expectedTransform: "scale(1.14) rotate(-7deg)" },
      { animPreset: "seal", propImage: "/assets/nano-banana/prop-wax-seal.png", expectedTransform: "scale(1.12) translateY(4px)" },
      { animPreset: "compass", propImage: "/assets/nano-banana/prop-zodiac-compass.png", expectedTransform: "scale(1.08) rotate(180deg)" },
    ] as const;

    const findDescendant = (node: FakeEl, pred: (el: FakeEl) => boolean): FakeEl | undefined => {
      if (pred(node)) return node;
      for (const ch of node.children) {
        const hit = findDescendant(ch, pred);
        if (hit) return hit;
      }
      return undefined;
    };

    for (const { animPreset, propImage, expectedTransform } of batch7Cases) {
      expect(
        propTapLotteryEngineParamsSchema.parse({ animPreset, revealDurationMs: 700 }),
      ).toEqual({ animPreset, revealDurationMs: 700 });

      const { container, attrs } = createFakeDomContainer();
      const events: GameEvent[] = [];
      const snapshot = ActivitySnapshotSchema.parse({
        activityId: `act-test-${animPreset}`,
        engineId: "prop-tap-lottery",
        title: `Test ${animPreset}`,
        status: "active",
        startsAt: "2026-01-01T00:00:00+08:00",
        endsAt: "2028-12-31T23:59:59+08:00",
        skin: {
          themePrimary: "#7C3AED",
          accentColor: "#22D3EE",
          themeBgTop: "#1E1B4B",
          themeBgBottom: "#07081C",
          centerButtonText: "立即抽奖",
          propImage,
        },
        rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
        share: {
          title: `Test ${animPreset}`,
          description: "说明",
          imageUrl: "/assets/saas/cover-crystal-prism.jpg",
        },
        prizes: [
          {
            prizeId: "p-1",
            kind: "none",
            name: "再试一次",
            imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
            weight: 100,
          },
        ],
        engineParams: { animPreset, revealDurationMs: 700 },
      });

      const runtime = await propTapLotteryModule.mount({
        container,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (e) => events.push(e),
      });
      expect(attrs.get("data-anim-preset")).toBe(animPreset);

      const rootEl = container as unknown as FakeEl;
      const imgEl = findDescendant(rootEl, (el) => el.tagName === "IMG");
      expect(imgEl?.src).toBe(propImage);

      runtime.start();
      expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);
      const prizeId = parsePrizeId("p-1");
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId,
        outcome: {
          kind: "miss",
          prizeId,
          prizeName: "再试一次",
          message: "下次好运",
        },
      });
      expect(imgEl?.style.transform).toBe(expectedTransform);

      // Overlapping duplicate reveal_draw must be ignored
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("p-duplicate"),
        outcome: {
          kind: "miss",
          prizeId: parsePrizeId("p-duplicate"),
          prizeName: "覆盖",
          message: "覆盖",
        },
      });
      await new Promise((r) => setTimeout(r, 760));
      const completes = events.filter((e) => e.kind === "reveal_complete");
      expect(completes).toEqual([{ kind: "reveal_complete", prizeId }]);
      expect(imgEl?.style.transform).toBe("scale(1.06)");
      runtime.destroy();
    }
  });

  it("supports all 5 Wave 21 ritual animPresets (lantern, musicbox, bottle, drum, crane) with strict parsing, draw animation, and live applySkin", async () => {
    const wave21Cases = [
      {
        animPreset: "lantern",
        activityId: "act-lantern-sky",
        propImage: "/assets/nano-banana/prop-sky-lantern.png",
        updatedPropImage: "/assets/nano-banana/prop-sky-lantern-gold.png",
        themePrimary: "#EA580C",
        accentColor: "#FDE047",
        nextPrimary: "#F97316",
        nextAccent: "#FEF08A",
        nextLabel: "金焰天灯祈福",
        expectedTransform: "scale(1.11) translateY(-16px) rotate(3deg)",
      },
      {
        animPreset: "musicbox",
        activityId: "act-music-box",
        propImage: "/assets/nano-banana/prop-music-box.png",
        updatedPropImage: "/assets/nano-banana/prop-music-box-gold.png",
        themePrimary: "#7C3AED",
        accentColor: "#FCD34D",
        nextPrimary: "#9333EA",
        nextAccent: "#FDE68A",
        nextLabel: "旋启梦幻八音盒",
        expectedTransform: "scale(1.09) rotate(24deg) translateY(-4px)",
      },
      {
        animPreset: "bottle",
        activityId: "act-bottle-drift",
        propImage: "/assets/nano-banana/prop-drift-bottle.png",
        updatedPropImage: "/assets/nano-banana/prop-drift-bottle-star.png",
        themePrimary: "#0EA5E9",
        accentColor: "#67E8F9",
        nextPrimary: "#0284C7",
        nextAccent: "#A5F3FC",
        nextLabel: "启封星海漂流瓶",
        expectedTransform: "scale(1.13) rotate(-14deg) translateY(-5px)",
      },
      {
        animPreset: "drum",
        activityId: "act-dragon-drum",
        propImage: "/assets/nano-banana/prop-dragon-drum.png",
        updatedPropImage: "/assets/nano-banana/prop-dragon-drum-gold.png",
        themePrimary: "#DC2626",
        accentColor: "#FACC15",
        nextPrimary: "#B91C1C",
        nextAccent: "#FDE047",
        nextLabel: "击响祥龙战鼓",
        expectedTransform: "scale(1.17) translateY(5px) rotate(-3deg)",
      },
      {
        animPreset: "crane",
        activityId: "act-origami-crane",
        propImage: "/assets/nano-banana/prop-origami-crane.png",
        updatedPropImage: "/assets/nano-banana/prop-origami-crane-foil.png",
        themePrimary: "#EC4899",
        accentColor: "#FEF08A",
        nextPrimary: "#DB2777",
        nextAccent: "#FDE047",
        nextLabel: "展翅金箔千纸鹤",
        expectedTransform: "scale(1.14) translateY(-12px) rotate(-6deg)",
      },
    ] as const;

    const findDescendant = (
      node: FakeEl,
      pred: (el: FakeEl) => boolean,
    ): FakeEl | undefined => {
      if (pred(node)) return node;
      for (const ch of node.children) {
        const hit = findDescendant(ch, pred);
        if (hit) return hit;
      }
      return undefined;
    };

    expect(
      propTapLotteryEngineParamsSchema.safeParse({
        animPreset: "lantern",
        unexpectedExtra: true,
      }).success,
    ).toBe(false);

    await Promise.all(
      wave21Cases.map(async (item) => {
        expect(
          propTapLotteryEngineParamsSchema.parse({
            animPreset: item.animPreset,
            revealDurationMs: 700,
          }),
        ).toEqual({ animPreset: item.animPreset, revealDurationMs: 700 });

        const { container, attrs, cssProps } = createFakeDomContainer();
        const events: GameEvent[] = [];
        const snapshot = ActivitySnapshotSchema.parse({
          activityId: item.activityId,
          engineId: "prop-tap-lottery",
          title: `Wave21 ${item.animPreset}`,
          status: "active",
          startsAt: "2026-01-01T00:00:00+08:00",
          endsAt: "2028-12-31T23:59:59+08:00",
          skin: {
            themePrimary: item.themePrimary,
            accentColor: item.accentColor,
            themeBgTop: "#1E1B4B",
            themeBgBottom: "#070B1E",
            centerButtonText: "立即抽奖",
            propImage: item.propImage,
          },
          rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
          share: {
            title: `Wave21 ${item.animPreset}`,
            description: "说明",
            imageUrl: "/assets/saas/cover-lantern-sky.jpg",
          },
          prizes: [
            {
              prizeId: "p-1",
              kind: "none",
              name: "再试一次",
              imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
              weight: 100,
            },
          ],
          engineParams: { animPreset: item.animPreset, revealDurationMs: 700 },
        });

        const runtime = await propTapLotteryModule.mount({
          container,
          snapshot,
          hostEnv: "browser",
          muted: true,
          emit: (e) => events.push(e),
        });

        expect(attrs.get("data-anim-preset")).toBe(item.animPreset);
        expect(cssProps.get("--h5-theme-primary")).toBe(item.themePrimary);

        const rootEl = container as unknown as FakeEl;
        const imgEl = findDescendant(rootEl, (el) => el.tagName === "IMG");
        expect(imgEl?.src).toBe(item.propImage);

        runtime.applySkin({
          themePrimary: item.nextPrimary,
          accentColor: item.nextAccent,
          centerButtonText: item.nextLabel,
          propImage: item.updatedPropImage,
        });
        expect(cssProps.get("--h5-theme-primary")).toBe(item.nextPrimary);
        expect(cssProps.get("--h5-accent-color")).toBe(item.nextAccent);
        expect(attrs.get("data-skin-primary")).toBe(item.nextPrimary);
        expect(attrs.get("aria-label")).toBe(item.nextLabel);
        expect(imgEl?.src).toBe(item.updatedPropImage);

        runtime.start();
        expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

        const prizeId = parsePrizeId("p-1");
        runtime.dispatch({
          kind: "reveal_draw",
          prizeId,
          outcome: {
            kind: "miss",
            prizeId,
            prizeName: "再试一次",
            message: "下次好运",
          },
        });
        expect(imgEl?.style.transform).toBe(item.expectedTransform);

        await new Promise((r) => setTimeout(r, 760));
        const completes = events.filter((e) => e.kind === "reveal_complete");
        expect(completes).toEqual([{ kind: "reveal_complete", prizeId }]);
        expect(imgEl?.style.transform).toBe("scale(1.06)");

        runtime.destroy();
      }),
    );
  });

  it("supports all 5 Wave 25 bespoke animPresets (amber, perfume, kite, river, jade) with keyframes, FX accents, live applySkin, and draw completion", async () => {
    const wave25Cases = [
      {
        animPreset: "amber",
        activityId: "act-amber-fossil",
        propImage: "/assets/nano-banana/prop-amber-fossil.png",
        updatedPropImage: "/assets/nano-banana/prop-amber-fossil.png",
        themePrimary: "#D97706",
        accentColor: "#FDE047",
        themeBgTop: "#78350F",
        themeBgBottom: "#271205",
        nextPrimary: "#B45309",
        nextAccent: "#FEF08A",
        nextLabel: "金珀裂光开宝",
        expectedTransform: "scale(1.15) rotate(-5deg) translateY(-4px)",
        expectedImgAnim: "ptl-amber-shatter",
        expectedAuraAnim: "ptl-amber-fissure",
        expectedParticleAnim: "ptl-amber-shard",
      },
      {
        animPreset: "perfume",
        activityId: "act-perfume-mist",
        propImage: "/assets/nano-banana/prop-perfume-bottle.png",
        updatedPropImage: "/assets/nano-banana/prop-perfume-bottle.png",
        themePrimary: "#9333EA",
        accentColor: "#F9A8D4",
        themeBgTop: "#3B0764",
        themeBgBottom: "#140426",
        nextPrimary: "#7E22CE",
        nextAccent: "#FBCFE8",
        nextLabel: "星夜雾化开瓶",
        expectedTransform: "scale(1.12) translateY(5px) rotate(-4deg)",
        expectedImgAnim: "ptl-perfume-press",
        expectedAuraAnim: "ptl-perfume-plume",
        expectedParticleAnim: "ptl-perfume-mist",
      },
      {
        animPreset: "kite",
        activityId: "act-kite-fly",
        propImage: "/assets/nano-banana/prop-spring-kite.png",
        updatedPropImage: "/assets/nano-banana/prop-spring-kite.png",
        themePrimary: "#E11D48",
        accentColor: "#FDE047",
        themeBgTop: "#0284C7",
        themeBgBottom: "#082F49",
        nextPrimary: "#BE123C",
        nextAccent: "#FEF08A",
        nextLabel: "乘风纸鸢祈福",
        expectedTransform: "scale(1.13) translateY(-18px) rotate(9deg)",
        expectedImgAnim: "ptl-kite-soar",
        expectedAuraAnim: "ptl-kite-breeze",
        expectedParticleAnim: "ptl-kite-ribbon",
      },
      {
        animPreset: "river",
        activityId: "act-river-lantern",
        propImage: "/assets/nano-banana/prop-river-lantern.png",
        updatedPropImage: "/assets/nano-banana/prop-river-lantern.png",
        themePrimary: "#EC4899",
        accentColor: "#FDE047",
        themeBgTop: "#0F766E",
        themeBgBottom: "#042F2E",
        nextPrimary: "#DB2777",
        nextAccent: "#FEF08A",
        nextLabel: "莲灯随波许愿",
        expectedTransform: "scale(1.11) translateY(-8px) rotate(-3deg)",
        expectedImgAnim: "ptl-river-bob",
        expectedAuraAnim: "ptl-river-ripple",
        expectedParticleAnim: "ptl-river-candle",
      },
      {
        animPreset: "jade",
        activityId: "act-jade-pendant",
        propImage: "/assets/nano-banana/prop-jade-pendant.png",
        updatedPropImage: "/assets/nano-banana/prop-jade-pendant.png",
        themePrimary: "#059669",
        accentColor: "#FACC15",
        themeBgTop: "#064E3B",
        themeBgBottom: "#022C22",
        nextPrimary: "#047857",
        nextAccent: "#FDE047",
        nextLabel: "翠玉流光开福",
        expectedTransform: "scale(1.14) rotate(18deg) translateY(-6px)",
        expectedImgAnim: "ptl-jade-spin",
        expectedAuraAnim: "ptl-jade-aura",
        expectedParticleAnim: "ptl-jade-spark",
      },
    ] as const;

    const findDescendant = (
      node: FakeEl,
      pred: (el: FakeEl) => boolean,
    ): FakeEl | undefined => {
      if (pred(node)) return node;
      for (const ch of node.children) {
        const hit = findDescendant(ch, pred);
        if (hit) return hit;
      }
      return undefined;
    };

    const collectDescendants = (
      node: FakeEl,
      pred: (el: FakeEl) => boolean,
      out: FakeEl[] = [],
    ): FakeEl[] => {
      if (pred(node)) out.push(node);
      for (const ch of node.children) {
        collectDescendants(ch, pred, out);
      }
      return out;
    };

    await Promise.all(
      wave25Cases.map(async (item) => {
        expect(
          propTapLotteryEngineParamsSchema.parse({
            animPreset: item.animPreset,
            revealDurationMs: 700,
          }),
        ).toEqual({ animPreset: item.animPreset, revealDurationMs: 700 });

        const { container, attrs, cssProps } = createFakeDomContainer();
        const events: GameEvent[] = [];
        const snapshot = ActivitySnapshotSchema.parse({
          activityId: item.activityId,
          engineId: "prop-tap-lottery",
          title: `Wave25 ${item.animPreset}`,
          status: "active",
          startsAt: "2026-01-01T00:00:00+08:00",
          endsAt: "2028-12-31T23:59:59+08:00",
          skin: {
            themePrimary: item.themePrimary,
            accentColor: item.accentColor,
            themeBgTop: item.themeBgTop,
            themeBgBottom: item.themeBgBottom,
            centerButtonText: "立即抽奖",
            propImage: item.propImage,
          },
          rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
          share: {
            title: `Wave25 ${item.animPreset}`,
            description: "说明",
            imageUrl: `/assets/saas/cover-${item.activityId.replace("act-", "")}.jpg`,
          },
          prizes: [
            {
              prizeId: "p-1",
              kind: "none",
              name: "再试一次",
              imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
              weight: 100,
            },
          ],
          engineParams: { animPreset: item.animPreset, revealDurationMs: 700 },
        });

        const runtime = await propTapLotteryModule.mount({
          container,
          snapshot,
          hostEnv: "browser",
          muted: true,
          emit: (e) => events.push(e),
        });

        expect(attrs.get("data-anim-preset")).toBe(item.animPreset);
        expect(cssProps.get("--h5-theme-primary")).toBe(item.themePrimary);
        expect(cssProps.get("--ptl-duration")).toBe("700ms");

        const rootEl = container as unknown as FakeEl;
        const styleEl = findDescendant(rootEl, (el) => el.tagName === "STYLE");
        expect(styleEl?.textContent).toContain(`@keyframes ${item.expectedImgAnim}`);
        expect(styleEl?.textContent).toContain(`@keyframes ${item.expectedAuraAnim}`);
        expect(styleEl?.textContent).toContain(`@keyframes ${item.expectedParticleAnim}`);

        const imgEl = findDescendant(rootEl, (el) => el.tagName === "IMG");
        const auraEl = findDescendant(
          rootEl,
          (el) => el.getAttribute("data-fx-ring") === item.animPreset,
        );
        const particles = collectDescendants(
          rootEl,
          (el) => el.getAttribute("data-fx-particle") !== null,
        );
        expect(imgEl?.src).toBe(item.propImage);
        expect(auraEl).toBeDefined();
        expect(particles.length).toBe(6);

        runtime.applySkin({
          themePrimary: item.nextPrimary,
          accentColor: item.nextAccent,
          themeBgTop: item.themeBgTop,
          themeBgBottom: item.themeBgBottom,
          centerButtonText: item.nextLabel,
          propImage: item.updatedPropImage,
        });
        expect(cssProps.get("--h5-theme-primary")).toBe(item.nextPrimary);
        expect(cssProps.get("--h5-accent-color")).toBe(item.nextAccent);
        expect(attrs.get("data-skin-primary")).toBe(item.nextPrimary);
        expect(attrs.get("aria-label")).toBe(item.nextLabel);
        expect(auraEl?.style.border).toContain(item.nextAccent);

        runtime.start();
        expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

        const prizeId = parsePrizeId("p-1");
        runtime.dispatch({
          kind: "reveal_draw",
          prizeId,
          outcome: {
            kind: "win",
            record: {
              recordId: parsePrizeRecordId(`rec-${item.animPreset}`),
              activityId: parseActivityId(item.activityId),
              participantId: parseParticipantId("u-wave25"),
              prizeId,
              prizeName: "头奖",
              prizeImageUrl: "/assets/nano-banana/prize-giftbox.jpg",
              wonAt: "2026-06-01T10:00:00+08:00",
              status: "issued",
              kind: "redeem_code",
              redeemCode: parseRedeemCode("CF-2525-8888"),
              instructions: "核销",
              expiresAt: "2028-12-31T23:59:59+08:00",
            },
          },
        });
        expect(imgEl?.style.transform).toBe(item.expectedTransform);
        expect(imgEl?.style.animation).toContain(item.expectedImgAnim);
        expect(auraEl?.style.animation).toContain(item.expectedAuraAnim);
        expect(particles.every((p) => p.style.animation.includes(item.expectedParticleAnim))).toBe(true);

        await new Promise((r) => setTimeout(r, 760));
        const completes = events.filter((e) => e.kind === "reveal_complete");
        expect(completes).toEqual([{ kind: "reveal_complete", prizeId }]);
        expect(imgEl?.style.transform).toBe("scale(1.06)");
        expect(imgEl?.style.animation).toBe("");

        runtime.destroy();
      }),
    );
  });
});
