import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./lantern-riddle.css";

const DEFAULT_LANTERN_BG = assetUrl("/assets/nano-banana/lantern-riddle-stage-bg.jpg");

const LANTERN_TICKER: readonly string[] = [
  "元宵小桃 点亮宫灯喜中 团圆定制礼盒！",
  "青灯同学 猜谜助兴收获 电影通兑票",
  "锦鲤小周 抽中 国风香薰礼赞",
  "晚风阿柠 获得 招牌奶茶券",
];

export default function LanternRiddlePage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_LANTERN_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "点灯揭晓好礼";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-lr-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-lr-screen">
          <div className="gp-lr-topbar">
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
                  {[...LANTERN_TICKER, ...LANTERN_TICKER].map((entry, idx) => (
                    <span className="gpf-marquee-item" key={`${entry}-${idx}`}>
                      {entry}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="gp-lr-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-lr-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-lr-hero">
            <span className="gp-lr-kicker">上元灯火 · 宫灯猜谜</span>
            <h1 className="gp-lr-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-lr-sub">
              {activeActivity.subtitle ?? "摇曳宫灯映佳节，猜谜点灯赢好礼"}
            </p>
          </header>

          <div className="gp-lr-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-lr-stage-host"
            />
          </div>

          <footer className="gp-lr-bottom">
            <div className="gp-lr-quota-pill" data-testid="quota-pill">
              今日剩余{" "}
              <strong data-testid="quota-remaining">
                {remaining}/{maxPlays}
              </strong>{" "}
              次点灯机会
            </div>

            <button
              type="button"
              className="gp-lr-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon
                name="ui-lantern-glow"
                size={18}
                className="h5p-ui-icon-inline"
              />
              <span>
                {isDrawing
                  ? "宫灯点亮揭晓中..."
                  : remaining > 0
                    ? ctaText
                    : "今日次数已用完"}
              </span>
            </button>

            <nav className="gp-lr-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-lr-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-lr-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} />
                <span>活动规则</span>
              </button>
              <button
                type="button"
                className="gp-lr-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} />
                <span>猜谜榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
