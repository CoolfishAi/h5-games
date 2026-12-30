import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./fortune-stick.css";

const DEFAULT_FORTUNE_BG = assetUrl("/assets/nano-banana/fortune-stick-stage-bg.jpg");

const FORTUNE_TICKER_ITEMS: readonly string[] = [
  "桃花锦鲤 求得 上上签 · 轻奢翡翠香薰礼盒",
  "清风明月 求得 大吉签 · 鎏金保温杯礼盒",
  "茶香小悦 求得 桃花签 · 国风原叶奶茶券",
  "好运连连 求得 鸿运签 · 20 元无门槛券",
];

export default function FortuneStickPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_FORTUNE_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const participantCount = (
    16280 + (shellData?.quota.totalPlaysUsed ?? 0)
  ).toLocaleString("zh-CN");
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "摇一摇求上上签";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-fs-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-fs-screen">
          <div className="gp-fs-topbar">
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

            <div className="gpf-marquee" aria-label="吉签喜报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-rules-scroll" size={15} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...FORTUNE_TICKER_ITEMS, ...FORTUNE_TICKER_ITEMS].map(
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
              className="gp-fs-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-fs-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-fs-hero">
            <span className="gp-fs-seal">国风祈福 · 每日求签</span>
            <h1 className="gp-fs-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-fs-sub">
              {activeActivity.subtitle ?? "摇动竹签筒，求上上签赢专属好礼"}
            </p>
          </header>

          <div className="gp-fs-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-fs-stage-host"
            />
          </div>

          <footer className="gp-fs-footer">
            <div className="gp-fs-stats">
              <span className="gp-fs-stat-pill">
                已有 <strong>{participantCount}</strong> 人求签
              </span>
              <span className="gp-fs-stat-pill" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                签
              </span>
            </div>

            <button
              type="button"
              className="gp-fs-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon name="ui-sparkle-star" size={18} className="h5p-ui-icon-inline" />
              <span>
                {isDrawing
                  ? "诚心摇签中..."
                  : remaining > 0
                    ? ctaText
                    : "今日求签已用完"}
              </span>
            </button>

            <nav className="gp-fs-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-fs-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-fs-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                <span>解签规则</span>
              </button>
              <button
                type="button"
                className="gp-fs-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                <span>排行榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
