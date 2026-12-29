import type { ActivityId, ActivitySummary } from "@h5-games/contract";
import { formatIsoDateTime, type GameRegistry } from "@h5-games/shell";

export interface ActivityGalleryProps {
  readonly activities: readonly ActivitySummary[];
  readonly registry: GameRegistry;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onSelectActivity: (activityId: ActivityId) => void;
}

const DEFAULT_ACCENT = "linear-gradient(135deg, #334155 0%, #0F172A 100%)";

export function ActivityGallery(props: ActivityGalleryProps) {
  const engineCount = props.registry.listManifests().length;

  return (
    <section className="app-gallery">
      <div className="app-gallery-hero">
        <div className="app-gallery-pill">
          {engineCount} 大核心引擎 · 统一营销外壳 · PostgreSQL + Redis 真库闭环
        </div>
        <h1 className="app-gallery-title">企业级 H5 互动营销活动广场</h1>
        <p className="app-gallery-desc">
          同一套 <code>@h5-games/shell</code> 通用营销壳按需懒加载引擎插件，支持纯配置换皮、服务端权威抽奖、留资登记与兑换码鉴权核销。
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
            const manifest = props.registry.getManifest(activity.engineId);
            const label =
              manifest?.display?.badgeLabel ??
              manifest?.name ??
              activity.engineId;
            const accent = manifest?.display?.accent ?? DEFAULT_ACCENT;
            const icon = manifest?.display?.icon ?? "🎮";

            return (
              <article
                className="app-activity-card"
                data-testid={`activity-card-${activity.activityId}`}
                key={activity.activityId}
              >
                <div
                  className="app-card-banner"
                  style={{ background: accent }}
                >
                  <span className="app-card-emoji" aria-hidden="true">
                    {icon}
                  </span>
                  <div className="app-card-badges">
                    <span className="app-card-engine">{label}</span>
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
                    data-testid={`activity-open-${activity.activityId}`}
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
