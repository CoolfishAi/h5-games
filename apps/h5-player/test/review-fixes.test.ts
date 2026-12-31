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
import { balloonPopManifest } from "@h5-games/game-balloon-pop/manifest";
import { basketballShotManifest } from "@h5-games/game-basketball-shot/manifest";
import { brickBreakerManifest } from "@h5-games/game-brick-breaker/manifest";
import { clawCraneManifest } from "@h5-games/game-claw-crane/manifest";
import { colorStroopManifest } from "@h5-games/game-color-stroop/manifest";
import { dartWheelManifest } from "@h5-games/game-dart-wheel/manifest";
import { diceBobingManifest } from "@h5-games/game-dice-bobing/manifest";
import { fishingJoyManifest } from "@h5-games/game-fishing-joy/manifest";
import { flipCardManifest } from "@h5-games/game-flip-card/manifest";
import { fortuneStickManifest } from "@h5-games/game-fortune-stick/manifest";
import { fruitSliceManifest } from "@h5-games/game-fruit-slice/manifest";
import { gashaponManifest } from "@h5-games/game-gashapon/manifest";
import { goldMinerManifest } from "@h5-games/game-gold-miner/manifest";
import { goldenEggManifest } from "@h5-games/game-golden-egg/manifest";
import { idiomChainManifest } from "@h5-games/game-idiom-chain/manifest";
import { jumpHopManifest } from "@h5-games/game-jump-hop/manifest";
import { knifeHitManifest } from "@h5-games/game-knife-hit/manifest";
import { laneRacerManifest } from "@h5-games/game-lane-racer/manifest";
import { lanternRiddleManifest } from "@h5-games/game-lantern-riddle/manifest";
import { linkMatchManifest } from "@h5-games/game-link-match/manifest";
import { luckyCardPackManifest } from "@h5-games/game-lucky-card-pack/manifest";
import { luckyGuessManifest } from "@h5-games/game-lucky-guess/manifest";
import { matchThreeManifest } from "@h5-games/game-match-three/manifest";
import { mathBlitzManifest } from "@h5-games/game-math-blitz/manifest";
import { memoryMatchManifest } from "@h5-games/game-memory-match/manifest";
import { merge2048Manifest } from "@h5-games/game-merge-2048/manifest";
import { moneyCountManifest } from "@h5-games/game-money-count/manifest";
import { numberSprintManifest } from "@h5-games/game-number-sprint/manifest";
import { penaltyKickManifest } from "@h5-games/game-penalty-kick/manifest";
import { pianoTilesManifest } from "@h5-games/game-piano-tiles/manifest";
import { pinballDropManifest } from "@h5-games/game-pinball-drop/manifest";
import { redpacketGrabManifest } from "@h5-games/game-redpacket-grab/manifest";
import { ringTossManifest } from "@h5-games/game-ring-toss/manifest";
import { shakeGiftManifest } from "@h5-games/game-shake-gift/manifest";
import { slidingPuzzleManifest } from "@h5-games/game-sliding-puzzle/manifest";
import { slotMachineManifest } from "@h5-games/game-slot-machine/manifest";
import { spaceShooterManifest } from "@h5-games/game-space-shooter/manifest";
import { spotOddManifest } from "@h5-games/game-spot-odd/manifest";
import { towerStackManifest } from "@h5-games/game-tower-stack/manifest";
import { treasureChestManifest } from "@h5-games/game-treasure-chest/manifest";
import { whackMoleManifest } from "@h5-games/game-whack-mole/manifest";
import { wishTreeManifest } from "@h5-games/game-wish-tree/manifest";
import { baseballHomerunManifest } from "@h5-games/game-baseball-homerun/manifest";
import { billiardsShotManifest } from "@h5-games/game-billiards-shot/manifest";
import { burgerStackManifest } from "@h5-games/game-burger-stack/manifest";
import { capsuleVendingManifest } from "@h5-games/game-capsule-vending/manifest";
import { catCafeManifest } from "@h5-games/game-cat-cafe/manifest";
import { coffeeLatteManifest } from "@h5-games/game-coffee-latte/manifest";
import { colorFloodManifest } from "@h5-games/game-color-flood/manifest";
import { mazeRunnerManifest } from "@h5-games/game-maze-runner/manifest";
import { melonMergeManifest } from "@h5-games/game-melon-merge/manifest";
import { nonogramPicManifest } from "@h5-games/game-nonogram-pic/manifest";
import { pingpongRallyManifest } from "@h5-games/game-pingpong-rally/manifest";
import { pipeConnectManifest } from "@h5-games/game-pipe-connect/manifest";
import { pizzaSliceManifest } from "@h5-games/game-pizza-slice/manifest";
import { propTapLotteryManifest } from "@h5-games/game-prop-tap-lottery/manifest";
import { rhythmDrumManifest } from "@h5-games/game-rhythm-drum/manifest";
import { skateboardJumpManifest } from "@h5-games/game-skateboard-jump/manifest";
import { sudokuMiniManifest } from "@h5-games/game-sudoku-mini/manifest";
import { badmintonSmashManifest } from "@h5-games/game-badminton-smash/manifest";
import { cakeDecorManifest } from "@h5-games/game-cake-decor/manifest";
import { cannonBlastManifest } from "@h5-games/game-cannon-blast/manifest";
import { chessKnightManifest } from "@h5-games/game-chess-knight/manifest";
import { djScratchManifest } from "@h5-games/game-dj-scratch/manifest";
import { frogCrossManifest } from "@h5-games/game-frog-cross/manifest";
import { icecreamScoopManifest } from "@h5-games/game-icecream-scoop/manifest";
import { lightsOutManifest } from "@h5-games/game-lights-out/manifest";
import { luggagePackManifest } from "@h5-games/game-luggage-pack/manifest";
import { popcornPopManifest } from "@h5-games/game-popcorn-pop/manifest";
import { reversiBlitzManifest } from "@h5-games/game-reversi-blitz/manifest";
import { skiSlalomManifest } from "@h5-games/game-ski-slalom/manifest";
import { surfWaveManifest } from "@h5-games/game-surf-wave/manifest";
import { tangramFitManifest } from "@h5-games/game-tangram-fit/manifest";
import { wordLinkManifest } from "@h5-games/game-word-link/manifest";
import { bobaShakeManifest } from "@h5-games/game-boba-shake/manifest";
import { boxingPunchManifest } from "@h5-games/game-boxing-punch/manifest";
import { clawBbqManifest } from "@h5-games/game-claw-bbq/manifest";
import { coinPusherManifest } from "@h5-games/game-coin-pusher/manifest";
import { curlingSlideManifest } from "@h5-games/game-curling-slide/manifest";
import { droneDeliveryManifest } from "@h5-games/game-drone-delivery/manifest";
import { flowerBouquetManifest } from "@h5-games/game-flower-bouquet/manifest";
import { gomokuBlitzManifest } from "@h5-games/game-gomoku-blitz/manifest";
import { guitarHeroManifest } from "@h5-games/game-guitar-hero/manifest";
import { hexMergeManifest } from "@h5-games/game-hex-merge/manifest";
import { laserMirrorManifest } from "@h5-games/game-laser-mirror/manifest";
import { mahjongPairManifest } from "@h5-games/game-mahjong-pair/manifest";
import { parkEscapeManifest } from "@h5-games/game-park-escape/manifest";
import { ramenChefManifest } from "@h5-games/game-ramen-chef/manifest";
import { slingshotStarManifest } from "@h5-games/game-slingshot-star/manifest";
import { createHostBridge } from "@h5-games/host-bridge";
import { createGameApiClient, type ActivityControllerHandle } from "@h5-games/shell";
import {
  buildResetSkinValues,
  resolveSkinPresetsForEngine,
} from "../src/components/SkinPreviewDrawer.js";
import { MarketingHome } from "../src/components/MarketingHome.js";
import { FallbackGamePage } from "../src/pages/GamePageHost.js";
import ColorStroopPage from "../src/pages/color-stroop/index.js";
import IdiomChainPage from "../src/pages/idiom-chain/index.js";
import LinkMatchPage from "../src/pages/link-match/index.js";
import LuckyGuessPage from "../src/pages/lucky-guess/index.js";
import MatchThreePage from "../src/pages/match-three/index.js";
import MathBlitzPage from "../src/pages/math-blitz/index.js";
import MemoryMatchPage from "../src/pages/memory-match/index.js";
import Merge2048Page from "../src/pages/merge-2048/index.js";
import MoneyCountPage from "../src/pages/money-count/index.js";
import NumberSprintPage from "../src/pages/number-sprint/index.js";
import PianoTilesPage from "../src/pages/piano-tiles/index.js";
import QuizPage from "../src/pages/quiz/index.js";
import SlidingPuzzlePage from "../src/pages/sliding-puzzle/index.js";
import SpotOddPage from "../src/pages/spot-odd/index.js";
import WhackMolePage from "../src/pages/whack-mole/index.js";
import CoffeeLattePage from "../src/pages/coffee-latte/index.js";
import CatCafePage from "../src/pages/cat-cafe/index.js";
import SudokuMiniPage from "../src/pages/sudoku-mini/index.js";
import NonogramPicPage from "../src/pages/nonogram-pic/index.js";
import MazeRunnerPage from "../src/pages/maze-runner/index.js";
import PipeConnectPage from "../src/pages/pipe-connect/index.js";
import ColorFloodPage from "../src/pages/color-flood/index.js";
import CakeDecorPage from "../src/pages/cake-decor/index.js";
import ChessKnightPage from "../src/pages/chess-knight/index.js";
import LightsOutPage from "../src/pages/lights-out/index.js";
import LuggagePackPage from "../src/pages/luggage-pack/index.js";
import ReversiBlitzPage from "../src/pages/reversi-blitz/index.js";
import TangramFitPage from "../src/pages/tangram-fit/index.js";
import WordLinkPage from "../src/pages/word-link/index.js";
import BobaShakePage from "../src/pages/boba-shake/index.js";
import RamenChefPage from "../src/pages/ramen-chef/index.js";
import FlowerBouquetPage from "../src/pages/flower-bouquet/index.js";
import HexMergePage from "../src/pages/hex-merge/index.js";
import ParkEscapePage from "../src/pages/park-escape/index.js";
import LaserMirrorPage from "../src/pages/laser-mirror/index.js";
import MahjongPairPage from "../src/pages/mahjong-pair/index.js";
import GomokuBlitzPage from "../src/pages/gomoku-blitz/index.js";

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
  it("provides dedicated valid presets for all 43 Wave 2–10 engines and empty list for unknown engines", () => {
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
      { id: "redpacket-grab", manifest: redpacketGrabManifest },
      { id: "treasure-chest", manifest: treasureChestManifest },
      { id: "dart-wheel", manifest: dartWheelManifest },
      { id: "gold-miner", manifest: goldMinerManifest },
      { id: "fishing-joy", manifest: fishingJoyManifest },
      { id: "wish-tree", manifest: wishTreeManifest },
      { id: "lucky-card-pack", manifest: luckyCardPackManifest },
      { id: "penalty-kick", manifest: penaltyKickManifest },
      { id: "balloon-pop", manifest: balloonPopManifest },
      { id: "knife-hit", manifest: knifeHitManifest },
      { id: "lantern-riddle", manifest: lanternRiddleManifest },
      { id: "brick-breaker", manifest: brickBreakerManifest },
      { id: "lane-racer", manifest: laneRacerManifest },
      { id: "tower-stack", manifest: towerStackManifest },
      { id: "space-shooter", manifest: spaceShooterManifest },
      { id: "idiom-chain", manifest: idiomChainManifest },
      { id: "number-sprint", manifest: numberSprintManifest },
      { id: "color-stroop", manifest: colorStroopManifest },
      { id: "math-blitz", manifest: mathBlitzManifest },
      { id: "lucky-guess", manifest: luckyGuessManifest },
      { id: "fortune-cookie", manifest: propTapLotteryManifest },
      { id: "capsule-vending", manifest: capsuleVendingManifest },
      { id: "pearl-oyster", manifest: propTapLotteryManifest },
      { id: "vinyl-spin", manifest: propTapLotteryManifest },
      { id: "snow-globe", manifest: propTapLotteryManifest },
      { id: "billiards-shot", manifest: billiardsShotManifest },
      { id: "skateboard-jump", manifest: skateboardJumpManifest },
      { id: "pingpong-rally", manifest: pingpongRallyManifest },
      { id: "melon-merge", manifest: melonMergeManifest },
      { id: "baseball-homerun", manifest: baseballHomerunManifest },
      { id: "burger-stack", manifest: burgerStackManifest },
      { id: "coffee-latte", manifest: coffeeLatteManifest },
      { id: "pizza-slice", manifest: pizzaSliceManifest },
      { id: "rhythm-drum", manifest: rhythmDrumManifest },
      { id: "cat-cafe", manifest: catCafeManifest },
      { id: "sudoku-mini", manifest: sudokuMiniManifest },
      { id: "nonogram-pic", manifest: nonogramPicManifest },
      { id: "maze-runner", manifest: mazeRunnerManifest },
      { id: "pipe-connect", manifest: pipeConnectManifest },
      { id: "color-flood", manifest: colorFloodManifest },
      { id: "gift-ribbon", manifest: propTapLotteryManifest },
      { id: "zodiac-compass", manifest: propTapLotteryManifest },
      { id: "lucky-pot", manifest: propTapLotteryManifest },
      { id: "wax-seal", manifest: propTapLotteryManifest },
      { id: "crystal-prism", manifest: propTapLotteryManifest },
      { id: "ski-slalom", manifest: skiSlalomManifest },
      { id: "surf-wave", manifest: surfWaveManifest },
      { id: "badminton-smash", manifest: badmintonSmashManifest },
      { id: "frog-cross", manifest: frogCrossManifest },
      { id: "cannon-blast", manifest: cannonBlastManifest },
      { id: "icecream-scoop", manifest: icecreamScoopManifest },
      { id: "cake-decor", manifest: cakeDecorManifest },
      { id: "popcorn-pop", manifest: popcornPopManifest },
      { id: "luggage-pack", manifest: luggagePackManifest },
      { id: "dj-scratch", manifest: djScratchManifest },
      { id: "lights-out", manifest: lightsOutManifest },
      { id: "reversi-blitz", manifest: reversiBlitzManifest },
      { id: "tangram-fit", manifest: tangramFitManifest },
      { id: "word-link", manifest: wordLinkManifest },
      { id: "chess-knight", manifest: chessKnightManifest },
      { id: "lantern-sky", manifest: propTapLotteryManifest },
      { id: "music-box", manifest: propTapLotteryManifest },
      { id: "bottle-drift", manifest: propTapLotteryManifest },
      { id: "dragon-drum", manifest: propTapLotteryManifest },
      { id: "origami-crane", manifest: propTapLotteryManifest },
      { id: "coin-pusher", manifest: coinPusherManifest },
      { id: "slingshot-star", manifest: slingshotStarManifest },
      { id: "curling-slide", manifest: curlingSlideManifest },
      { id: "boxing-punch", manifest: boxingPunchManifest },
      { id: "drone-delivery", manifest: droneDeliveryManifest },
      { id: "boba-shake", manifest: bobaShakeManifest },
      { id: "ramen-chef", manifest: ramenChefManifest },
      { id: "flower-bouquet", manifest: flowerBouquetManifest },
      { id: "claw-bbq", manifest: clawBbqManifest },
      { id: "guitar-hero", manifest: guitarHeroManifest },
      { id: "hex-merge", manifest: hexMergeManifest },
      { id: "park-escape", manifest: parkEscapeManifest },
      { id: "laser-mirror", manifest: laserMirrorManifest },
      { id: "mahjong-pair", manifest: mahjongPairManifest },
      { id: "gomoku-blitz", manifest: gomokuBlitzManifest },
    ] as const;

    for (const { id, manifest } of cases) {
      const presets =
        manifest.engineId === "prop-tap-lottery"
          ? resolveSkinPresetsForEngine(manifest.engineId, `act-${id}`)
          : resolveSkinPresetsForEngine(id);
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
      {
        cssPath: "src/pages/idiom-chain/idiom-chain.css",
        hiddenSelector: /\.gp-ic-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-ic-runtime-wrap gp-ic-runtime-hidden"',
        Component: IdiomChainPage,
        activityId: "act-idiom-chain",
        engineId: "idiom-chain",
        title: "国潮成语填字",
      },
      {
        cssPath: "src/pages/number-sprint/number-sprint.css",
        hiddenSelector: /\.gp-ns-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-ns-runtime-wrap gp-ns-runtime-hidden"',
        Component: NumberSprintPage,
        activityId: "act-number-sprint",
        engineId: "number-sprint",
        title: "舒尔特极速排数",
      },
      {
        cssPath: "src/pages/color-stroop/color-stroop.css",
        hiddenSelector: /\.gp-cs-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-cs-runtime-wrap gp-cs-runtime-hidden"',
        Component: ColorStroopPage,
        activityId: "act-color-stroop",
        engineId: "color-stroop",
        title: "颜色大作战",
      },
      {
        cssPath: "src/pages/math-blitz/math-blitz.css",
        hiddenSelector: /\.gp-mb-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-mb-runtime-wrap gp-mb-runtime-hidden"',
        Component: MathBlitzPage,
        activityId: "act-math-blitz",
        engineId: "math-blitz",
        title: "极速口算王",
      },
      {
        cssPath: "src/pages/lucky-guess/lucky-guess.css",
        hiddenSelector: /\.gp-lg-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-lg-runtime-wrap gp-lg-runtime-hidden"',
        Component: LuckyGuessPage,
        activityId: "act-lucky-guess",
        engineId: "lucky-guess",
        title: "趣味猜大小",
      },
      {
        cssPath: "src/pages/coffee-latte/coffee-latte.css",
        hiddenSelector: /\.gp-cl2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-cl2-runtime-wrap gp-cl2-runtime-hidden"',
        Component: CoffeeLattePage,
        activityId: "act-coffee-latte",
        engineId: "coffee-latte",
        title: "咖啡拉花大师",
      },
      {
        cssPath: "src/pages/cat-cafe/cat-cafe.css",
        hiddenSelector: /\.gp-cc2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-cc2-runtime-wrap gp-cc2-runtime-hidden"',
        Component: CatCafePage,
        activityId: "act-cat-cafe",
        engineId: "cat-cafe",
        title: "喵星甜品屋",
      },
      {
        cssPath: "src/pages/sudoku-mini/sudoku-mini.css",
        hiddenSelector: /\.gp-su2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-su2-runtime-wrap gp-su2-runtime-hidden"',
        Component: SudokuMiniPage,
        activityId: "act-sudoku-mini",
        engineId: "sudoku-mini",
        title: "极速迷你数独",
      },
      {
        cssPath: "src/pages/nonogram-pic/nonogram-pic.css",
        hiddenSelector: /\.gp-ng2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-ng2-runtime-wrap gp-ng2-runtime-hidden"',
        Component: NonogramPicPage,
        activityId: "act-nonogram-pic",
        engineId: "nonogram-pic",
        title: "像素绘图数织",
      },
      {
        cssPath: "src/pages/maze-runner/maze-runner.css",
        hiddenSelector: /\.gp-mr2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-mr2-runtime-wrap gp-mr2-runtime-hidden"',
        Component: MazeRunnerPage,
        activityId: "act-maze-runner",
        engineId: "maze-runner",
        title: "霓虹迷宫逃脱",
      },
      {
        cssPath: "src/pages/pipe-connect/pipe-connect.css",
        hiddenSelector: /\.gp-pc2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-pc2-runtime-wrap gp-pc2-runtime-hidden"',
        Component: PipeConnectPage,
        activityId: "act-pipe-connect",
        engineId: "pipe-connect",
        title: "光路管道接通",
      },
      {
        cssPath: "src/pages/color-flood/color-flood.css",
        hiddenSelector: /\.gp-cf2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-cf2-runtime-wrap gp-cf2-runtime-hidden"',
        Component: ColorFloodPage,
        activityId: "act-color-flood",
        engineId: "color-flood",
        title: "色彩漫延领主",
      },
      {
        cssPath: "src/pages/cake-decor/cake-decor.css",
        hiddenSelector: /\.gp-cd2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-cd2-runtime-wrap gp-cd2-runtime-hidden"',
        Component: CakeDecorPage,
        activityId: "act-cake-decor",
        engineId: "cake-decor",
        title: "甜品蛋糕裱花师",
      },
      {
        cssPath: "src/pages/chess-knight/chess-knight.css",
        hiddenSelector: /\.gp-ck2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-ck2-runtime-wrap gp-ck2-runtime-hidden"',
        Component: ChessKnightPage,
        activityId: "act-chess-knight",
        engineId: "chess-knight",
        title: "骑士奇袭迷宫",
      },
      {
        cssPath: "src/pages/lights-out/lights-out.css",
        hiddenSelector: /\.gp-lo2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-lo2-runtime-wrap gp-lo2-runtime-hidden"',
        Component: LightsOutPage,
        activityId: "act-lights-out",
        engineId: "lights-out",
        title: "霓虹全亮关灯阵",
      },
      {
        cssPath: "src/pages/luggage-pack/luggage-pack.css",
        hiddenSelector: /\.gp-lg2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-lg2-runtime-wrap gp-lg2-runtime-hidden"',
        Component: LuggagePackPage,
        activityId: "act-luggage-pack",
        engineId: "luggage-pack",
        title: "极速收纳行李箱",
      },
      {
        cssPath: "src/pages/reversi-blitz/reversi-blitz.css",
        hiddenSelector: /\.gp-rb2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-rb2-runtime-wrap gp-rb2-runtime-hidden"',
        Component: ReversiBlitzPage,
        activityId: "act-reversi-blitz",
        engineId: "reversi-blitz",
        title: "黑白棋闪击战",
      },
      {
        cssPath: "src/pages/tangram-fit/tangram-fit.css",
        hiddenSelector: /\.gp-tg2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-tg2-runtime-wrap gp-tg2-runtime-hidden"',
        Component: TangramFitPage,
        activityId: "act-tangram-fit",
        engineId: "tangram-fit",
        title: "国潮七巧剪影",
      },
      {
        cssPath: "src/pages/word-link/word-link.css",
        hiddenSelector: /\.gp-wl2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-wl2-runtime-wrap gp-wl2-runtime-hidden"',
        Component: WordLinkPage,
        activityId: "act-word-link",
        engineId: "word-link",
        title: "诗词飞花连字",
      },
      {
        cssPath: "src/pages/boba-shake/boba-shake.css",
        hiddenSelector: /\.gp-bs3-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-bs3-runtime-wrap gp-bs3-runtime-hidden"',
        Component: BobaShakePage,
        activityId: "act-boba-shake",
        engineId: "boba-shake",
        title: "波霸奶茶摇摇杯",
      },
      {
        cssPath: "src/pages/ramen-chef/ramen-chef.css",
        hiddenSelector: /\.gp-rc2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-rc2-runtime-wrap gp-rc2-runtime-hidden"',
        Component: RamenChefPage,
        activityId: "act-ramen-chef",
        engineId: "ramen-chef",
        title: "深夜拉面馆",
      },
      {
        cssPath: "src/pages/flower-bouquet/flower-bouquet.css",
        hiddenSelector: /\.gp-fb4-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-fb4-runtime-wrap gp-fb4-runtime-hidden"',
        Component: FlowerBouquetPage,
        activityId: "act-flower-bouquet",
        engineId: "flower-bouquet",
        title: "春日花艺师",
      },
      {
        cssPath: "src/pages/hex-merge/hex-merge.css",
        hiddenSelector: /\.gp-hm2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-hm2-runtime-wrap gp-hm2-runtime-hidden"',
        Component: HexMergePage,
        activityId: "act-hex-merge",
        engineId: "hex-merge",
        title: "蜂巢六边合成",
      },
      {
        cssPath: "src/pages/park-escape/park-escape.css",
        hiddenSelector: /\.gp-pe2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-pe2-runtime-wrap gp-pe2-runtime-hidden"',
        Component: ParkEscapePage,
        activityId: "act-park-escape",
        engineId: "park-escape",
        title: "停车场挪车王",
      },
      {
        cssPath: "src/pages/laser-mirror/laser-mirror.css",
        hiddenSelector: /\.gp-lm2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-lm2-runtime-wrap gp-lm2-runtime-hidden"',
        Component: LaserMirrorPage,
        activityId: "act-laser-mirror",
        engineId: "laser-mirror",
        title: "光束折射迷阵",
      },
      {
        cssPath: "src/pages/mahjong-pair/mahjong-pair.css",
        hiddenSelector: /\.gp-mp2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-mp2-runtime-wrap gp-mp2-runtime-hidden"',
        Component: MahjongPairPage,
        activityId: "act-mahjong-pair",
        engineId: "mahjong-pair",
        title: "国潮麻将连消",
      },
      {
        cssPath: "src/pages/gomoku-blitz/gomoku-blitz.css",
        hiddenSelector: /\.gp-gb2-runtime-hidden\s*\{[^}]*\}/,
        expectedClass: 'class="gp-gb2-runtime-wrap gp-gb2-runtime-hidden"',
        Component: GomokuBlitzPage,
        activityId: "act-gomoku-blitz",
        engineId: "gomoku-blitz",
        title: "极速五子棋",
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

  it("restores per-activity initial skin values on workbench reset instead of shared engine defaults", () => {
    const fortuneInitialSkin = {
      themePrimary: "#D97706",
      accentColor: "#FEF08A",
      propImage: "/assets/nano-banana/fortune-cookie-prop.png",
      bgImage: "/assets/nano-banana/fortune-cookie-stage-bg.jpg",
      centerButtonText: "掰开签语饼",
    };

    const resetSkin = buildResetSkinValues(
      propTapLotteryManifest,
      fortuneInitialSkin,
    );

    expect(resetSkin["centerButtonText"]).toBe("掰开签语饼");
    expect(resetSkin["propImage"]).toBe(
      "/assets/nano-banana/fortune-cookie-prop.png",
    );
    expect(resetSkin["bgImage"]).toBe(
      "/assets/nano-banana/fortune-cookie-stage-bg.jpg",
    );
    expect(resetSkin["themePrimary"]).toBe("#D97706");
    expect(resetSkin["themeBgTop"]).toBe(
      propTapLotteryManifest.skinSlots.find((s) => s.key === "themeBgTop")
        ?.defaultValue,
    );
  });

  it("renders dynamic engine count copy on MarketingHome without stale 5-engine text", () => {
    const html = renderToStaticMarkup(
      createElement(MarketingHome, {
        activities: [],
        onNavigate: () => {},
        onSelectActivity: () => {},
      }),
    );
    expect(html).toContain("118 大自研互动游戏引擎");
    expect(html).toContain("118 大引擎即选即用");
    expect(html).not.toContain("5 大引擎");
  });
});
