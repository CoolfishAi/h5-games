import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ActivityInitResponseSchema,
  ActivitySnapshotSchema,
  parseActivityId,
} from "@h5-games/contract";
import { archeryTargetManifest } from "@h5-games/game-archery-target/manifest";
import { basketballShotManifest } from "@h5-games/game-basketball-shot/manifest";
import { clawCraneManifest } from "@h5-games/game-claw-crane/manifest";
import { diceBobingManifest } from "@h5-games/game-dice-bobing/manifest";
import { flipCardManifest } from "@h5-games/game-flip-card/manifest";
import { fortuneStickManifest } from "@h5-games/game-fortune-stick/manifest";
import { fruitSliceManifest } from "@h5-games/game-fruit-slice/manifest";
import { gashaponManifest } from "@h5-games/game-gashapon/manifest";
import { goldenEggManifest } from "@h5-games/game-golden-egg/manifest";
import { jumpHopManifest } from "@h5-games/game-jump-hop/manifest";
import { linkMatchManifest } from "@h5-games/game-link-match/manifest";
import { matchThreeManifest } from "@h5-games/game-match-three/manifest";
import { memoryMatchManifest } from "@h5-games/game-memory-match/manifest";
import { merge2048Manifest } from "@h5-games/game-merge-2048/manifest";
import { moneyCountManifest } from "@h5-games/game-money-count/manifest";
import { pianoTilesManifest } from "@h5-games/game-piano-tiles/manifest";
import { pinballDropManifest } from "@h5-games/game-pinball-drop/manifest";
import { ringTossManifest } from "@h5-games/game-ring-toss/manifest";
import { shakeGiftManifest } from "@h5-games/game-shake-gift/manifest";
import { slidingPuzzleManifest } from "@h5-games/game-sliding-puzzle/manifest";
import { slotMachineManifest } from "@h5-games/game-slot-machine/manifest";
import { spotOddManifest } from "@h5-games/game-spot-odd/manifest";
import { whackMoleManifest } from "@h5-games/game-whack-mole/manifest";
import { createHostBridge } from "@h5-games/host-bridge";
import { createGameApiClient, type ActivityControllerHandle } from "@h5-games/shell";
import { resolveSkinPresetsForEngine } from "../src/components/SkinPreviewDrawer.js";
import { MarketingHome } from "../src/components/MarketingHome.js";
import { FallbackGamePage } from "../src/pages/GamePageHost.js";
import LinkMatchPage from "../src/pages/link-match/index.js";
import MatchThreePage from "../src/pages/match-three/index.js";
import MemoryMatchPage from "../src/pages/memory-match/index.js";
import Merge2048Page from "../src/pages/merge-2048/index.js";
import MoneyCountPage from "../src/pages/money-count/index.js";
import PianoTilesPage from "../src/pages/piano-tiles/index.js";
import QuizPage from "../src/pages/quiz/index.js";
import SlidingPuzzlePage from "../src/pages/sliding-puzzle/index.js";
import SpotOddPage from "../src/pages/spot-odd/index.js";
import WhackMolePage from "../src/pages/whack-mole/index.js";

