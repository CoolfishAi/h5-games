import { describe, expect, it } from "vitest";
import { ActivitySnapshotSchema } from "@h5-games/contract";
import {
  REGISTERED_GAME_PAGES,
  resolvePageEntry,
  type RegisteredGamePage,
} from "../src/pages/page-registry.js";

function makeActivity(input: {
  readonly activityId: string;
  readonly engineId: string;
  readonly engineParams?: Record<string, unknown>;
}) {
  return ActivitySnapshotSchema.parse({
    activityId: input.activityId,
    title: `Activity ${input.activityId}`,
    engineId: input.engineId,
    status: "active",
    startsAt: "2025-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { themePrimary: "#e11d48" },
    rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
    share: {
      title: "分享",
      description: "描述",
      imageUrl: "/assets/saas/cover-spring-wheel.jpg",
    },
    prizes: [
      {
        prizeId: "p-1",
        kind: "none",
        name: "谢谢参与",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: input.engineParams ?? {},
  });
}

const dummyLoader = async () => ({ default: () => null });

const MOCK_ENTRIES: readonly RegisteredGamePage[] = [
  {
    meta: {
      pageId: "wheel",
      activityIds: ["act-spring-wheel"],
      engineIds: ["wheel-lottery"],
    },
    load: dummyLoader,
  },
  {
    meta: {
      pageId: "redpacket-rain",
      activityIds: ["act-redpacket-rain"],
      engineIds: ["falling-catch"],
    },
    load: dummyLoader,
  },
  {
    meta: {
      pageId: "mooncake-rain",
      activityIds: ["act-midautumn-mooncake"],
      engineIds: [],
    },
    load: dummyLoader,
  },
  {
    meta: {
      pageId: "nine-grid",
      activityIds: ["act-nine-grid"],
      engineIds: ["grid-lottery"],
    },
    load: dummyLoader,
  },
  {
    meta: {
      pageId: "blindbox",
      activityIds: ["act-mystery-blindbox"],
      engineIds: [],
      match: (activity) =>
        activity.engineId === "grid-lottery" &&
        activity.engineParams["variant"] === "blind_box",
    },
    load: dummyLoader,
  },
];

describe("resolvePageEntry", () => {
  it("prioritizes exact activityId match over engineId fallback", () => {
    const matched = resolvePageEntry(MOCK_ENTRIES, {
      activityId: "act-midautumn-mooncake",
      engineId: "falling-catch",
    });
    expect(matched?.meta.pageId).toBe("mooncake-rain");
  });

  it("matches custom grid-lottery blind_box templates via predicate on both C-end and Workbench", () => {
    const customBlindbox = makeActivity({
      activityId: "act-custom-summer-box",
      engineId: "grid-lottery",
      engineParams: { variant: "blind_box" },
    });

    const matched = resolvePageEntry(MOCK_ENTRIES, {
      activityId: customBlindbox.activityId,
      activity: customBlindbox,
      engineId: customBlindbox.engineId,
    });
    expect(matched?.meta.pageId).toBe("blindbox");
  });

  it("resolves future custom templates via engineId fallback", () => {
    const customWheel = makeActivity({
      activityId: "act-summer-wheel",
      engineId: "wheel-lottery",
    });

    const matched = resolvePageEntry(MOCK_ENTRIES, {
      activityId: customWheel.activityId,
      activity: customWheel,
    });
    expect(matched?.meta.pageId).toBe("wheel");
  });

  it("returns null for unknown engines so GamePageHost falls back safely", () => {
    const unknown = makeActivity({
      activityId: "act-future-slot",
      engineId: "slot-machine",
    });

    const matched = resolvePageEntry(MOCK_ENTRIES, {
      activityId: unknown.activityId,
      activity: unknown,
    });
    expect(matched).toBeNull();
  });

  it("auto-discovers all 160 real Wave 1–28 game pages via Vite glob", () => {
    expect(REGISTERED_GAME_PAGES).toHaveLength(160);
    const expected: readonly [string, string][] = [
      ["act-spring-wheel", "wheel"],
      ["act-nine-grid", "nine-grid"],
      ["act-mystery-blindbox", "blindbox"],
      ["act-lucky-scratch", "scratch"],
      ["act-redpacket-rain", "redpacket-rain"],
      ["act-midautumn-mooncake", "mooncake-rain"],
      ["act-knowledge-quiz", "quiz"],
      ["act-golden-egg", "golden-egg"],
      ["act-flip-card", "flip-card"],
      ["act-gashapon", "gashapon"],
      ["act-slot-machine", "slot-machine"],
      ["act-shake-gift", "shake-gift"],
      ["act-fortune-stick", "fortune-stick"],
      ["act-dice-bobing", "dice-bobing"],
      ["act-whack-mole", "whack-mole"],
      ["act-money-count", "money-count"],
      ["act-claw-crane", "claw-crane"],
      ["act-piano-tiles", "piano-tiles"],
      ["act-merge-2048", "merge-2048"],
      ["act-match-three", "match-three"],
      ["act-pinball-drop", "pinball-drop"],
      ["act-ring-toss", "ring-toss"],
      ["act-fruit-slice", "fruit-slice"],
      ["act-basketball-shot", "basketball-shot"],
      ["act-archery-target", "archery-target"],
      ["act-jump-hop", "jump-hop"],
      ["act-memory-match", "memory-match"],
      ["act-sliding-puzzle", "sliding-puzzle"],
      ["act-link-match", "link-match"],
      ["act-spot-odd", "spot-odd"],
      ["act-redpacket-grab", "redpacket-grab"],
      ["act-treasure-chest", "treasure-chest"],
      ["act-dart-wheel", "dart-wheel"],
      ["act-gold-miner", "gold-miner"],
      ["act-fishing-joy", "fishing-joy"],
      ["act-wish-tree", "wish-tree"],
      ["act-lucky-card-pack", "lucky-card-pack"],
      ["act-penalty-kick", "penalty-kick"],
      ["act-balloon-pop", "balloon-pop"],
      ["act-knife-hit", "knife-hit"],
      ["act-lantern-riddle", "lantern-riddle"],
      ["act-brick-breaker", "brick-breaker"],
      ["act-lane-racer", "lane-racer"],
      ["act-tower-stack", "tower-stack"],
      ["act-space-shooter", "space-shooter"],
      ["act-idiom-chain", "idiom-chain"],
      ["act-number-sprint", "number-sprint"],
      ["act-color-stroop", "color-stroop"],
      ["act-math-blitz", "math-blitz"],
      ["act-lucky-guess", "lucky-guess"],
      ["act-firecracker-pop", "firecracker-pop"],
      ["act-koi-pond", "koi-pond"],
      ["act-candy-jar", "candy-jar"],
      ["act-tarot-oracle", "tarot-oracle"],
      ["act-magic-hat", "magic-hat"],
      ["act-safe-vault", "safe-vault"],
      ["act-pinata-bash", "pinata-bash"],
      ["act-tea-pour", "tea-pour"],
      ["act-flower-bloom", "flower-bloom"],
      ["act-lucky-envelope-wall", "lucky-envelope-wall"],
      ["act-bubble-shooter", "bubble-shooter"],
      ["act-flappy-bird", "flappy-bird"],
      ["act-bowling-strike", "bowling-strike"],
      ["act-golf-putt", "golf-putt"],
      ["act-hamster-run", "hamster-run"],
      ["act-snake-feast", "snake-feast"],
      ["act-duck-shoot", "duck-shoot"],
      ["act-ice-hockey", "ice-hockey"],
      ["act-sushi-conveyor", "sushi-conveyor"],
      ["act-rocket-dodge", "rocket-dodge"],
      ["act-simon-beats", "simon-beats"],
      ["act-cup-shuffle", "cup-shuffle"],
      ["act-stop-watch", "stop-watch"],
      ["act-word-scramble", "word-scramble"],
      ["act-emoji-equation", "emoji-equation"],
      ["act-water-sort", "water-sort"],
      ["act-mines-sweep", "mines-sweep"],
      ["act-tetris-drop", "tetris-drop"],
      ["act-trash-sort", "trash-sort"],
      ["act-flag-quiz", "flag-quiz"],
      ["act-fortune-cookie", "fortune-cookie"],
      ["act-capsule-vending", "capsule-vending"],
      ["act-pearl-oyster", "pearl-oyster"],
      ["act-vinyl-spin", "vinyl-spin"],
      ["act-snow-globe", "snow-globe"],
      ["act-billiards-shot", "billiards-shot"],
      ["act-skateboard-jump", "skateboard-jump"],
      ["act-pingpong-rally", "pingpong-rally"],
      ["act-melon-merge", "melon-merge"],
      ["act-baseball-homerun", "baseball-homerun"],
      ["act-burger-stack", "burger-stack"],
      ["act-coffee-latte", "coffee-latte"],
      ["act-pizza-slice", "pizza-slice"],
      ["act-rhythm-drum", "rhythm-drum"],
      ["act-cat-cafe", "cat-cafe"],
      ["act-sudoku-mini", "sudoku-mini"],
      ["act-nonogram-pic", "nonogram-pic"],
      ["act-maze-runner", "maze-runner"],
      ["act-pipe-connect", "pipe-connect"],
      ["act-color-flood", "color-flood"],
      ["act-gift-ribbon", "gift-ribbon"],
      ["act-zodiac-compass", "zodiac-compass"],
      ["act-lucky-pot", "lucky-pot"],
      ["act-wax-seal", "wax-seal"],
      ["act-crystal-prism", "crystal-prism"],
      ["act-ski-slalom", "ski-slalom"],
      ["act-surf-wave", "surf-wave"],
      ["act-badminton-smash", "badminton-smash"],
      ["act-frog-cross", "frog-cross"],
      ["act-cannon-blast", "cannon-blast"],
      ["act-icecream-scoop", "icecream-scoop"],
      ["act-cake-decor", "cake-decor"],
      ["act-popcorn-pop", "popcorn-pop"],
      ["act-luggage-pack", "luggage-pack"],
      ["act-dj-scratch", "dj-scratch"],
      ["act-lights-out", "lights-out"],
      ["act-reversi-blitz", "reversi-blitz"],
      ["act-tangram-fit", "tangram-fit"],
      ["act-word-link", "word-link"],
      ["act-chess-knight", "chess-knight"],
      ["act-lantern-sky", "lantern-sky"],
      ["act-music-box", "music-box"],
      ["act-bottle-drift", "bottle-drift"],
      ["act-dragon-drum", "dragon-drum"],
      ["act-origami-crane", "origami-crane"],
      ["act-coin-pusher", "coin-pusher"],
      ["act-slingshot-star", "slingshot-star"],
      ["act-curling-slide", "curling-slide"],
      ["act-boxing-punch", "boxing-punch"],
      ["act-drone-delivery", "drone-delivery"],
      ["act-boba-shake", "boba-shake"],
      ["act-ramen-chef", "ramen-chef"],
      ["act-flower-bouquet", "flower-bouquet"],
      ["act-claw-bbq", "claw-bbq"],
      ["act-guitar-hero", "guitar-hero"],
      ["act-hex-merge", "hex-merge"],
      ["act-park-escape", "park-escape"],
      ["act-laser-mirror", "laser-mirror"],
      ["act-mahjong-pair", "mahjong-pair"],
      ["act-gomoku-blitz", "gomoku-blitz"],
      ["act-amber-fossil", "amber-fossil"],
      ["act-perfume-mist", "perfume-mist"],
      ["act-kite-fly", "kite-fly"],
      ["act-river-lantern", "river-lantern"],
      ["act-jade-pendant", "jade-pendant"],
      ["act-marble-maze", "marble-maze"],
      ["act-domino-chain", "domino-chain"],
      ["act-tennis-rally", "tennis-rally"],
      ["act-kayak-rapids", "kayak-rapids"],
      ["act-trampoline-flip", "trampoline-flip"],
      ["act-dimsum-steam", "dimsum-steam"],
      ["act-taco-truck", "taco-truck"],
      ["act-pottery-wheel", "pottery-wheel"],
      ["act-cocktail-mix", "cocktail-mix"],
      ["act-violin-bow", "violin-bow"],
      ["act-xiangqi-endgame", "xiangqi-endgame"],
      ["act-bridges-hashi", "bridges-hashi"],
      ["act-sokoban-mini", "sokoban-mini"],
      ["act-tile-triple", "tile-triple"],
      ["act-go-capture", "go-capture"],
    ];
    for (const [activityId, pageId] of expected) {
      expect(
        resolvePageEntry(REGISTERED_GAME_PAGES, { activityId })?.meta.pageId,
      ).toBe(pageId);
    }
  });
});
