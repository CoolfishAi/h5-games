import { useState, type FormEvent } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import {
  RedeemCodeSchema,
  type RedeemedPrizeRecord,
} from "@h5-games/contract";
import {
  formatIsoDateTime,
  isGameApiError,
  type GameApiClient,
} from "@h5-games/shell";

export interface RedeemVerifyDeskProps {
  readonly api: GameApiClient;
}

type VerifyAttempt =
  | {
      readonly kind: "success";
      readonly id: string;
      readonly record: RedeemedPrizeRecord;
    }
  | {
      readonly kind: "error";
      readonly id: string;
      readonly codeInput: string;
      readonly errorCode: string;
      readonly message: string;
    };

type HistoryFilter = "all" | "success" | "error";

export function RedeemVerifyDesk(props: RedeemVerifyDeskProps) {
  const [codeInput, setCodeInput] = useState("");
  const [operatorId, setOperatorId] = useState("staff-01");
  const [adminKey, setAdminKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [latestResult, setLatestResult] = useState<VerifyAttempt | null>(null);
  const [history, setHistory] = useState<readonly VerifyAttempt[]>([]);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");

  const normalizedPreview = codeInput.trim().toUpperCase();

  const successCount = history.filter((item) => item.kind === "success").length;
  const errorCount = history.filter((item) => item.kind === "error").length;

  const visibleHistory = history.filter((item) => {
    if (historyFilter === "all") {
      return true;
    }
    return item.kind === historyFilter;
  });

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const parsedCode = RedeemCodeSchema.safeParse(normalizedPreview);
    if (!parsedCode.success) {
      const invalidAttempt: VerifyAttempt = {
        kind: "error",
        id: `${Date.now()}`,
        codeInput: normalizedPreview || "(空)",
        errorCode: "BAD_REQUEST",
        message:
          "兑换码格式不正确（需 4-64 位大写字母/数字/连字符，如 CF-XXXX-XXXX）",
      };
      setLatestResult(invalidAttempt);
      return;
    }

    const trimmedOperator = operatorId.trim();
    if (trimmedOperator.length === 0) {
      setLatestResult({
        kind: "error",
        id: `${Date.now()}`,
        codeInput: parsedCode.data,
        errorCode: "BAD_REQUEST",
        message: "请填写核销员 ID",
      });
      return;
    }

    const trimmedAdminKey = adminKey.trim();
    if (trimmedAdminKey.length === 0) {
      setLatestResult({
        kind: "error",
        id: `${Date.now()}`,
        codeInput: parsedCode.data,
        errorCode: "UNAUTHORIZED",
        message: "请填写管理员核销密钥（ADMIN_API_KEY）",
      });
      return;
    }

    setSubmitting(true);
    try {
      const response = await props.api.verifyRedeem(
        {
          code: parsedCode.data,
          operatorId: trimmedOperator,
        },
        { adminKey: trimmedAdminKey },
      );
      const attempt: VerifyAttempt = {
        kind: "success",
        id: `${Date.now()}-${response.record.recordId}`,
        record: response.record,
      };
      setLatestResult(attempt);
      setHistory((prev) => [attempt, ...prev].slice(0, 20));
      setCodeInput("");
    } catch (err) {
      const attempt: VerifyAttempt = {
        kind: "error",
        id: `${Date.now()}-${parsedCode.data}`,
        codeInput: parsedCode.data,
        errorCode: isGameApiError(err) ? err.code : "INTERNAL_ERROR",
        message: isGameApiError(err)
          ? err.apiError.message
          : err instanceof Error
            ? err.message
            : "核销请求失败，请确认后端 API 已启动",
      };
      setLatestResult(attempt);
      setHistory((prev) => [attempt, ...prev].slice(0, 20));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="app-desk-shell">
      <div className="saas-desk-header">
        <div>
          <span className="app-desk-kicker">
            PHASE 1 完整闭环验证 · 一次性防重放核销
          </span>
          <h1 className="app-desk-title">线下 / 客服兑换码核销台</h1>
        </div>
        <div className="saas-endpoint-pill">
          <span className="saas-telemetry-dot" aria-hidden="true" />
          <span>POST /api/admin/redeem/verify</span>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="saas-kpi-grid">
        <div className="saas-kpi-card">
          <span className="saas-kpi-label">本会话成功核销</span>
          <span className="saas-kpi-val">{successCount} 笔</span>
          <span className="saas-kpi-sub saas-kpi-sub-ok">
            原子事务确认 · 不可重复使用
          </span>
        </div>
        <div className="saas-kpi-card">
          <span className="saas-kpi-label">已拦截异常 / 重放</span>
          <span className="saas-kpi-val">{errorCount} 次</span>
          <span className="saas-kpi-sub saas-kpi-sub-danger">
            100% 防重放与密钥鉴权保护
          </span>
        </div>
        <div className="saas-kpi-card">
          <span className="saas-kpi-label">累计核验请求</span>
          <span className="saas-kpi-val">{history.length} 次</span>
          <span className="saas-kpi-sub saas-kpi-sub-brand">
            实时写入右侧操作流水
          </span>
        </div>
        <div className="saas-kpi-card">
          <span className="saas-kpi-label">安全保护机制</span>
          <span className="saas-kpi-val">HMAC + 限流</span>
          <span className="saas-kpi-sub saas-kpi-sub-violet">
            PostgreSQL 行锁 · 生产 Fail-Closed
          </span>
        </div>
      </div>

      {/* 2-Column Main Console */}
      <div className="saas-desk-two-col">
        {/* Left: Verification Form & Live Result Banner */}
        <div className="app-desk-card">
          <div>
            <h2 className="saas-card-heading">输入兑换码并核销</h2>
            <p className="app-desk-desc" style={{ marginTop: 6 }}>
              输入玩家中奖后复制的 4-64 位兑换码，提交服务端{" "}
              <code>ADMIN_API_KEY</code> 完成一次性防重放核销。
            </p>
          </div>

          <form
            className="app-desk-form"
            onSubmit={(e) => void handleSubmit(e)}
          >
            <div className="app-field">
              <div className="app-field-label-row">
                <label className="app-field-label" htmlFor="redeem-code-input">
                  玩家兑换码
                </label>
                <span className="app-field-hint">
                  自动转大写，格式：CF-XXXX-XXXX
                </span>
              </div>
              <input
                id="redeem-code-input"
                data-testid="redeem-code-input"
                type="text"
                className="app-field-input app-field-input-mono"
                placeholder="例如：CF-8X92-K4M1"
                value={codeInput}
                disabled={submitting}
                onChange={(e) => setCodeInput(e.target.value)}
              />
            </div>

            <div className="app-field">
              <div className="app-field-label-row">
                <label className="app-field-label" htmlFor="operator-id-input">
                  核销员 ID
                </label>
                <span className="app-field-hint">记录至核销流水便于门店对账</span>
              </div>
              <input
                id="operator-id-input"
                data-testid="redeem-operator-input"
                type="text"
                className="app-field-input"
                placeholder="例如：staff-01"
                value={operatorId}
                disabled={submitting}
                onChange={(e) => setOperatorId(e.target.value)}
              />
            </div>

            <div className="app-field">
              <div className="app-field-label-row">
                <label className="app-field-label" htmlFor="admin-key-input">
                  管理员核销密钥 (ADMIN_API_KEY)
                </label>
                <span className="app-field-hint">仅随请求发送，前端绝不落盘</span>
              </div>
              <input
                id="admin-key-input"
                data-testid="redeem-admin-key-input"
                type="password"
                autoComplete="off"
                className="app-field-input app-field-input-mono"
                placeholder="输入服务端 ADMIN_API_KEY"
                value={adminKey}
                disabled={submitting}
                onChange={(e) => setAdminKey(e.target.value)}
              />
            </div>

            <button
              type="submit"
              data-testid="redeem-submit-btn"
              className="app-btn app-btn-primary app-btn-full"
              disabled={submitting}
            >
              {submitting ? "正在核验..." : "立即核销兑换码"}
            </button>
          </form>

          {latestResult ? (
            latestResult.kind === "success" ? (
              <div
                className="app-verify-banner app-verify-ok"
                role="status"
                data-testid="redeem-result-banner"
                data-verify-status="success"
              >
                <div className="app-verify-banner-head">
                  <span className="app-verify-tag app-verify-tag-ok" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <CircleCheck size={14} strokeWidth={2.2} />
                    核销成功
                  </span>
                  <code className="app-verify-code">
                    {latestResult.record.redeemCode}
                  </code>
                </div>
                <div className="app-verify-grid">
                  <div>
                    <span className="app-verify-k">奖品名称</span>
                    <strong className="app-verify-v">
                      {latestResult.record.prizeName}
                    </strong>
                  </div>
                  <div>
                    <span className="app-verify-k">中奖记录 ID</span>
                    <span className="app-verify-v">
                      {latestResult.record.recordId}
                    </span>
                  </div>
                  <div>
                    <span className="app-verify-k">参与用户</span>
                    <span className="app-verify-v">
                      {latestResult.record.participantId}
                    </span>
                  </div>
                  <div>
                    <span className="app-verify-k">核销员 / 时间</span>
                    <span className="app-verify-v">
                      {latestResult.record.operatorId} ·{" "}
                      {formatIsoDateTime(latestResult.record.redeemedAt)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="app-verify-banner app-verify-fail"
                role="alert"
                data-testid="redeem-result-banner"
                data-verify-status="error"
                data-error-code={latestResult.errorCode}
              >
                <div className="app-verify-banner-head">
                  <span className="app-verify-tag app-verify-tag-fail" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <CircleX size={14} strokeWidth={2.2} />
                    核销未通过
                  </span>
                  <code className="app-verify-code">
                    {latestResult.errorCode}
                  </code>
                </div>
                <p className="app-verify-err-msg">
                  兑换码 <strong>{latestResult.codeInput}</strong>：
                  {latestResult.message}
                </p>
              </div>
            )
          ) : null}
        </div>

        {/* Right: Live Verification Audit Log */}
        <div className="app-desk-card">
          <div className="app-verify-history-head">
            <h2 className="saas-card-heading">本次操作记录 &amp; 核销流水</h2>
            <span className="app-field-hint">最近 20 条</span>
          </div>

          <div className="saas-chip-row">
            <button
              type="button"
              className={`saas-filter-chip${historyFilter === "all" ? " saas-filter-chip-active" : ""}`}
              onClick={() => setHistoryFilter("all")}
            >
              全部 ({history.length})
            </button>
            <button
              type="button"
              className={`saas-filter-chip${historyFilter === "success" ? " saas-filter-chip-active" : ""}`}
              onClick={() => setHistoryFilter("success")}
            >
              核销成功 ({successCount})
            </button>
            <button
              type="button"
              className={`saas-filter-chip${historyFilter === "error" ? " saas-filter-chip-active" : ""}`}
              onClick={() => setHistoryFilter("error")}
            >
              异常拦截 ({errorCount})
            </button>
          </div>

          {visibleHistory.length === 0 ? (
            <div className="app-history-empty">
              暂无操作记录。在左侧输入玩家兑换码与服务端密钥后，核销成功或防重放拦截结果将实时记录于此。
            </div>
          ) : (
            <div className="app-history-list">
              {visibleHistory.map((item) =>
                item.kind === "success" ? (
                  <div className="app-history-row" key={item.id}>
                    <div className="app-history-top">
                      <div className="app-history-left">
                        <span className="app-history-pill app-verify-tag-ok">
                          成功
                        </span>
                        <code className="app-history-code">
                          {item.record.redeemCode}
                        </code>
                      </div>
                      <span className="app-field-hint">
                        {item.record.operatorId} ·{" "}
                        {formatIsoDateTime(item.record.redeemedAt).slice(11, 19)}
                      </span>
                    </div>
                    <span className="app-history-meta">
                      {item.record.prizeName}
                    </span>
                  </div>
                ) : (
                  <div className="app-history-row" key={item.id}>
                    <div className="app-history-top">
                      <div className="app-history-left">
                        <span className="app-history-pill app-verify-tag-fail">
                          拦截
                        </span>
                        <code className="app-history-code">
                          {item.codeInput}
                        </code>
                      </div>
                      <span className="app-field-hint">{item.errorCode}</span>
                    </div>
                    <span className="app-history-meta app-history-meta-fail">
                      {item.message}
                    </span>
                  </div>
                ),
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
