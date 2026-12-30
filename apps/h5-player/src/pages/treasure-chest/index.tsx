import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./treasure-chest.css";

const DEFAULT_CHEST_BG = assetUrl(
  "/assets/nano-banana/treasure-chest-stage-bg.jpg",
);

const CHEST_TICKER: readonly string[] = [
  "潜航小海 开启红宝石箱获 无线降噪耳机！",
  "珊瑚星人 解锁翡翠秘箱获 深海随行保温杯",
  "浪花朵朵 喜提 电影通兑票",
  "潮汐玩家 启封获 瑞幸咖啡券",
];

export default function TreasureChestPage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const {
    state,
    shellData,
    activeActivity,
    muted,
    attachStageContainer,
    setKitTab,
    toggleMute,
    startLotteryDraw,
  } = controller;

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_CHEST_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "开启秘境宝箱";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-tc-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-tc-screen">
          <div className="gp-tc-topbar">
            {onBack ? (
              <button
                type="button"
                className="gpf-back-btn"
                aria-label="返回活动广场"
                onClick={onBack}
              >
                <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
              </button>
            ) : null}

            <div className="gpf-marquee" aria-label="中奖播报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-megaphone" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...CHEST_TICKER, ...CHEST_TICKER].map((entry, idx) => (
                    <span className="gpf-marquee-item" key={`${entry}-${idx}`}>
                      {entry}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="gp-tc-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-tc-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-tc-hero">
            <span className="gp-tc-kicker">深海宝库 · 金钥寻宝</span>
            <h1 className="gp-tc-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-tc-sub">
              {activeActivity.subtitle ?? "三座宝石宝箱任选其一，金钥启封赢大礼"}
            </p>
          </header>

          <div className="gp-tc-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-tc-stage-host"
            />
          </div>

          <footer className="gp-tc-bottom">
            <div className="gp-tc-quota-pill" data-testid="quota-pill">
              今日剩余{" "}
              <strong data-testid="quota-remaining">
                {remaining}/{maxPlays}
              </strong>{" "}
              把黄金钥匙
            </div>

            <button
              type="button"
              className="gp-tc-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon
                name={"ui-treasure-key" as Parameters<typeof UiIcon>[0]["name"]}
                size={18}
                className="h5p-ui-icon-inline"
              />
              <span>
                {isDrawing
                  ? "金钥启封绽放中..."
                  : remaining > 0
                    ? ctaText
                    : "今日钥匙已用完"}
              </span>
            </button>

            <nav className="gp-tc-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-tc-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-tc-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} />
                <span>寻宝规则</span>
              </button>
              <button
                type="button"
                className="gp-tc-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} />
                <span>宝藏榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
