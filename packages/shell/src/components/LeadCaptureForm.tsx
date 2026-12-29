import { useState, type FormEvent } from "react";
import {
  validateRequiredLeadFields,
  type LeadField,
  type LeadInfo,
  type LeadSubmittedPrizeRecord,
  type NonEmptyLeadFields,
  type PrizeRecordId,
} from "@h5-games/contract";
import { isGameApiError } from "../api-client.js";
import {
  formatLeadFieldLabel,
  formatLeadFieldPlaceholder,
  formatLeadIssueMessage,
} from "../format.js";

export interface LeadCaptureFormProps {
  readonly recordId: PrizeRecordId;
  readonly prizeName: string;
  readonly requiredFields: NonEmptyLeadFields;
  readonly onSubmitLead: (
    recordId: PrizeRecordId,
    lead: LeadInfo,
  ) => Promise<LeadSubmittedPrizeRecord>;
  readonly onSuccess: (record: LeadSubmittedPrizeRecord) => void;
  readonly onCancel?: () => void;
}

interface LeadFormDraft {
  readonly name: string;
  readonly phone: string;
  readonly address: string;
  readonly wechatId: string;
}

const EMPTY_DRAFT: LeadFormDraft = {
  name: "",
  phone: "",
  address: "",
  wechatId: "",
};

export function LeadCaptureForm(props: LeadCaptureFormProps) {
  const [draft, setDraft] = useState<LeadFormDraft>(EMPTY_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<LeadField, string>>>(
    {},
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFieldChange = (field: LeadField, value: string): void => {
    setDraft((prev) => ({
      ...prev,
      [field]: value,
    }));
    setFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setSubmitError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const candidate: {
      name?: string;
      phone?: string;
      address?: string;
      wechatId?: string;
    } = {};
    for (const field of props.requiredFields) {
      candidate[field] = draft[field];
    }

    const validation = validateRequiredLeadFields(candidate, props.requiredFields);
    if (!validation.ok) {
      const nextErrors: Partial<Record<LeadField, string>> = {};
      for (const issue of validation.issues) {
        nextErrors[issue.field] = formatLeadIssueMessage(issue);
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const submittedRecord = await props.onSubmitLead(
        props.recordId,
        validation.lead,
      );
      props.onSuccess(submittedRecord);
    } catch (err) {
      const message = isGameApiError(err)
        ? err.apiError.message
        : err instanceof Error
          ? err.message
          : "领奖信息提交失败，请重试";
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      className="h5s-lead-form"
      data-testid="lead-form"
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
    >
      <div className="h5s-lead-hint">
        请填写「{props.prizeName}」的领奖信息，工作人员将尽快为您安排发奖
      </div>

      {props.requiredFields.map((field) => {
        const errorText = fieldErrors[field];
        const inputType = field === "phone" ? "tel" : "text";
        const isMultiline = field === "address";
        const fieldId = `lead-${props.recordId}-${field}`;

        return (
          <div className="h5s-form-field" key={field}>
            <label className="h5s-form-label" htmlFor={fieldId}>
              {formatLeadFieldLabel(field)}
              <span className="h5s-form-required">*</span>
            </label>
            {isMultiline ? (
              <textarea
                id={fieldId}
                data-testid={`lead-input-${field}`}
                className={`h5s-input h5s-textarea${errorText ? " h5s-input-error" : ""}`}
                rows={2}
                value={draft[field]}
                placeholder={formatLeadFieldPlaceholder(field)}
                disabled={submitting}
                onChange={(e) => handleFieldChange(field, e.target.value)}
              />
            ) : (
              <input
                id={fieldId}
                data-testid={`lead-input-${field}`}
                type={inputType}
                className={`h5s-input${errorText ? " h5s-input-error" : ""}`}
                value={draft[field]}
                placeholder={formatLeadFieldPlaceholder(field)}
                disabled={submitting}
                onChange={(e) => handleFieldChange(field, e.target.value)}
              />
            )}
            {errorText ? <span className="h5s-field-error">{errorText}</span> : null}
          </div>
        );
      })}

      {submitError ? (
        <div className="h5s-alert-error" role="alert">
          {submitError}
        </div>
      ) : null}

      <div className="h5s-form-actions">
        <button
          type="submit"
          className="h5s-btn h5s-btn-primary h5s-btn-block"
          data-testid="lead-submit-btn"
          disabled={submitting}
        >
          {submitting ? "正在提交..." : "提交领奖信息"}
        </button>
        {props.onCancel ? (
          <button
            type="button"
            className="h5s-btn h5s-btn-ghost h5s-btn-block"
            disabled={submitting}
            onClick={props.onCancel}
          >
            稍后在「我的奖品」中填写
          </button>
        ) : null}
      </div>
    </form>
  );
}
