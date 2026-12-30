import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./pinball-drop.css";

const DEFAULT_PINBALL_BG = assetUrl("/assets/nano-banana/pinball-drop-stage-bg.jpg");

const PINBALL_TICKER: readonly string[] = [
  "阿泽刚发球落入 限量潮玩手办槽！",
  "糖果可可 弹珠命中 50元代金券",
  "星夜玩家 弹珠连撞斩获 无线蓝牙耳机",
  "好运小周 落袋 瑞幸咖啡通兑券",
];

export default function PinballDropPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_PINBALL_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "发射幸运弹珠";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-pb-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-pb-screen">
          <div className="gp-pb-topbar">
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
                  {[...PINBALL_TICKER, ...PINBALL_TICKER].map((entry, idx) => (
                    <span className="gpf-marquee-item" key={`${entry}-${idx}`}>
                      {entry}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="gp-pb-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-pb-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-pb-hero">
            <span className="gp-pb-kicker">霓虹电玩厅 · 物理钉阵落珠</span>
            <h1 className="gp-pb-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-pb-sub">
              {activeActivity.subtitle ?? "一球入魂，钉阵弹跳直落好礼槽"}
            </p>
          </header>

          <div className="gp-pb-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-pb-canvas-host"
            />
          </div>

          <footer className="gp-pb-bottom">
            <div className="gp-pb-quota-pill" data-testid="quota-pill">
              今日剩余{" "}
              <strong data-testid="quota-remaining">
                {remaining}/{maxPlays}
              </strong>{" "}
              次发球机会
            </div>

            <button
              type="button"
              className="gp-pb-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon name="ui-sparkle-star" size={18} className="h5p-ui-icon-inline" />
              <span>
                {isDrawing
                  ? "弹珠弹跳落位中..."
                  : remaining > 0
                    ? ctaText
                    : "今日次数已用完"}
              </span>
            </button>

            <nav className="gp-pb-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-pb-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-pb-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} />
                <span>规则说明</span>
              </button>
              <button
                type="button"
                className="gp-pb-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} />
                <span>幸运榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
