import type { ActivityId, ActivitySummary } from "@h5-games/contract";
import { formatIsoDateTime } from "@h5-games/shell";

export interface ActivityGalleryProps {
  readonly activities: readonly ActivitySummary[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onSelectActivity: (activityId: ActivityId) => void;
}

function getEngineMeta(engineId: string): {
  readonly label: string;
  readonly accent: string;
  readonly icon: string;
} {
  if (engineId === "wheel-lottery") {
    return {
      label: "幸运大转盘引擎",
      accent: "linear-gradient(135deg, #DC2626 0%, #F59E0B 100%)",
      icon: "🎡",
    };
  }
  if (engineId === "falling-catch") {
    return {
      label: "60fps 接物街机引擎",
      accent: "linear-gradient(135deg, #7C2D12 0%, #EA580C 100%)",
      icon: "🧧",
    };
  }
  if (engineId === "quiz-standard") {
    return {
      label: "DOM 常规答题引擎",
      accent: "linear-gradient(135deg, #1D4ED8 0%, #0284C7 100%)",
      icon: "🧠",
    };
  }
  if (engineId === "grid-lottery") {
    return {
      label: "九宫格 / 盲盒双态引擎",
      accent: "linear-gradient(135deg, #B91C1C 0%, #D97706 100%)",
      icon: "🎁",
    };
  }
  if (engineId === "scratch-card") {
    return {
      label: "Canvas 2D 刮刮乐引擎",
      accent: "linear-gradient(135deg, #B45309 0%, #CA8A04 100%)",
      icon: "🎫",
    };
  }
  return {
    label: engineId,
    accent: "linear-gradient(135deg, #334155 0%, #0F172A 100%)",
    icon: "🎮",
  };
}

function getActivityAccent(summary: ActivitySummary): string {
  if (summary.activityId.includes("mooncake")) {
    return "linear-gradient(135deg, #1E1B4B 0%, #B45309 100%)";
  }
  if (summary.activityId.includes("blindbox")) {
    return "linear-gradient(135deg, #5B21B6 0%, #DB2777 100%)";
  }
  if (summary.activityId.includes("redpacket")) {
    return "linear-gradient(135deg, #991B1B 0%, #EA580C 100%)";
  }
  return getEngineMeta(summary.engineId).accent;
}

function getActivityIcon(summary: ActivitySummary): string {
  if (summary.activityId.includes("mooncake")) {
    return "🥮";
  }
  if (summary.activityId.includes("blindbox")) {
    return "✨";
  }
  return getEngineMeta(summary.engineId).icon;
}

export function ActivityGallery(props: ActivityGalleryProps) {
  return (
    <section className="app-gallery">
      <div className="app-gallery-hero">
        <div className="app-gallery-pill">5 大核心引擎 × 统一营销外壳 × PostgreSQL + Redis 真库闭环</div>
        <h1 className="app-gallery-title">企业级 H5 互动营销活动广场</h1>
        <p className="app-gallery-desc">
          同一套 <code>@h5-games/shell</code> 通用营销壳驱动转盘、接物、答题、九宫格盲盒与刮刮乐五类引擎，支持纯配置换皮、服务端权威抽奖、留资登记与兑换码防重放核销。
        </p>
      </div>

      {props.loading ? (
        <div className="app-gallery-status">
          <div className="app-spinner" aria-hidden="true" />
          <p>正在拉取活动列表...</p>
        </div>
      ) : props.error ? (
        <div className="app-gallery-error">
          <h3>未能连接活动服务端</h3>
          <p>{props.error}</p>
          <button
            type="button"
            className="app-btn app-btn-primary"
            onClick={props.onRetry}
          >
            重新加载活动广场
          </button>
        </div>
      ) : props.activities.length === 0 ? (
        <div className="app-gallery-status">
          <p>当前暂无上线活动。</p>
        </div>
      ) : (
        <div className="app-card-grid">
          {props.activities.map((activity) => {
            const meta = getEngineMeta(activity.engineId);
            return (
              <article className="app-activity-card" key={activity.activityId}>
                <div
                  className="app-card-banner"
                  style={{ background: getActivityAccent(activity) }}
                >
                  <span className="app-card-emoji" aria-hidden="true">
                    {getActivityIcon(activity)}
                  </span>
                  <div className="app-card-badges">
                    <span className="app-card-engine">{meta.label}</span>
                    <span className="app-card-prizes">
                      {activity.prizeCount} 项奖品
                    </span>
                  </div>
                </div>

                <div className="app-card-body">
                  <div className="app-card-title-row">
                    <h2 className="app-card-title">{activity.title}</h2>
                    <span className="app-card-status">
                      {activity.status === "active" ? "进行中" : activity.status}
                    </span>
                  </div>
                  {activity.subtitle ? (
                    <p className="app-card-subtitle">{activity.subtitle}</p>
                  ) : null}
                  <div className="app-card-meta">
                    <span>ID: {activity.activityId}</span>
                    <span>
                      截止 {formatIsoDateTime(activity.endsAt).slice(0, 10)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="app-btn app-btn-primary app-btn-full"
                    onClick={() => props.onSelectActivity(activity.activityId)}
                  >
                    进入体验
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
