import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import { ChevronLeft } from "lucide-react";
import type { GamePageProps } from "../types.js";
import "./gashapon.css";

const DEFAULT_GASHAPON_BG = "/assets/nano-banana/gashapon-arcade-bg.jpg";

const GASHAPON_TICKER_ITEMS: readonly string[] = [
  "泡泡糖小鹿 扭出了 限定盲盒手办套装",
  "草莓味小安 扭出了 元气饮品免单券",
  "扭蛋大王 扭出了 30元潮玩立减券",
  "周末影迷 扭出了 周末电影通兑码",
];

export default function GashaponPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(
    activeActivity?.skin,
    DEFAULT_GASHAPON_BG,
  );
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "扭动开关抽好礼";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-gsh-stage-wrap"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-gsh-screen">
          <div className="gp-gsh-topbar">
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

            <div
              className="gpf-marquee gp-gsh-marquee"
              aria-label="扭蛋喜报"
            >
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="gashapon" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...GASHAPON_TICKER_ITEMS, ...GASHAPON_TICKER_ITEMS].map(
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
              className="gp-gsh-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-gsh-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              <UiIcon name="gashapon" size={15} className="h5p-ui-icon-inline" />
              <span>锦囊</span>
            </button>
          </div>

          <header className="gp-gsh-hero">
            <h1 className="gp-gsh-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-gsh-sub">
              {activeActivity.subtitle ?? "点击扭蛋机旋钮，惊喜扭蛋掉落开奖"}
            </p>
          </header>

          <div className="gp-gsh-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-gsh-stage-host"
            />
          </div>

          <div className="gp-gsh-bottom">
            <div className="gp-gsh-meta">
              <span className="gp-gsh-quota" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                枚扭蛋币
              </span>
            </div>

            <button
              type="button"
              className="gp-gsh-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              {isDrawing ? (
                "扭蛋滚落中..."
              ) : remaining > 0 ? (
                <>
                  <UiIcon name="gashapon" size={20} className="h5p-ui-icon-inline" />
                  <span>{ctaText}</span>
                </>
              ) : (
                "今日扭蛋币已用完"
              )}
            </button>

            <nav className="gp-gsh-dock" aria-label="活动功能导航">
              <button
                type="button"
                className="gp-gsh-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} className="h5p-ui-icon-inline" />
                <span>扭蛋柜</span>
              </button>
              <button
                type="button"
                className="gp-gsh-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} className="h5p-ui-icon-inline" />
                <span>规则</span>
              </button>
              <button
                type="button"
                className="gp-gsh-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} className="h5p-ui-icon-inline" />
                <span>榜单</span>
              </button>
            </nav>
          </div>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
