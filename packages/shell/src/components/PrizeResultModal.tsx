import { useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import type {
  DrawResponse,
  LeadInfo,
  LeadSubmittedPrizeRecord,
  PrizeRecord,
  PrizeRecordId,
} from "@h5-games/contract";
import {
  copyTextToClipboard,
  formatIsoDateTime,
  formatLeadFieldLabel,
} from "../format.js";
import { LeadCaptureForm } from "./LeadCaptureForm.js";
import { PrizeThumb } from "./PrizeThumb.js";

export interface PrizeResultModalProps {
  readonly draw: DrawResponse;
  readonly remainingPlaysToday: number;
  readonly onSubmitLead: (
    recordId: PrizeRecordId,
    lead: LeadInfo,
  ) => Promise<LeadSubmittedPrizeRecord>;
  readonly onLeadSubmitted: (record: LeadSubmittedPrizeRecord) => void;
  readonly onOpenMyPrizes: () => void;
  readonly onClose: () => void;
}

function renderSubmittedLeadSummary(record: LeadSubmittedPrizeRecord) {
  const entries = record.requiredFields
    .map((field) => {
      const value = record.lead[field];
      return value ? { field, value } : null;
    })
    .filter((item): item is { field: LeadSubmittedPrizeRecord["requiredFields"][number]; value: string } => item !== null);

  return (
    <div className="h5s-submitted-box">
      <div className="h5s-submitted-badge">
        <Check size={14} strokeWidth={2.5} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
        领奖信息已登记
      </div>
      <div className="h5s-submitted-list">
        {entries.map((entry) => (
          <div className="h5s-submitted-row" key={entry.field}>
            <span className="h5s-submitted-key">
              {formatLeadFieldLabel(entry.field)}
            </span>
            <span className="h5s-submitted-val">{entry.value}</span>
          </div>
        ))}
      </div>
      <div className="h5s-submitted-time">
        提交时间：{formatIsoDateTime(record.submittedAt)}
      </div>
    </div>
  );
}

export function PrizeResultModal(props: PrizeResultModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async (code: string): Promise<void> => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const renderWinBody = (record: PrizeRecord) => {
    switch (record.status) {
      case "issued": {
        return (
          <div className="h5s-result-body">
            <div className="h5s-result-ribbon">恭喜中奖</div>
            <PrizeThumb
              src={record.prizeImageUrl}
              alt={record.prizeName}
              size="lg"
              testId="prize-result-thumb"
            />
            <h3 className="h5s-result-title" data-testid="prize-result-title">
              {record.prizeName}
            </h3>
            <div className="h5s-redeem-card">
              <div className="h5s-redeem-label">专属兑换码</div>
              <div className="h5s-redeem-code" data-testid="prize-redeem-code">
                {record.redeemCode}
              </div>
              <button
                type="button"
                className="h5s-btn h5s-btn-gold h5s-btn-sm"
                onClick={() => void handleCopyCode(record.redeemCode)}
              >
                {copied ? (
                  <>
                    <Check size={14} strokeWidth={2.5} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
                    已复制兑换码
                  </>
                ) : (
                  "一键复制兑换码"
                )}
              </button>
            </div>
            <div className="h5s-redeem-meta">
              <p className="h5s-redeem-instruction">{record.instructions}</p>
              <p className="h5s-redeem-expiry">
                有效期至：{formatIsoDateTime(record.expiresAt)}
              </p>
            </div>
            <div className="h5s-modal-footer-actions">
              <button
                type="button"
                className="h5s-btn h5s-btn-primary h5s-btn-block"
                data-testid="prize-close-btn"
                onClick={props.onClose}
              >
                {props.remainingPlaysToday > 0 ? "开心收下，继续参与" : "开心收下"}
              </button>
              <button
                type="button"
                className="h5s-btn h5s-btn-ghost h5s-btn-block"
                data-testid="prize-open-my-prizes-btn"
                onClick={props.onOpenMyPrizes}
              >
                查看我的奖品
              </button>
            </div>
          </div>
        );
      }

      case "pending_lead": {
        return (
          <div className="h5s-result-body">
            <div className="h5s-result-ribbon">恭喜中奖</div>
            <PrizeThumb
              src={record.prizeImageUrl}
              alt={record.prizeName}
              size="lg"
              testId="prize-result-thumb"
            />
            <h3 className="h5s-result-title" data-testid="prize-result-title">
              {record.prizeName}
            </h3>
            <LeadCaptureForm
              recordId={record.recordId}
              prizeName={record.prizeName}
              requiredFields={record.requiredFields}
              onSubmitLead={props.onSubmitLead}
              onSuccess={props.onLeadSubmitted}
              onCancel={props.onClose}
            />
          </div>
        );
      }

      case "lead_submitted": {
        return (
          <div className="h5s-result-body">
            <div className="h5s-result-ribbon h5s-result-ribbon-ok">
              登记成功
            </div>
            <PrizeThumb
              src={record.prizeImageUrl}
              alt={record.prizeName}
              size="lg"
              testId="prize-result-thumb"
            />
            <h3 className="h5s-result-title">{record.prizeName}</h3>
            {renderSubmittedLeadSummary(record)}
            <div className="h5s-modal-footer-actions">
              <button
                type="button"
                className="h5s-btn h5s-btn-primary h5s-btn-block"
                onClick={props.onClose}
              >
                完成并返回活动
              </button>
              <button
                type="button"
                className="h5s-btn h5s-btn-ghost h5s-btn-block"
                onClick={props.onOpenMyPrizes}
              >
                查看我的奖品
              </button>
            </div>
          </div>
        );
      }

      case "redeemed": {
        return (
          <div className="h5s-result-body">
            <div className="h5s-result-ribbon h5s-result-ribbon-ok">已核销</div>
            <PrizeThumb
              src={record.prizeImageUrl}
              alt={record.prizeName}
              size="lg"
              testId="prize-result-thumb"
            />
            <h3 className="h5s-result-title">{record.prizeName}</h3>
            <p className="h5s-result-desc">
              核销时间：{formatIsoDateTime(record.redeemedAt)}（核销员：
              {record.operatorId}）
            </p>
            <button
              type="button"
              className="h5s-btn h5s-btn-primary h5s-btn-block"
              onClick={props.onClose}
            >
              返回活动
            </button>
          </div>
        );
      }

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
      data-testid="prize-result-modal"
      data-outcome={props.draw.outcome.kind}
      data-prize-status={
        props.draw.outcome.kind === "win"
          ? props.draw.outcome.record.status
          : "miss"
      }
    >
      <div className="h5s-modal-card h5s-result-modal">
        <button
          type="button"
          className="h5s-modal-close"
          data-testid="prize-modal-dismiss-btn"
          aria-label="关闭弹窗"
          onClick={props.onClose}
        >
          <X size={18} strokeWidth={2.2} />
        </button>

        {props.draw.outcome.kind === "miss" ? (
          <div className="h5s-result-body">
            <div className="h5s-miss-emblem" aria-hidden="true">
              <Sparkles size={28} strokeWidth={2} />
            </div>
            <h3 className="h5s-result-title" data-testid="prize-result-title">
              {props.draw.outcome.prizeName}
            </h3>
            <p className="h5s-result-desc">{props.draw.outcome.message}</p>
            <div className="h5s-modal-footer-actions">
              <button
                type="button"
                className="h5s-btn h5s-btn-primary h5s-btn-block"
                data-testid="prize-close-btn"
                onClick={props.onClose}
              >
                {props.remainingPlaysToday > 0
                  ? `再试一次（剩余 ${props.remainingPlaysToday} 次）`
                  : "知道了"}
              </button>
            </div>
          </div>
        ) : (
          renderWinBody(props.draw.outcome.record)
        )}
      </div>
    </div>
  );
}
