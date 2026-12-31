import { useMemo, useState } from "react";
import { BarChart3, CircleX, ExternalLink, RefreshCw } from "lucide-react";
import type {
  ActivityAnalyticsFunnelResponse,
  ActivityId,
  ActivitySummary,
  AnalyticsFunnelStep,
  AnalyticsFunnelStepKey,
} from "@h5-games/contract";
import { formatIsoDateTime, isGameApiError, type GameApiClient } from "@h5-games/shell";

export interface AnalyticsDashboardProps {
  readonly api: GameApiClient;
  readonly activities: readonly ActivitySummary[];
  readonly onSelectActivity: (activityId: ActivityId) => void;
  readonly initialFunnel?: ActivityAnalyticsFunnelResponse | null;
}

export interface AnalyticsKpis {
  readonly totalActivities: number;
  readonly uniqueParticipants: number;
  readonly winRatePercent: number;
  readonly winRateDetail: string;
  readonly fulfillmentRatePercent: number;
  readonly fulfillmentDetail: string;
}

export interface FunnelStageVisual {
  readonly key: AnalyticsFunnelStepKey;
  readonly label: string;
  readonly count: number;
  readonly rateFromInitPercent: number;
  readonly stepConversionPercent: number;
  readonly color: string;
}

const FUNNEL_STAGE_COLORS: readonly string[] = [
  "#2563EB",
  "#3B82F6",
  "#4F46E5",
  "#7C3AED",
  "#A855F7",
  "#EC4899",
  "#F59E0B",
  "#10B981",
];

const DEFAULT_STAGE_LABELS: readonly {
  readonly key: AnalyticsFunnelStepKey;
  readonly label: string;
}[] = [
  { key: "init", label: "浏览初始化" },
  { key: "session", label: "开始参与" },
  { key: "finished", label: "完成挑战" },
  { key: "eligible", label: "达标可抽" },
  { key: "drawn", label: "发起抽奖" },
  { key: "won", label: "成功中奖" },
  { key: "lead_submitted", label: "提交留资" },
  { key: "redeemed", label: "到店核销" },
];

export function computeAnalyticsKpis(
  funnel: ActivityAnalyticsFunnelResponse,
): AnalyticsKpis {
  const byKey = new Map<AnalyticsFunnelStepKey, number>();
  for (const step of funnel.steps) {
    byKey.set(step.key, step.count);
  }
  const initCount = byKey.get("init") ?? 0;
  const drawnCount = byKey.get("drawn") ?? 0;
  const wonCount = byKey.get("won") ?? 0;
  const leadCount = byKey.get("lead_submitted") ?? 0;
  const redeemedCount = byKey.get("redeemed") ?? 0;

  const winDenom = drawnCount > 0 ? drawnCount : initCount;
  const winRatePercent =
    winDenom > 0 ? Math.min(100, (wonCount * 100) / winDenom) : 0;
  const winRateDetail =
    drawnCount > 0
      ? `中奖 ${wonCount} / 抽奖 ${drawnCount}`
      : `中奖 ${wonCount} / 浏览 ${initCount}`;

  const fulfilledCount = leadCount + redeemedCount;
  const fulfillmentRatePercent =
    wonCount > 0 ? Math.min(100, (fulfilledCount * 100) / wonCount) : 0;
  const fulfillmentDetail = `留资 ${leadCount} + 核销 ${redeemedCount} / 中奖 ${wonCount}`;

  return {
    totalActivities: funnel.totalActivities,
    uniqueParticipants: funnel.uniqueParticipants,
    winRatePercent,
    winRateDetail,
    fulfillmentRatePercent,
    fulfillmentDetail,
  };
}

export function buildFunnelStageVisuals(
  steps: readonly AnalyticsFunnelStep[],
): readonly FunnelStageVisual[] {
  const stepByKey = new Map<AnalyticsFunnelStepKey, AnalyticsFunnelStep>();
  for (const step of steps) {
    stepByKey.set(step.key, step);
  }
  const ordered: AnalyticsFunnelStep[] = DEFAULT_STAGE_LABELS.map((def) => {
    const found = stepByKey.get(def.key);
    return (
      found ?? {
        key: def.key,
        label: def.label,
        count: 0,
        rateFromInit: 0,
      }
    );
  });

  return ordered.map((step, index) => {
    const prevCount = index === 0 ? step.count : (ordered[index - 1]?.count ?? 0);
    const stepConversionPercent =
      index === 0
        ? step.count > 0
          ? 100
          : 0
        : prevCount > 0
          ? Math.min(100, (step.count * 100) / prevCount)
          : 0;
    return {
      key: step.key,
      label: step.label,
      count: step.count,
      rateFromInitPercent: Math.min(100, step.rateFromInit * 100),
      stepConversionPercent,
      color: FUNNEL_STAGE_COLORS[index % FUNNEL_STAGE_COLORS.length] ?? "#2563EB",
    };
  });
}

