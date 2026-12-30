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
import { diceBobingManifest } from "@h5-games/game-dice-bobing/manifest";
import { flipCardManifest } from "@h5-games/game-flip-card/manifest";
import { fortuneStickManifest } from "@h5-games/game-fortune-stick/manifest";
import { gashaponManifest } from "@h5-games/game-gashapon/manifest";
import { goldenEggManifest } from "@h5-games/game-golden-egg/manifest";
import { shakeGiftManifest } from "@h5-games/game-shake-gift/manifest";
import { slotMachineManifest } from "@h5-games/game-slot-machine/manifest";
import { whackMoleManifest } from "@h5-games/game-whack-mole/manifest";
import { createHostBridge } from "@h5-games/host-bridge";
import { createGameApiClient, type ActivityControllerHandle } from "@h5-games/shell";
import { resolveSkinPresetsForEngine } from "../src/components/SkinPreviewDrawer.js";
import { FallbackGamePage } from "../src/pages/GamePageHost.js";
import QuizPage from "../src/pages/quiz/index.js";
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
  it("provides dedicated valid presets for golden-egg, flip-card, and gashapon and empty list for unknown engines", () => {
    const cases = [
      { id: "golden-egg", manifest: goldenEggManifest },
      { id: "flip-card", manifest: flipCardManifest },
      { id: "gashapon", manifest: gashaponManifest },
      { id: "slot-machine", manifest: slotMachineManifest },
      { id: "shake-gift", manifest: shakeGiftManifest },
      { id: "fortune-stick", manifest: fortuneStickManifest },
      { id: "dice-bobing", manifest: diceBobingManifest },
      { id: "whack-mole", manifest: whackMoleManifest },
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

  it("hides the quiz runtime stage from keyboard and screen readers while ready cover is shown", () => {
    const css = readFileSync(
      path.resolve(process.cwd(), "src/pages/quiz/quiz.css"),
      "utf8",
    );
    const hiddenBlockMatch = css.match(/\.gp-quiz-runtime-hidden\s*\{[^}]*\}/);
    expect(hiddenBlockMatch?.[0]).toContain("visibility: hidden");

    const controller = makeReadyController("quiz-standard", "知识竞答", "score");
    const html = renderToStaticMarkup(
      createElement(QuizPage, {
        activityId: parseActivityId("act-knowledge-quiz"),
        controller,
      }),
    );
    expect(html).toContain('class="gp-quiz-runtime-wrap gp-quiz-runtime-hidden"');
    expect(html).toContain('aria-hidden="true"');

    const wmCss = readFileSync(
      path.resolve(process.cwd(), "src/pages/whack-mole/whack-mole.css"),
      "utf8",
    );
    const wmHiddenMatch = wmCss.match(/\.gp-wm-runtime-hidden\s*\{[^}]*\}/);
    expect(wmHiddenMatch?.[0]).toContain("visibility: hidden");

    const wmController = makeReadyController("whack-mole", "欢乐打地鼠", "score");
    const wmHtml = renderToStaticMarkup(
      createElement(WhackMolePage, {
        activityId: parseActivityId("act-whack-mole"),
        controller: wmController,
      }),
    );
    expect(wmHtml).toContain('class="gp-wm-runtime-wrap gp-wm-runtime-hidden"');
    expect(wmHtml).toContain('aria-hidden="true"');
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
});
