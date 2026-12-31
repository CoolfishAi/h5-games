export interface BuildCEndShareUrlOptions {
  readonly origin?: string;
  readonly baseUrl?: string;
  readonly mockApi?: boolean;
}

export function buildCEndShareUrl(
  activityId: string,
  options: BuildCEndShareUrlOptions = {},
): string {
  const rawOrigin =
    options.origin ??
    (typeof window !== "undefined" ? window.location.origin : "");
  const origin = rawOrigin.replace(/\/+$/, "");
  const rawBase = options.baseUrl ?? import.meta.env.BASE_URL ?? "/";
  const cleanedBase = rawBase
    .trim()
    .replace(/^\.(?:\/+|$)/, "")
    .replace(/^\/+|\/+$/g, "");
  const normalizedBase = cleanedBase ? `/${cleanedBase}/` : "/";
  const mockApi =
    options.mockApi ?? import.meta.env.VITE_MOCK_API === "true";
  const entryPath = mockApi ? "player.html" : "";
  return `${origin}${normalizedBase}${entryPath}?activity=${encodeURIComponent(activityId)}`;
}
