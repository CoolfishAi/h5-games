import type {
  HostEnv,
  LeadField,
  LeadValidationIssue,
} from "@h5-games/contract";

const HOST_ENV_LABELS: Readonly<Record<HostEnv, string>> = {
  wechat: "微信",
  wecom: "企微",
  douyin: "抖音",
  company_app: "公司App",
  browser: "H5",
};

const LEAD_FIELD_LABELS: Readonly<Record<LeadField, string>> = {
  name: "姓名",
  phone: "手机号",
  address: "收货地址",
  wechatId: "微信号",
};

const LEAD_FIELD_PLACEHOLDERS: Readonly<Record<LeadField, string>> = {
  name: "请输入真实姓名",
  phone: "请输入 11 位联系手机号",
  address: "请输入省市区及详细收货地址",
  wechatId: "请输入用于发奖联系的微信号",
};

export function formatHostEnvLabel(env: HostEnv): string {
  return HOST_ENV_LABELS[env];
}

export function formatLeadFieldLabel(field: LeadField): string {
  return LEAD_FIELD_LABELS[field];
}

export function formatLeadFieldPlaceholder(field: LeadField): string {
  return LEAD_FIELD_PLACEHOLDERS[field];
}

export function formatLeadIssueMessage(issue: LeadValidationIssue): string {
  const label = formatLeadFieldLabel(issue.field);
  if (issue.reason === "missing") {
    return `请填写${label}`;
  }
  return `${label}格式不正确，请核对`;
}

export function formatCountdownMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const seconds = clamped / 1000;
  return `${seconds.toFixed(1)}s`;
}

export function formatIsoDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback for restricted mobile webviews.
    }
  }
  if (typeof document === "undefined") {
    return false;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "readonly");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}
