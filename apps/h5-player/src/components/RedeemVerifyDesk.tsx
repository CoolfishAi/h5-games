import { useState, type FormEvent } from "react";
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

export function RedeemVerifyDesk(props: RedeemVerifyDeskProps) {
  const [codeInput, setCodeInput] = useState("");
  const [operatorId, setOperatorId] = useState("staff-01");
  const [adminKey, setAdminKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [latestResult, setLatestResult] = useState<VerifyAttempt | null>(null);
  const [history, setHistory] = useState<readonly VerifyAttempt[]>([]);

  const normalizedPreview = codeInput.trim().toUpperCase();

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
        message: "兑换码格式不正确（需 4-64 位大写字母/数字/连字符，如 CF-XXXX-XXXX）",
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
      setHistory((prev) => [attempt, ...prev].slice(0, 10));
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
      setHistory((prev) => [attempt, ...prev].slice(0, 10));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="app-desk-shell">
      <div className="app-desk-card">
        <div className="app-desk-head">
          <span className="app-desk-kicker">PHASE 1 完整闭环验证</span>
          <h2 className="app-desk-title">线下 / 客服兑换码核销台</h2>
          <p className="app-desk-desc">
            输入玩家中奖后复制的兑换码，调用{" "}
            <code>POST /api/admin/redeem/verify</code>{" "}
            完成一次性防重放核销。
          </p>
        </div>

        <form className="app-desk-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="app-field">
            <label className="app-field-label" htmlFor="redeem-code-input">
              玩家兑换码
            </label>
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
            <label className="app-field-label" htmlFor="operator-id-input">
              核销员 ID
            </label>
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
            <label className="app-field-label" htmlFor="admin-key-input">
              管理员核销密钥
            </label>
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
                <span className="app-verify-tag app-verify-tag-ok">
                  ✓ 核销成功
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
                <span className="app-verify-tag app-verify-tag-fail">
                  ✕ 核销未通过
                </span>
                <code className="app-verify-code">{latestResult.errorCode}</code>
              </div>
              <p className="app-verify-err-msg">
                兑换码 <strong>{latestResult.codeInput}</strong>：
                {latestResult.message}
              </p>
            </div>
          )
        ) : null}

        {history.length > 0 ? (
          <div className="app-verify-history">
            <h3 className="app-history-title">本次操作记录</h3>
            <div className="app-history-list">
              {history.map((item) =>
                item.kind === "success" ? (
                  <div className="app-history-row" key={item.id}>
                    <span className="app-history-pill app-verify-tag-ok">
                      成功
                    </span>
                    <code>{item.record.redeemCode}</code>
                    <span className="app-history-meta">
                      {item.record.prizeName}
                    </span>
                  </div>
                ) : (
                  <div className="app-history-row" key={item.id}>
                    <span className="app-history-pill app-verify-tag-fail">
                      拦截
                    </span>
                    <code>{item.codeInput}</code>
                    <span className="app-history-meta">{item.message}</span>
                  </div>
                ),
              )}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