export async function fetchAnalyticsFunnelReport(params: {
  readonly api: GameApiClient;
  readonly activityId: ActivityId | null;
  readonly adminKey: string;
}): Promise<
  | { readonly ok: true; readonly data: ActivityAnalyticsFunnelResponse }
  | { readonly ok: false; readonly message: string }
> {
  const trimmedKey = params.adminKey.trim();
  if (trimmedKey.length === 0) {
    return {
      ok: false,
      message: "请填写管理员密钥（ADMIN_API_KEY）以查询实时转化漏斗",
    };
  }
  try {
    const data = await params.api.getAnalyticsFunnel(params.activityId, {
      adminKey: trimmedKey,
    });
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      message: isGameApiError(err)
        ? `[${err.code}] ${err.apiError.message}`
        : err instanceof Error
          ? err.message
          : "查询漏斗数据失败，请检查后端 API 与管理员密钥",
    };
  }
}

function kindBadgeLabel(kind: "none" | "redeem_code" | "lead_capture"): string {
  switch (kind) {
    case "lead_capture":
      return "留资发奖";
    case "redeem_code":
      return "兑换码核销";
    case "none":
      return "谢谢参与";
  }
}

export function AnalyticsDashboard(props: AnalyticsDashboardProps) {
  const [adminKey, setAdminKey] = useState("");
  const [scopeActivityId, setScopeActivityId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [funnel, setFunnel] = useState<ActivityAnalyticsFunnelResponse | null>(
    props.initialFunnel ?? null,
  );

  const kpis = useMemo(
    () => (funnel ? computeAnalyticsKpis(funnel) : null),
    [funnel],
  );
  const stages = useMemo(
    () => (funnel ? buildFunnelStageVisuals(funnel.steps) : []),
    [funnel],
  );

  const maxStageCount = useMemo(
    () => Math.max(1, ...stages.map((s) => s.count)),
    [stages],
  );

  const handleRefresh = async (): Promise<void> => {
    if (loading) {
      return;
    }
    setLoading(true);
    setError(null);
    const result = await fetchAnalyticsFunnelReport({
      api: props.api,
      activityId:
        scopeActivityId.trim().length > 0
          ? (scopeActivityId as ActivityId)
          : null,
      adminKey,
    });
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setFunnel(result.data);
  };

  // SVG layout constants for tapered 8-stage horizontal funnel
  const svgW = 780;
  const rowH = 44;
  const topPad = 14;
  const svgH = topPad * 2 + rowH * 8;
  const trackLeft = 142;
  const trackWidth = 372;
  const trackCenter = trackLeft + trackWidth / 2;

  return (
    <section className="app-desk-shell" data-testid="analytics-dashboard">
      <div className="saas-desk-header">
        <div>
          <span className="app-desk-kicker">
            COMMERCIAL SAAS · 实时 8 阶段转化漏斗与奖品消耗分析
          </span>
          <h1 className="app-desk-title">活动转化漏斗与数据看板</h1>
        </div>
        <div className="saas-endpoint-pill">
          <span className="saas-telemetry-dot" aria-hidden="true" />
          <span>GET /api/admin/analytics/funnel</span>
        </div>
      </div>

      {/* Query Control Bar */}
      <div className="app-desk-card saas-ops-toolbar-card">
        <div className="saas-ops-toolbar-grid">
          <div className="app-field">
            <div className="app-field-label-row">
              <label className="app-field-label" htmlFor="analytics-admin-key">
                管理员密钥 (ADMIN_API_KEY)
              </label>
              <span className="app-field-hint">仅随请求头发送，绝不落盘</span>
            </div>
            <input
              id="analytics-admin-key"
              data-testid="analytics-admin-key"
              type="password"
              autoComplete="off"
              className="app-field-input app-field-input-mono"
              placeholder="输入服务端 ADMIN_API_KEY（演示模式：demo-admin）"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
            />
          </div>

          <div className="app-field">
            <div className="app-field-label-row">
              <label className="app-field-label" htmlFor="analytics-scope-select">
                统计范围
              </label>
              <span className="app-field-hint">支持全平台汇总或单活动透视</span>
            </div>
            <select
              id="analytics-scope-select"
              data-testid="analytics-scope-select"
              className="app-field-input"
              value={scopeActivityId}
              onChange={(e) => setScopeActivityId(e.target.value)}
            >
              <option value="">全部活动汇总 ({props.activities.length} 个活动)</option>
              {props.activities.map((act) => (
                <option key={act.activityId} value={act.activityId}>
                  {act.title} ({act.activityId})
                </option>
              ))}
            </select>
          </div>

          <div className="saas-ops-toolbar-btns">
            <button
              type="button"
              data-testid="analytics-refresh-btn"
              className="app-btn app-btn-primary saas-btn-icon"
              disabled={loading}
              onClick={() => void handleRefresh()}
            >
              <RefreshCw size={15} strokeWidth={2.2} />
              <span>{loading ? "查询中..." : "查询漏斗数据"}</span>
            </button>
            {scopeActivityId ? (
              <button
                type="button"
                className="app-btn app-btn-outline saas-btn-icon"
                onClick={() =>
                  props.onSelectActivity(scopeActivityId as ActivityId)
                }
              >
                <ExternalLink size={15} strokeWidth={2.2} />
                <span>预览该活动</span>
              </button>
            ) : null}
          </div>
        </div>

        {error ? (
          <div
            className="app-verify-banner app-verify-fail"
            role="alert"
            data-testid="analytics-error-banner"
          >
            <div className="app-verify-banner-head">
              <span className="app-verify-tag app-verify-tag-fail saas-inline-flex">
                <CircleX size={14} strokeWidth={2.2} />
                <span>查询未通过</span>
              </span>
            </div>
            <p className="app-verify-err-msg">{error}</p>
          </div>
        ) : null}
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="saas-kpi-grid" data-testid="analytics-kpi-grid">
        <div className="saas-kpi-card">
          <span className="saas-kpi-label">活跃活动数</span>
          <span className="saas-kpi-val" data-testid="analytics-kpi-activities">
            {kpis ? `${kpis.totalActivities} 个` : "—"}
          </span>
          <span className="saas-kpi-sub saas-kpi-sub-brand">
            {funnel ? funnel.title : "等待查询服务端数据"}
          </span>
        </div>

        <div className="saas-kpi-card">
          <span className="saas-kpi-label">独立参与人数</span>
          <span className="saas-kpi-val" data-testid="analytics-kpi-participants">
            {kpis ? `${kpis.uniqueParticipants} 人` : "—"}
          </span>
          <span className="saas-kpi-sub saas-kpi-sub-ok">
            按 participantId 服务端去重统计
          </span>
        </div>

        <div className="saas-kpi-card">
          <span className="saas-kpi-label">整体中奖率</span>
          <span className="saas-kpi-val" data-testid="analytics-kpi-win-rate">
            {kpis ? `${kpis.winRatePercent.toFixed(1)}%` : "—"}
          </span>
          <span className="saas-kpi-sub saas-kpi-sub-violet">
            {kpis ? kpis.winRateDetail : "中奖人数 / 发起抽奖"}
          </span>
        </div>

        <div className="saas-kpi-card">
          <span className="saas-kpi-label">核销 / 留资完成率</span>
          <span className="saas-kpi-val" data-testid="analytics-kpi-fulfillment">
            {kpis ? `${kpis.fulfillmentRatePercent.toFixed(1)}%` : "—"}
          </span>
          <span className="saas-kpi-sub saas-kpi-sub-ok">
            {kpis ? kpis.fulfillmentDetail : "(留资 + 核销) / 中奖"}
          </span>
        </div>
      </div>

      {funnel === null ? (
        <div className="app-desk-card">
          <div className="app-history-empty saas-analytics-empty">
            <BarChart3 size={28} strokeWidth={1.8} />
            <p>
              请输入管理员密钥（本地/演示环境可使用 <code>demo-admin</code>）并点击{" "}
              <strong>查询漏斗数据</strong>，实时查看 8 阶段转化漏斗与奖品库存消耗。
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Inline SVG 8-Stage Conversion Funnel Chart */}
          <div className="app-desk-card">
            <div className="app-verify-history-head">
              <div>
                <h2 className="saas-card-heading">
                  8 阶段全链路转化漏斗 · {funnel.title}
                </h2>
                <p className="app-desk-desc">
                  基于 PostgreSQL 权威会话与发奖流水实时聚合（统计时间：
                  {formatIsoDateTime(funnel.generatedAt)}）
                </p>
              </div>
              <span className="app-verify-tag app-verify-tag-ok">
                8 Stages Live
              </span>
            </div>

            <div className="saas-funnel-svg-wrap">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="saas-funnel-svg"
                data-testid="analytics-funnel-svg"
                role="img"
                aria-label="8 阶段转化漏斗图"
              >
                {stages.map((stage, idx) => {
                  const y = topPad + idx * rowH;
                  const barH = 30;
                  const minBarW = 44;
                  const ratio = stage.count / maxStageCount;
                  const topW =
                    stage.count > 0
                      ? Math.max(minBarW, Math.round(ratio * trackWidth))
                      : minBarW;
                  const nextStage = stages[idx + 1];
                  const nextRatio = nextStage
                    ? nextStage.count / maxStageCount
                    : ratio * 0.88;
                  const bottomW =
                    nextStage && nextStage.count > 0
                      ? Math.max(minBarW, Math.round(nextRatio * trackWidth))
                      : Math.max(minBarW - 6, Math.round(topW * 0.92));

                  const x1 = trackCenter - topW / 2;
                  const x2 = trackCenter + topW / 2;
                  const x3 = trackCenter + bottomW / 2;
                  const x4 = trackCenter - bottomW / 2;
                  const points = `${x1},${y} ${x2},${y} ${x3},${y + barH} ${x4},${y + barH}`;

                  return (
                    <g key={stage.key} data-stage={stage.key}>
                      <text
                        x={trackLeft - 14}
                        y={y + barH / 2 + 5}
                        textAnchor="end"
                        fill="#111827"
                        fontSize="13"
                        fontWeight="700"
                      >
                        {idx + 1}. {stage.label}
                      </text>
                      <rect
                        x={trackLeft}
                        y={y}
                        width={trackWidth}
                        height={barH}
                        rx="6"
                        fill="#F1F5F9"
                      />
                      <polygon
                        points={points}
                        fill={stage.color}
                        opacity={stage.count > 0 ? 0.92 : 0.28}
                      />
                      <text
                        x={trackCenter}
                        y={y + barH / 2 + 5}
                        textAnchor="middle"
                        fill={stage.count > 0 ? "#FFFFFF" : "#475569"}
                        fontSize="13"
                        fontWeight="800"
                      >
                        {stage.count}
                      </text>
                      <text
                        x={trackLeft + trackWidth + 16}
                        y={y + barH / 2 + 5}
                        textAnchor="start"
                        fill="#111827"
                        fontSize="12"
                        fontWeight="700"
                      >
                        总转化 {stage.rateFromInitPercent.toFixed(1)}%
                      </text>
                      <text
                        x={trackLeft + trackWidth + 132}
                        y={y + barH / 2 + 5}
                        textAnchor="start"
                        fill="#64748B"
                        fontSize="12"
                        fontWeight="600"
                      >
                        {idx === 0
                          ? "基准环节"
                          : `环节转化 ${stage.stepConversionPercent.toFixed(1)}%`}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Prize Inventory & Win/Redeem Breakdown Table */}
          <div className="app-desk-card">
            <div className="app-verify-history-head">
              <h2 className="saas-card-heading">奖品库存消耗与核销明细</h2>
              <span className="app-field-hint">
                共 {funnel.prizeBreakdown.length} 项奖品配置
              </span>
            </div>

            {funnel.prizeBreakdown.length === 0 ? (
              <div className="app-history-empty">
                当前统计范围暂无奖品明细记录。
              </div>
            ) : (
              <div className="saas-matrix-table-wrap">
                <table
                  className="saas-matrix-table"
                  data-testid="analytics-prize-table"
                >
                  <thead>
                    <tr>
                      <th>奖品名称 / ID</th>
                      <th>发奖类型</th>
                      <th>权重</th>
                      <th>剩余 / 总库存</th>
                      <th>中奖次数</th>
                      <th>已核销</th>
                    </tr>
                  </thead>
                  <tbody>
                    {funnel.prizeBreakdown.map((item) => {
                      const hasStock =
                        item.totalStock !== null && item.remainingStock !== null;
                      const stockPct =
                        hasStock && (item.totalStock ?? 0) > 0
                          ? Math.min(
                              100,
                              Math.round(
                                ((item.remainingStock ?? 0) /
                                  (item.totalStock ?? 1)) *
                                  100,
                              ),
                            )
                          : 0;
                      return (
                        <tr key={item.prizeId}>
                          <td>
                            <div className="saas-prize-cell-name">{item.name}</div>
                            <code className="saas-prize-cell-id">{item.prizeId}</code>
                          </td>
                          <td>
                            <span
                              className={`saas-kind-pill saas-kind-pill-${item.kind}`}
                            >
                              {kindBadgeLabel(item.kind)}
                            </span>
                          </td>
                          <td className="saas-num-cell">{item.weight}</td>
                          <td>
                            {hasStock ? (
                              <div className="saas-stock-bar-cell">
                                <span className="saas-num-cell">
                                  {item.remainingStock} / {item.totalStock}
                                </span>
                                <div className="saas-stock-track">
                                  <div
                                    className="saas-stock-fill"
                                    style={{ width: `${stockPct}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="app-field-hint">不限库存</span>
                            )}
                          </td>
                          <td className="saas-num-cell">{item.wonCount}</td>
                          <td className="saas-num-cell">{item.redeemedCount}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