function makeReadyController(
  engineId: string,
  title: string,
  gameMode: "lottery" | "score",
): ActivityControllerHandle {
  const activity = ActivitySnapshotSchema.parse({
    activityId: `act-test-${engineId}`,
    engineId,
    title,
    subtitle: "测试副标题",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { themePrimary: "#2563eb" },
    rules: {
      maxPlaysPerDay: 5,
      ...(gameMode === "score"
        ? { minScoreToDraw: 50, gameDurationSec: 30 }
        : {}),
      rulesText: ["规则"],
    },
    share: {
      title,
      description: "测试",
      imageUrl: "/assets/saas/cover-knowledge-quiz.jpg",
    },
    prizes: [
      {
        prizeId: "p1",
        kind: "none",
        name: "谢谢参与",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  });

  const init = ActivityInitResponseSchema.parse({
    activity,
    participant: {
      participantId: "guest_test",
      displayName: "测试玩家",
      hostEnv: "browser",
    },
    quota: {
      remainingPlaysToday: 5,
      maxPlaysPerDay: 5,
      totalPlaysUsed: 0,
    },
    prizeInventory: [],
    serverTime: "2026-06-01T10:00:00+08:00",
  });

  const shellData = {
    init,
    activity,
    quota: init.quota,
    prizeInventory: [],
    score: 0,
    combo: 0,
    remainingMs: 30_000,
    muted: false,
  };

  return {
    state: { kind: "ready", data: shellData },
    shellData,
    activeActivity: activity,
    activeModule: undefined,
    gameMode,
    muted: false,
    safeArea: { top: 0, bottom: 0, left: 0, right: 0 },
    hostBridge: createHostBridge(),
    api: createGameApiClient({ baseUrl: "", getHeaders: () => ({}) }),
    runtimeRef: { current: null },
    stageContainerRef: { current: null },
    attachStageContainer: () => {},
    kitTab: null,
    setKitTab: () => {},
    toastMessage: null,
    oauthRedirectUrl: null,
    reload: async () => {},
    toggleMute: () => {},
    startLotteryDraw: async () => {},
    startScoreGame: async () => {},
    postGameDraw: async () => {},
    submitLead: async () => {
      throw new Error("unused");
    },
    onLeadSubmitted: () => {},
    resetToReady: () => {},
    closeResultAndOpenPrizes: () => {},
  };
}

describe("review fix regressions", () => {
  it("provides dedicated valid presets for all 23 Wave 2–6 engines and empty list for unknown engines", () => {
    const cases = [
      { id: "golden-egg", manifest: goldenEggManifest },
      { id: "flip-card", manifest: flipCardManifest },
      { id: "gashapon", manifest: gashaponManifest },
      { id: "slot-machine", manifest: slotMachineManifest },
      { id: "shake-gift", manifest: shakeGiftManifest },
      { id: "fortune-stick", manifest: fortuneStickManifest },
      { id: "dice-bobing", manifest: diceBobingManifest },
      { id: "whack-mole", manifest: whackMoleManifest },
      { id: "money-count", manifest: moneyCountManifest },
      { id: "claw-crane", manifest: clawCraneManifest },
      { id: "piano-tiles", manifest: pianoTilesManifest },
      { id: "merge-2048", manifest: merge2048Manifest },
      { id: "match-three", manifest: matchThreeManifest },
      { id: "pinball-drop", manifest: pinballDropManifest },
      { id: "ring-toss", manifest: ringTossManifest },
      { id: "fruit-slice", manifest: fruitSliceManifest },
      { id: "basketball-shot", manifest: basketballShotManifest },
      { id: "archery-target", manifest: archeryTargetManifest },
      { id: "jump-hop", manifest: jumpHopManifest },
      { id: "memory-match", manifest: memoryMatchManifest },
      { id: "sliding-puzzle", manifest: slidingPuzzleManifest },
      { id: "link-match", manifest: linkMatchManifest },
      { id: "spot-odd", manifest: spotOddManifest },
    ] as const;

    for (const { id, manifest } of cases) {
      const presets = resolveSkinPresetsForEngine(id);
      expect(presets.length).toBeGreaterThanOrEqual(2);
      const declaredKeys = new Set(manifest.skinSlots.map((slot) => slot.key));
      for (const preset of presets) {
        for (const key of Object.keys(preset.skin)) {
          expect(declaredKeys.has(key)).toBe(true);
        }
      }
    }

    expect(resolveSkinPresetsForEngine("unknown-future-engine")).toEqual([]);
    expect(resolveSkinPresetsForEngine(undefined)).toEqual([]);
  });

  it("hides DOM score runtime stages from keyboard and screen readers while ready cover is shown", () => {
    const domScorePages = [
      {
        cssPath: "src/pages/quiz/quiz.css",
        hiddenSelector: /\.gp-quiz-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-quiz-runtime-wrap gp-quiz-runtime-hidden"',
        Component: QuizPage,
        activityId: "act-knowledge-quiz",
        engineId: "quiz-standard",
        title: "知识竞答",
      },
      {
        cssPath: "src/pages/whack-mole/whack-mole.css",
        hiddenSelector: /\.gp-wm-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-wm-runtime-wrap gp-wm-runtime-hidden"',
        Component: WhackMolePage,
        activityId: "act-whack-mole",
        engineId: "whack-mole",
        title: "欢乐打地鼠",
      },
      {
        cssPath: "src/pages/money-count/money-count.css",
        hiddenSelector: /\.gp-mc-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-mc-runtime-wrap gp-mc-runtime-hidden"',
        Component: MoneyCountPage,
        activityId: "act-money-count",
        engineId: "money-count",
        title: "手速数钱",
      },
      {
        cssPath: "src/pages/piano-tiles/piano-tiles.css",
        hiddenSelector: /\.gp-pt-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-pt-runtime-wrap gp-pt-runtime-hidden"',
        Component: PianoTilesPage,
        activityId: "act-piano-tiles",
        engineId: "piano-tiles",
        title: "别踩白块儿",
      },
      {
        cssPath: "src/pages/merge-2048/merge-2048.css",
        hiddenSelector: /\.gp-m2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-m2-runtime-wrap gp-m2-runtime-hidden"',
        Component: Merge2048Page,
        activityId: "act-merge-2048",
        engineId: "merge-2048",
        title: "2048 合成挑战",
      },
      {
        cssPath: "src/pages/match-three/match-three.css",
        hiddenSelector: /\.gp-m3-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-m3-runtime-wrap gp-m3-runtime-hidden"',
        Component: MatchThreePage,
        activityId: "act-match-three",
        engineId: "match-three",
        title: "疯狂消消乐",
      },
      {
        cssPath: "src/pages/memory-match/memory-match.css",
        hiddenSelector: /\.gp-mm-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-mm-runtime-wrap gp-mm-runtime-hidden"',
        Component: MemoryMatchPage,
        activityId: "act-memory-match",
        engineId: "memory-match",
        title: "记忆翻翻乐",
      },
      {
        cssPath: "src/pages/sliding-puzzle/sliding-puzzle.css",
        hiddenSelector: /\.gp-sp-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-sp-runtime-wrap gp-sp-runtime-hidden"',
        Component: SlidingPuzzlePage,
        activityId: "act-sliding-puzzle",
        engineId: "sliding-puzzle",
        title: "嘉年华拼图乐",
      },
      {
        cssPath: "src/pages/link-match/link-match.css",
        hiddenSelector: /\.gp-lm-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-lm-runtime-wrap gp-lm-runtime-hidden"',
        Component: LinkMatchPage,
        activityId: "act-link-match",
        engineId: "link-match",
        title: "萌宠连连看",
      },
      {
        cssPath: "src/pages/spot-odd/spot-odd.css",
        hiddenSelector: /\.gp-so-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-so-runtime-wrap gp-so-runtime-hidden"',
        Component: SpotOddPage,
        activityId: "act-spot-odd",
        engineId: "spot-odd",
        title: "火眼金睛找不同",
      },
    ] as const;

    for (const entry of domScorePages) {
      const css = readFileSync(path.resolve(process.cwd(), entry.cssPath), "utf8");
      const hiddenBlockMatch = css.match(entry.hiddenSelector);
      expect(hiddenBlockMatch?.[0]).toContain("visibility: hidden");

      const controller = makeReadyController(entry.engineId, entry.title, "score");
      const html = renderToStaticMarkup(
        createElement(entry.Component, {
          activityId: parseActivityId(entry.activityId),
          controller,
        }),
      );
      expect(html).toContain(entry.expectedClass);
      expect(html).toContain('aria-hidden="true"');
    }
  });

  it("renders my-prizes-btn and leaderboard-btn on FallbackGamePage for unknown score-mode engines", () => {
    const controller = makeReadyController("custom-score-engine", "自定义计分赛", "score");
    const html = renderToStaticMarkup(
      createElement(FallbackGamePage, {
        activityId: parseActivityId("act-custom-score"),
        controller,
      }),
    );
    expect(html).toContain('data-testid="score-start-btn"');
    expect(html).toContain('data-testid="my-prizes-btn"');
    expect(html).toContain('data-testid="leaderboard-btn"');
  });

  it("renders dynamic 28-engine copy on MarketingHome without stale 5-engine text", () => {
    const html = renderToStaticMarkup(
      createElement(MarketingHome, {
        activities: [],
        onNavigate: () => {},
        onSelectActivity: () => {},
      }),
    );
    expect(html).toContain("28 大自研互动游戏引擎");
    expect(html).toContain("28 大引擎即选即用");
    expect(html).not.toContain("5 大引擎");
  });
});
