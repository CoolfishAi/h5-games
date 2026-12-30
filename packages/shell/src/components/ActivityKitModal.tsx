import { useEffect, useState } from "react";
import { Check, Medal, X } from "lucide-react";
import type {
  ActivitySnapshot,
  LeadInfo,
  LeadSubmittedPrizeRecord,
  LeaderboardResponse,
  MyPrizesResponse,
  PendingLeadPrizeRecord,
  PrizeInventoryItem,
  PrizeRecord,
  PrizeRecordId,
} from "@h5-games/contract";
import { isGameApiError, type GameApiClient } from "../api-client.js";
import {
  copyTextToClipboard,
  formatIsoDateTime,
  formatLeadFieldLabel,
} from "../format.js";
import { LeadCaptureForm } from "./LeadCaptureForm.js";
import { PrizeThumb } from "./PrizeThumb.js";

export type ActivityKitTab = "info" | "leaderboard" | "prizes";

export interface ActivityKitModalProps {
  readonly initialTab: ActivityKitTab;
  readonly activity: ActivitySnapshot;
  readonly prizeInventory: readonly PrizeInventoryItem[];
  readonly api: GameApiClient;
  readonly onSubmitLead: (
    recordId: PrizeRecordId,
    lead: LeadInfo,
  ) => Promise<LeadSubmittedPrizeRecord>;
  readonly onClose: () => void;
}

function getStockBadgeText(
  prizeKind: ActivitySnapshot["prizes"][number]["kind"],
  inventoryItem: PrizeInventoryItem | undefined,
): { readonly label: string; readonly depleted: boolean } {
  if (prizeKind === "none" || !inventoryItem || inventoryItem.remainingStock === null) {
    return { label: "不限量", depleted: false };
  }
  if (inventoryItem.remainingStock <= 0) {
    return { label: "已领完", depleted: true };
  }
  return { label: `剩余 ${inventoryItem.remainingStock} 份`, depleted: false };
}

