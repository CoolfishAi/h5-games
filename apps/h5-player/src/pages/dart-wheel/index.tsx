import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./dart-wheel.css";

const DEFAULT_DART_BG = assetUrl("/assets/nano-banana/dart-wheel-stage-bg.jpg");

const DART_TICKER: readonly string[] = [
  "神射手阿明 一镖扎中 限量潮玩手办！",
  "霓虹小雨 命中彩球获 无线蓝牙耳机",
  "星夜玩家 斩获 50元代金券",
  "元气可可 扎中 招牌奶茶券",
];

export default function DartWheelPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_DART_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "掷出飞镖";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-dw-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-dw-screen">
          <div className="gp-dw-topbar">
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
                  {[...DART_TICKER, ...DART_TICKER].map((entry, idx) => (
                    <span className="gpf-marquee-item" key={`${entry}-${idx}`}>
                      {entry}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="gp-dw-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-dw-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-dw-hero">
            <span className="gp-dw-kicker">嘉年华游艺厅 · 9 球霓虹墙</span>
            <h1 className="gp-dw-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-dw-sub">
              {activeActivity.subtitle ?? "掷出旋转飞镖扎爆好礼气球"}
            </p>
          </header>

          <div className="gp-dw-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-dw-canvas-host"
            />
          </div>

          <footer className="gp-dw-bottom">
            <div className="gp-dw-quota-pill" data-testid="quota-pill">
              今日剩余{" "}
              <strong data-testid="quota-remaining">
                {remaining}/{maxPlays}
              </strong>{" "}
              支飞镖机会
            </div>

            <button
              type="button"
              className="gp-dw-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon
                name={"ui-dart-bull" as Parameters<typeof UiIcon>[0]["name"]}
                size={18}
                className="h5p-ui-icon-inline"
              />
              <span>
                {isDrawing
                  ? "飞镖破空飞出中..."
                  : remaining > 0
                    ? ctaText
                    : "今日飞镖已用完"}
              </span>
            </button>

            <nav className="gp-dw-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-dw-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-dw-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} />
                <span>规则说明</span>
              </button>
              <button
                type="button"
                className="gp-dw-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} />
                <span>神射榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
