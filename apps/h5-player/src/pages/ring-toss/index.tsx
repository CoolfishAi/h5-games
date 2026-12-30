import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./ring-toss.css";

const DEFAULT_RING_TOSS_BG = assetUrl("/assets/nano-banana/ring-toss-stage-bg.jpg");

const RING_TOSS_TICKER: readonly string[] = [
  "灯会小满 一环套中 庙会定制礼盒！",
  "青梅同学 精准套中 电影通兑票",
  "锦鲤小陈 收获 国风香薰礼赞",
  "晚风阿琳 套中 招牌奶茶券",
];

export default function RingTossPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_RING_TOSS_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "抛环套好礼";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-rt-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-rt-screen">
          <div className="gp-rt-topbar">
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
                  {[...RING_TOSS_TICKER, ...RING_TOSS_TICKER].map(
                    (entry, idx) => (
                      <span className="gpf-marquee-item" key={`${entry}-${idx}`}>
                        {entry}
                      </span>
                    ),
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="gp-rt-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-rt-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-rt-hero">
            <span className="gp-rt-kicker">国潮灯会游园 · 趣味套圈</span>
            <h1 className="gp-rt-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-rt-sub">
              {activeActivity.subtitle ?? "抛环套中陈列台好礼，每日 5 环免费玩"}
            </p>
          </header>

          <div className="gp-rt-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-rt-stage-host"
            />
          </div>

          <footer className="gp-rt-bottom">
            <div className="gp-rt-quota-pill" data-testid="quota-pill">
              今日剩余{" "}
              <strong data-testid="quota-remaining">
                {remaining}/{maxPlays}
              </strong>{" "}
              个彩环
            </div>

            <button
              type="button"
              className="gp-rt-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon name="ui-gift-box" size={18} className="h5p-ui-icon-inline" />
              <span>
                {isDrawing
                  ? "彩环划弧飞出中..."
                  : remaining > 0
                    ? ctaText
                    : "今日彩环已用完"}
              </span>
            </button>

            <nav className="gp-rt-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-rt-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-rt-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} />
                <span>活动规则</span>
              </button>
              <button
                type="button"
                className="gp-rt-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} />
                <span>游园榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