export function ActivityKitModal(props: ActivityKitModalProps) {
  const [activeTab, setActiveTab] = useState<ActivityKitTab>(props.initialTab);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(
    null,
  );
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  const [myPrizes, setMyPrizes] = useState<MyPrizesResponse | null>(null);
  const [prizesLoading, setPrizesLoading] = useState(false);
  const [prizesError, setPrizesError] = useState<string | null>(null);

  const [copiedRecordId, setCopiedRecordId] = useState<string | null>(null);
  const [editingLeadRecord, setEditingLeadRecord] =
    useState<PendingLeadPrizeRecord | null>(null);

  const inventoryMap = new Map(
    props.prizeInventory.map((item) => [item.prizeId, item]),
  );

  const fetchLeaderboard = async (): Promise<void> => {
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const data = await props.api.getLeaderboard(props.activity.activityId);
      setLeaderboard(data);
    } catch (err) {
      setLeaderboardError(
        isGameApiError(err) ? err.apiError.message : "排行榜加载失败，请重试",
      );
    } finally {
      setLeaderboardLoading(false);
    }
  };

  const fetchMyPrizes = async (): Promise<void> => {
    setPrizesLoading(true);
    setPrizesError(null);
    try {
      const data = await props.api.getMyPrizes(props.activity.activityId);
      setMyPrizes(data);
    } catch (err) {
      setPrizesError(
        isGameApiError(err) ? err.apiError.message : "奖品列表加载失败，请重试",
      );
    } finally {
      setPrizesLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "leaderboard") {
      void fetchLeaderboard();
    } else if (activeTab === "prizes") {
      void fetchMyPrizes();
    }
  }, [activeTab, props.activity.activityId]);

  const handleCopy = async (recordId: string, code: string): Promise<void> => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopiedRecordId(recordId);
      window.setTimeout(() => {
        setCopiedRecordId((prev) => (prev === recordId ? null : prev));
      }, 2000);
    }
  };

  const handleLeadSaved = (updated: LeadSubmittedPrizeRecord): void => {
    setEditingLeadRecord(null);
    setMyPrizes((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        records: prev.records.map((rec) =>
          rec.recordId === updated.recordId ? updated : rec,
        ),
      };
    });
  };

  const renderPrizeRecordCard = (record: PrizeRecord) => {
    switch (record.status) {
      case "issued":
        return (
          <div
            className="h5s-prize-record"
            data-testid="kit-prize-record"
            data-prize-status="issued"
            key={record.recordId}
          >
            <div className="h5s-prize-record-top">
              <div className="h5s-prize-record-identity">
                <PrizeThumb
                  src={record.prizeImageUrl}
                  alt={record.prizeName}
                  size="sm"
                  testId="kit-record-thumb"
                />
                <strong className="h5s-prize-record-name">
                  {record.prizeName}
                </strong>
              </div>
              <span className="h5s-status-chip h5s-status-issued">待核销</span>
            </div>
            <div className="h5s-prize-record-code-row">
              <code className="h5s-inline-code">{record.redeemCode}</code>
              <button
                type="button"
                className="h5s-btn h5s-btn-gold h5s-btn-xs"
                onClick={() =>
                  void handleCopy(record.recordId, record.redeemCode)
                }
              >
                {copiedRecordId === record.recordId ? (
                  <>
                    <Check size={12} strokeWidth={2.5} style={{ display: "inline", verticalAlign: "-1px", marginRight: 2 }} />
                    已复制
                  </>
                ) : (
                  "复制"
                )}
              </button>
            </div>
            <p className="h5s-prize-record-note">{record.instructions}</p>
            <div className="h5s-prize-record-time">
              有效期至 {formatIsoDateTime(record.expiresAt)}
            </div>
          </div>
        );

      case "pending_lead":
        return (
          <div
            className="h5s-prize-record"
            data-testid="kit-prize-record"
            data-prize-status="pending_lead"
            key={record.recordId}
          >
            <div className="h5s-prize-record-top">
              <div className="h5s-prize-record-identity">
                <PrizeThumb
                  src={record.prizeImageUrl}
                  alt={record.prizeName}
                  size="sm"
                  testId="kit-record-thumb"
                />
                <strong className="h5s-prize-record-name">
                  {record.prizeName}
                </strong>
              </div>
              <span className="h5s-status-chip h5s-status-pending">
                待填领奖信息
              </span>
            </div>
            <div className="h5s-prize-record-time">
              中奖时间：{formatIsoDateTime(record.wonAt)}
            </div>
            <button
              type="button"
              className="h5s-btn h5s-btn-primary h5s-btn-sm h5s-btn-block"
              onClick={() => setEditingLeadRecord(record)}
            >
              立即填写领奖信息
            </button>
          </div>
        );

      case "lead_submitted":
        return (
          <div
            className="h5s-prize-record"
            data-testid="kit-prize-record"
            data-prize-status="lead_submitted"
            key={record.recordId}
          >
            <div className="h5s-prize-record-top">
              <div className="h5s-prize-record-identity">
                <PrizeThumb
                  src={record.prizeImageUrl}
                  alt={record.prizeName}
                  size="sm"
                  testId="kit-record-thumb"
                />
                <strong className="h5s-prize-record-name">
                  {record.prizeName}
                </strong>
              </div>
              <span className="h5s-status-chip h5s-status-submitted">
                已提交信息
              </span>
            </div>
            <div className="h5s-prize-lead-brief">
              {record.requiredFields.map((field) => {
                const value = record.lead[field];
                if (!value) {
                  return null;
                }
                return (
                  <span key={field} className="h5s-prize-lead-item">
                    {formatLeadFieldLabel(field)}：{value}
                  </span>
                );
              })}
            </div>
            <div className="h5s-prize-record-time">
              登记时间：{formatIsoDateTime(record.submittedAt)}
            </div>
          </div>
        );

      case "redeemed":
        return (
          <div
            className="h5s-prize-record"
            data-testid="kit-prize-record"
            data-prize-status="redeemed"
            key={record.recordId}
          >
            <div className="h5s-prize-record-top">
              <div className="h5s-prize-record-identity">
                <PrizeThumb
                  src={record.prizeImageUrl}
                  alt={record.prizeName}
                  size="sm"
                  testId="kit-record-thumb"
                />
                <strong className="h5s-prize-record-name">
                  {record.prizeName}
                </strong>
              </div>
              <span className="h5s-status-chip h5s-status-redeemed">
                已核销
              </span>
            </div>
            {record.redeemCode ? (
              <div className="h5s-prize-record-code-row">
                <code className="h5s-inline-code h5s-inline-code-muted">
                  {record.redeemCode}
                </code>
              </div>
            ) : null}
            <div className="h5s-prize-record-time">
              核销时间：{formatIsoDateTime(record.redeemedAt)} · 核销员{" "}
              {record.operatorId}
            </div>
          </div>
        );

      default: {
        const _exhaustive: never = record;
        return _exhaustive;
      }
    }
  };

  return (
    <div
      className="h5s-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="活动锦囊"
      data-testid="activity-kit-modal"
      data-active-tab={activeTab}
    >
      <div className="h5s-modal-card h5s-kit-modal">
        <div className="h5s-kit-header">
          <h3 className="h5s-kit-title">活动锦囊</h3>
          <button
            type="button"
            className="h5s-modal-close h5s-kit-close"
            data-testid="kit-close-btn"
            aria-label="关闭活动锦囊"
            onClick={props.onClose}
          >
            <X size={18} strokeWidth={2.2} />
          </button>
        </div>

        <div className="h5s-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            data-testid="kit-tab-info"
            aria-selected={activeTab === "info"}
            className={`h5s-tab${activeTab === "info" ? " h5s-tab-active" : ""}`}
            onClick={() => {
              setEditingLeadRecord(null);
              setActiveTab("info");
            }}
          >
            活动说明
          </button>
          <button
            type="button"
            role="tab"
            data-testid="kit-tab-leaderboard"
            aria-selected={activeTab === "leaderboard"}
            className={`h5s-tab${activeTab === "leaderboard" ? " h5s-tab-active" : ""}`}
            onClick={() => {
              setEditingLeadRecord(null);
              setActiveTab("leaderboard");
            }}
          >
            排行榜
          </button>
          <button
            type="button"
            role="tab"
            data-testid="kit-tab-prizes"
            aria-selected={activeTab === "prizes"}
            className={`h5s-tab${activeTab === "prizes" ? " h5s-tab-active" : ""}`}
            onClick={() => setActiveTab("prizes")}
          >
            我的奖品
          </button>
        </div>

        <div className="h5s-kit-body">
          {activeTab === "info" ? (
            <div className="h5s-info-pane">
              <section className="h5s-info-section">
                <h4 className="h5s-section-heading">活动奖品池</h4>
                <div className="h5s-prize-grid">
                  {props.activity.prizes.map((prize) => {
                    const stock = getStockBadgeText(
                      prize.kind,
                      inventoryMap.get(prize.prizeId),
                    );
                    const kindText =
                      prize.kind === "redeem_code"
                        ? "兑换码核销"
                        : prize.kind === "lead_capture"
                          ? "实物/留资发奖"
                          : "幸运参与奖";
                    return (
                      <div className="h5s-prize-tile" key={prize.prizeId}>
                        <PrizeThumb
                          src={prize.imageUrl}
                          alt={prize.name}
                          size="md"
                          testId="kit-prize-thumb"
                        />
                        <div className="h5s-prize-tile-main">
                          <div className="h5s-prize-tile-head">
                            <span className="h5s-prize-tile-name">
                              {prize.name}
                            </span>
                            <span
                              className={`h5s-stock-badge${stock.depleted ? " h5s-stock-empty" : ""}`}
                            >
                              {stock.label}
                            </span>
                          </div>
                          <span className="h5s-prize-tile-kind">{kindText}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="h5s-info-section">
                <h4 className="h5s-section-heading">活动时间</h4>
                <p className="h5s-info-text">
                  {formatIsoDateTime(props.activity.startsAt)} 至{" "}
                  {formatIsoDateTime(props.activity.endsAt)}
                </p>
              </section>

              <section className="h5s-info-section">
                <h4 className="h5s-section-heading">参与规则</h4>
                <ol className="h5s-rules-list">
                  <li>
                    每人每日最多可参与 {props.activity.rules.maxPlaysPerDay} 次。
                  </li>
                  {props.activity.rules.minScoreToDraw !== undefined ? (
                    <li>
                      单局得分达到 {props.activity.rules.minScoreToDraw}{" "}
                      分即可解锁抽奖机会。
                    </li>
                  ) : null}
                  {props.activity.rules.rulesText.map((rule, idx) => (
                    <li key={`${idx}-${rule}`}>{rule}</li>
                  ))}
                </ol>
              </section>
            </div>
          ) : null}

          {activeTab === "leaderboard" ? (
            <div className="h5s-leaderboard-pane">
              {leaderboardLoading ? (
                <div className="h5s-empty-state">正在加载排行榜...</div>
              ) : leaderboardError ? (
                <div className="h5s-empty-state">
                  <p>{leaderboardError}</p>
                  <button
                    type="button"
                    className="h5s-btn h5s-btn-ghost h5s-btn-sm"
                    onClick={() => void fetchLeaderboard()}
                  >
                    重新加载
                  </button>
                </div>
              ) : !leaderboard || leaderboard.entries.length === 0 ? (
                <div className="h5s-empty-state">
                  暂无上榜记录，快来挑战夺得榜首吧！
                </div>
              ) : (
                <>
                  <div className="h5s-rank-list">
                    {leaderboard.entries.map((entry) => {
                      const medal =
                        entry.rank === 1 ? (
                          <Medal size={18} color="#eab308" strokeWidth={2.2} aria-label="第1名" />
                        ) : entry.rank === 2 ? (
                          <Medal size={18} color="#94a3b8" strokeWidth={2.2} aria-label="第2名" />
                        ) : entry.rank === 3 ? (
                          <Medal size={18} color="#d97706" strokeWidth={2.2} aria-label="第3名" />
                        ) : (
                          `#${entry.rank}`
                        );
                      return (
                        <div
                          className={`h5s-rank-row${entry.rank <= 3 ? ` h5s-rank-top-${entry.rank}` : ""}`}
                          key={`${entry.rank}-${entry.participantId}`}
                        >
                          <span className="h5s-rank-badge">{medal}</span>
                          <div className="h5s-rank-user">
                            <span className="h5s-rank-name">
                              {entry.displayName}
                            </span>
                            <span className="h5s-rank-time">
                              {formatIsoDateTime(entry.achievedAt)}
                            </span>
                          </div>
                          <span className="h5s-rank-score">
                            {entry.score} 分
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {leaderboard.self ? (
                    <div className="h5s-rank-self-banner">
                      <span>
                        我的排名：<strong>第 {leaderboard.self.rank} 名</strong>
                      </span>
                      <strong>{leaderboard.self.score} 分</strong>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {activeTab === "prizes" ? (
            <div className="h5s-prizes-pane">
              {editingLeadRecord ? (
                <div className="h5s-inline-lead-panel">
                  <LeadCaptureForm
                    recordId={editingLeadRecord.recordId}
                    prizeName={editingLeadRecord.prizeName}
                    requiredFields={editingLeadRecord.requiredFields}
                    onSubmitLead={props.onSubmitLead}
                    onSuccess={handleLeadSaved}
                    onCancel={() => setEditingLeadRecord(null)}
                  />
                </div>
              ) : prizesLoading ? (
                <div className="h5s-empty-state">正在加载我的奖品...</div>
              ) : prizesError ? (
                <div className="h5s-empty-state">
                  <p>{prizesError}</p>
                  <button
                    type="button"
                    className="h5s-btn h5s-btn-ghost h5s-btn-sm"
                    onClick={() => void fetchMyPrizes()}
                  >
                    重新加载
                  </button>
                </div>
              ) : !myPrizes || myPrizes.records.length === 0 ? (
                <div className="h5s-empty-state">
                  还没有中奖记录，快去参与活动试试手气吧！
                </div>
              ) : (
                <div className="h5s-prize-record-list">
                  {myPrizes.records.map(renderPrizeRecordCard)}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
