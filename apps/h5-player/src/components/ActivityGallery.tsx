import { useMemo, useState, type ImgHTMLAttributes } from "react";
import { Flame } from "lucide-react";
import {
  parseActivityId,
  type ActivityId,
  type ActivitySummary,
} from "@h5-games/contract";
import { formatIsoDateTime, type GameRegistry } from "@h5-games/shell";
import {
  resolveActivityVisualMeta,
  SHOWCASE_EXTENSION_CARDS,
} from "../saas-assets.js";

export interface ActivityGalleryProps {
  readonly activities: readonly ActivitySummary[];
  readonly registry?: GameRegistry;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onSelectActivity: (activityId: ActivityId) => void;
}

const CATEGORIES = [
  "全部",
  "节日",
  "活动抽奖",
  "裂变引流",
  "商业促销",
  "红包活动",
  "长期活动",
  "投票竞猜",
  "答题活动",
  "AR活动",
  "现场活动",
  "企微活动",
] as const;

const HOT_KEYWORDS = [
  "跳一跳",
  "翻翻乐",
  "拼图",
  "连连看",
  "找不同",
  "大转盘",
  "拆红包",
  "开宝箱",
  "黄金矿工",
  "捕鱼",
  "许愿树",
  "卡包",
  "点球",
  "戳气球",
  "见缝插针",
  "灯谜",
  "打砖块",
  "飙车",
  "叠叠乐",
  "打飞机",
  "成语",
  "舒尔特",
  "口算",
  "猜大小",
  "弹珠台",
  "切水果",
  "老虎机",
  "合成大西瓜",
  "桌球",
  "汉堡",
  "太鼓",
  "数独",
  "滑雪",
  "聚宝盆",
  "甜筒",
  "飞花令",
  "翻转棋",
  "推币机",
  "弹弓",
  "奶茶",
  "拉面",
  "麻将",
  "五子棋",
] as const;

interface EngineFilterChip {
  readonly id: string;
  readonly label: string;
}

const SHARED_ENGINE_LABELS: Readonly<Record<string, string>> = {
  "prop-tap-lottery": "单道具互动抽奖",
  "falling-catch": "接物引擎",
  "grid-lottery": "九宫格 / 盲盒",
};

const HIGH_FETCH_PRIORITY_ATTRS = {
  fetchpriority: "high",
} as unknown as Partial<ImgHTMLAttributes<HTMLImageElement>>;

