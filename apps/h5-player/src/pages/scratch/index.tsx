import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import { ChevronLeft } from "lucide-react";
import type { GamePageProps } from "../types.js";
import "./scratch.css";

const DEFAULT_SCRATCH_BG = "/assets/nano-banana/scratch-luxury-bg.jpg";

const SCRATCH_TICKER_ITEMS: readonly string[] = [
  "金运阿凯 刮出了 头奖 定制保温杯礼盒",
  "电影迷小陆 刮出了 双人电影通兑码",
  "幸运安娜 刮出了 双人电影通兑码",
];

export default function ScratchCardPage(props: GamePageProps) {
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
    DEFAULT_SCRATCH_BG,
  );
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const hasPlayedBefore = (shellData?.quota.totalPlaysUsed ?? 0) > 0;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-scratch-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-scratch-screen">
          <div className="gp-scratch-topbar">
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

            <div className="gpf-marquee" aria-label="刮奖喜报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-sparkle-star" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...SCRATCH_TICKER_ITEMS, ...SCRATCH_TICKER_ITEMS].map(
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
              className="gp-scratch-mute-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-scratch-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-scratch-hero">
            <span className="gp-scratch-kicker">VIP 典藏刮奖席</span>
            <h1 className="gp-scratch-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <div className="gp-scratch-ribbon">
              指尖刮开炫彩银箔 · 服务端实时发奖
            </div>
          </header>

          <div className="gp-scratch-center">
            <div className="gp-ticket-machine">
              <div className="gp-ticket-machine-slot" aria-hidden="true">
                <span className="gp-ticket-slot-bar" />
              </div>
              <div className="gp-ticket-machine-window">
                <div
                  ref={attachStageContainer}
                  data-testid="stage-host"
                  className="gp-scratch-canvas-host"
                />
              </div>
              <div className="gp-ticket-machine-foot">
                <span>刮开涂层超 42% 自动揭晓</span>
                <span data-testid="quota-pill">
                  剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  张
                </span>
              </div>
            </div>
          </div>

          <div className="gp-scratch-bottom">
            <button
              type="button"
              className="gp-scratch-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              {isDrawing ? (
                "请涂抹银箔刮开好运..."
              ) : remaining > 0 ? (
                <>
                  <UiIcon name="ui-ticket" size={20} className="h5p-ui-icon-inline" />
                  <span>{hasPlayedBefore ? "再刮一张" : "立即抽一张"}</span>
                </>
              ) : (
                "今日刮刮卡已领完"
              )}
            </button>

            <div className="gp-scratch-dock">
              <button
                type="button"
                className="gp-scratch-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} className="h5p-ui-icon-inline" />
                <span>中奖记录</span>
              </button>
              <button
                type="button"
                className="gp-scratch-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} className="h5p-ui-icon-inline" />
                <span>活动说明</span>
              </button>
              <button
                type="button"
                className="gp-scratch-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} className="h5p-ui-icon-inline" />
                <span>榜单</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
