import type { FinishSessionResponse } from "@h5-games/contract";
import { X } from "lucide-react";

export interface SettledModalProps {
  readonly result: FinishSessionResponse;
  readonly minScoreToDraw?: number;
  readonly remainingPlaysToday: number;
  readonly drawing: boolean;
  readonly onDraw: () => void;
  readonly onReplay: () => void;
  readonly onClose: () => void;
}

export function SettledModal(props: SettledModalProps) {
  const threshold = props.minScoreToDraw ?? 0;

  return (
    <div
      className="h5s-modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="settled-modal"
      data-eligible={String(props.result.eligibleForDraw)}
    >
      <div className="h5s-modal-card h5s-settled-modal">
        <button
          type="button"
          className="h5s-modal-close"
          aria-label="关闭结算弹窗"
          onClick={props.onClose}
        >
          <X size={18} strokeWidth={2.2} />
        </button>

        <div className="h5s-result-body">
          <div
            className={`h5s-result-ribbon${props.result.eligibleForDraw ? "" : " h5s-result-ribbon-muted"}`}
          >
            {props.result.eligibleForDraw ? "挑战达标 · 解锁抽奖" : "挑战完成"}
          </div>

          <div className="h5s-score-hero">
            <span className="h5s-score-hero-num" data-testid="settled-score">
              {props.result.acceptedScore}
            </span>
            <span className="h5s-score-hero-unit">分</span>
          </div>

          <div className="h5s-settled-stats">
            <div className="h5s-stat-pill">
              <span className="h5s-stat-label">抽奖门槛</span>
              <span className="h5s-stat-value">{threshold} 分</span>
            </div>
            <div className="h5s-stat-pill">
              <span className="h5s-stat-label">个人最高</span>
              <span className="h5s-stat-value">{props.result.bestScore} 分</span>
            </div>
            <div className="h5s-stat-pill">
              <span className="h5s-stat-label">当前排名</span>
              <span className="h5s-stat-value">
                {props.result.rank !== null ? `第 ${props.result.rank} 名` : "暂未上榜"}
              </span>
            </div>
          </div>

          {!props.result.eligibleForDraw ? (
            <p className="h5s-result-desc">
              距离抽奖门槛还差 {Math.max(0, threshold - props.result.acceptedScore)}{" "}
              分，再来一局冲刺好礼吧！
            </p>
          ) : (
            <p className="h5s-result-desc">
              太棒了！本局成绩已达标，立即开启幸运抽奖赢取好礼。
            </p>
          )}

          <div className="h5s-modal-footer-actions">
            {props.result.eligibleForDraw ? (
              <button
                type="button"
                className="h5s-btn h5s-btn-gold h5s-btn-block"
                data-testid="settled-draw-btn"
                disabled={props.drawing}
                onClick={props.onDraw}
              >
                {props.drawing ? "正在抽奖..." : "立即抽奖"}
              </button>
            ) : null}

            {props.remainingPlaysToday > 0 ? (
              <button
                type="button"
                className={`h5s-btn ${props.result.eligibleForDraw ? "h5s-btn-ghost" : "h5s-btn-primary"} h5s-btn-block`}
                data-testid="settled-replay-btn"
                disabled={props.drawing}
                onClick={props.onReplay}
              >
                再来一局（剩余 {props.remainingPlaysToday} 次）
              </button>
            ) : (
              <button
                type="button"
                className="h5s-btn h5s-btn-ghost h5s-btn-block"
                onClick={props.onClose}
              >
                返回活动主页
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