export function ActivityGallery(props: ActivityGalleryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("全部");
  const [selectedEngine, setSelectedEngine] = useState<string>("all");

  const engineCount = useMemo(() => {
    const uniqueFromActivities = new Set(
      props.activities.map((activity) => activity.engineId),
    ).size;
    if (uniqueFromActivities > 0) {
      return uniqueFromActivities;
    }
    return (
      props.registry?.listEngineIds().length ||
      props.registry?.listManifests().length ||
      0
    );
  }, [props.activities, props.registry]);

  const engineFilters = useMemo<readonly EngineFilterChip[]>(() => {
    const byEngine = new Map<string, { label: string; count: number }>();
    for (const activity of props.activities) {
      const existing = byEngine.get(activity.engineId);
      if (existing) {
        existing.count += 1;
      } else {
        const sharedLabel = SHARED_ENGINE_LABELS[activity.engineId];
        const manifestLabel = props.registry?.getManifest(activity.engineId)
          ?.display?.badgeLabel;
        const visual = resolveActivityVisualMeta(activity);
        byEngine.set(activity.engineId, {
          label: sharedLabel ?? manifestLabel ?? visual.engineTag,
          count: 1,
        });
      }
    }

    const dynamicChips: EngineFilterChip[] = Array.from(byEngine.entries())
      .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
      .map(([id, info]) => ({
        id,
        label: info.count > 1 ? `${info.label} (${info.count})` : info.label,
      }));

    return [
      {
        id: "all",
        label: `全部引擎 (${props.activities.length + SHOWCASE_EXTENSION_CARDS.length})`,
      },
      ...dynamicChips,
    ];
  }, [props.activities, props.registry]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredActivities = useMemo(() => {
    return props.activities.filter((activity) => {
      const visual = resolveActivityVisualMeta(activity);
      if (selectedEngine !== "all" && activity.engineId !== selectedEngine) {
        return false;
      }
      if (
        selectedCategory !== "全部" &&
        visual.category !== selectedCategory
      ) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const haystack =
          `${activity.title} ${activity.subtitle ?? ""} ${activity.activityId} ${visual.engineTag} ${visual.category}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      }
      return true;
    });
  }, [props.activities, selectedEngine, selectedCategory, normalizedQuery]);

  const filteredExtensions = useMemo(() => {
    if (selectedEngine !== "all") {
      return [];
    }
    return SHOWCASE_EXTENSION_CARDS.filter((card) => {
      if (selectedCategory !== "全部" && card.category !== selectedCategory) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const haystack =
          `${card.title} ${card.engineTag} ${card.category} ${card.meta}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      }
      return true;
    });
  }, [selectedEngine, selectedCategory, normalizedQuery]);

  const totalVisible = filteredActivities.length + filteredExtensions.length;

  const resetFilters = (): void => {
    setSearchQuery("");
    setSelectedCategory("全部");
    setSelectedEngine("all");
  };

  return (
    <section className="saas-marketplace">
      {/* Coral-Pink to Tangerine Hero Search Banner */}
      <div className="saas-search-hero">
        <div className="saas-search-hero-inner">
          <span className="saas-hero-kicker">
            {engineCount > 0 ? `${engineCount} 大核心引擎` : "百余款核心引擎"} · 1 分钟零代码换皮上线 · PostgreSQL + Redis 真库闭环
          </span>
          <h1 className="saas-hero-title">
            海量 H5 互动营销游戏模板 · 0 元免费体验
          </h1>

          <form
            className="saas-search-capsule"
            onSubmit={(e) => e.preventDefault()}
          >
            <input
              type="search"
              className="saas-search-input"
              placeholder="搜索活动名称，如：大转盘、红包雨、盲盒、刮刮乐..."
              aria-label="搜索活动模板"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button type="submit" className="saas-search-submit">
              搜索
            </button>
          </form>

          <div className="saas-hot-keywords">
            <span>热门搜索：</span>
            {HOT_KEYWORDS.map((kw) => (
              <button
                type="button"
                key={kw}
                className="saas-hot-kw-btn"
                onClick={() => {
                  setSelectedCategory("全部");
                  setSelectedEngine("all");
                  setSearchQuery(kw);
                }}
              >
                {kw}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sticky 12-Category Bar */}
      <div className="saas-category-bar" role="tablist" aria-label="营销分类筛选">
        <div className="saas-category-inner">
          {CATEGORIES.map((cat) => (
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat}
              key={cat}
              className={`saas-cat-tab${selectedCategory === cat ? " saas-cat-tab-active" : ""}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="saas-marketplace-body">
        <div className="saas-subtoolbar">
          <div className="saas-chip-row" role="group" aria-label="引擎筛选">
            {engineFilters.map((eng) => (
              <button
                type="button"
                key={eng.id}
                className={`saas-filter-chip${selectedEngine === eng.id ? " saas-filter-chip-active" : ""}`}
                onClick={() => setSelectedEngine(eng.id)}
              >
                <span>{eng.label}</span>
              </button>
            ))}
          </div>

          <div className="saas-sort-meta">
            <span className="saas-sort-active">综合排序</span>
            <span>最热使用</span>
            <span>最新上线</span>
          </div>
        </div>

        {props.loading ? (
          <div className="app-gallery-status">
            <div className="app-spinner" aria-hidden="true" />
            <p>正在拉取活动模板列表...</p>
          </div>
        ) : props.error ? (
          <div className="app-gallery-error">
            <h3 style={{ margin: 0 }}>未能连接活动服务端</h3>
            <p style={{ margin: 0, color: "var(--color-text-secondary)" }}>
              {props.error}
            </p>
            <button
              type="button"
              className="app-btn app-btn-primary"
              onClick={props.onRetry}
            >
              重新加载模板广场
            </button>
          </div>
        ) : totalVisible === 0 ? (
          <div className="app-gallery-status">
            <p style={{ margin: 0 }}>当前筛选条件下暂无匹配的活动模板。</p>
            <button
              type="button"
              className="app-btn app-btn-secondary"
              onClick={resetFilters}
            >
              清除筛选查看全部模板
            </button>
          </div>
        ) : (
          <div className="app-card-grid">
            {filteredActivities.map((activity, index) => {
              const manifest = props.registry?.getManifest(activity.engineId);
              const visual = resolveActivityVisualMeta(activity);
              const label =
                manifest?.display?.badgeLabel ?? visual.engineTag;

              return (
                <article
                  className="app-activity-card"
                  data-testid={`activity-card-${activity.activityId}`}
                  key={activity.activityId}
                >
                  <div className="saas-phone-statusbar">
                    <span>9:41</span>
                    <span className="saas-phone-statusbar-title">
                      {activity.title.split(" · ")[0]}
                    </span>
                    <span>•••</span>
                  </div>

                  <div
                    className="saas-card-cover"
                    style={{ backgroundColor: visual.fallbackBg }}
                  >
                    <img
                      className="saas-card-cover-img"
                      src={visual.coverUrl}
                      alt={activity.title}
                      loading={index < 12 ? "eager" : "lazy"}
                      {...(index < 4 ? HIGH_FETCH_PRIORITY_ATTRS : {})}
                      decoding="async"
                    />
                    <span className="saas-card-engine-pill">{label}</span>
                    <span className="saas-card-status-dot">
                      {activity.status === "active" ? "进行中" : activity.status}
                    </span>

                    <div className="saas-card-hover-cta">
                      <button
                        type="button"
                        className="app-card-open-btn"
                        data-testid={`activity-open-${activity.activityId}`}
                        onClick={() => props.onSelectActivity(activity.activityId)}
                      >
                        进入体验 / 实时换皮
                      </button>
                    </div>
                  </div>

                  <div className="app-card-body">
                    <h2 className="app-card-title" title={activity.title}>
                      {activity.title}
                    </h2>
                    <div className="app-card-meta-row">
                      <span>
                        {activity.prizeCount} 项奖品 · {visual.featureNote}
                      </span>
                      <span className="app-card-heat" style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <Flame size={13} strokeWidth={2.2} />
                        {visual.heatLabel}
                      </span>
                    </div>
                    <div className="app-card-id-row">
                      <span>{activity.activityId}</span>
                      <span>
                        截止 {formatIsoDateTime(activity.endsAt).slice(0, 10)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}

            {filteredExtensions.map((card, extIndex) => {
              const cardIndex = filteredActivities.length + extIndex;
              return (
                <article className="app-activity-card" key={card.id}>
                  <div className="saas-phone-statusbar">
                    <span>9:41</span>
                    <span className="saas-phone-statusbar-title">
                      {card.title.split(" · ")[0]}
                    </span>
                    <span>•••</span>
                  </div>

                  <div className="saas-card-cover">
                    <img
                      className="saas-card-cover-img"
                      src={card.coverUrl}
                      alt={card.title}
                      loading={cardIndex < 12 ? "eager" : "lazy"}
                      {...(cardIndex < 4 ? HIGH_FETCH_PRIORITY_ATTRS : {})}
                      decoding="async"
                    />
                    <span className="saas-card-engine-pill">{card.engineTag}</span>
                    <div className="saas-card-hover-cta">
                      <button
                        type="button"
                        className="app-card-open-btn"
                        onClick={() =>
                          props.onSelectActivity(
                            parseActivityId(card.linkedActivityId),
                          )
                        }
                      >
                        0 元体验同款内核
                      </button>
                    </div>
                  </div>

                  <div className="app-card-body">
                    <h2 className="app-card-title" title={card.title}>
                      {card.title}
                    </h2>
                    <div className="app-card-meta-row">
                      <span>{card.meta}</span>
                      <span className="app-card-heat" style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <Flame size={13} strokeWidth={2.2} />
                        {card.heatLabel}
                      </span>
                    </div>
                    <div className="app-card-id-row">
                      <span>场景扩展方案</span>
                      <span>支持一键换皮</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="saas-pagination-bar">
          <span>
            当前展示 <strong>{totalVisible}</strong> 款互动模板（含{" "}
            <strong>{props.activities.length}</strong>{" "}
            款真实可运行引擎活动），支持零代码在线换皮与真库闭环核销
          </span>
          {(selectedCategory !== "全部" ||
            selectedEngine !== "all" ||
            normalizedQuery.length > 0) && (
            <button
              type="button"
              className="app-btn app-btn-outline"
              onClick={resetFilters}
            >
              重置全部筛选
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
