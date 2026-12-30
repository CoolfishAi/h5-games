const BASE_URL = import.meta.env.BASE_URL ?? "/";

export function assetUrl(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) {
    return path;
  }
  const normalizedBase = BASE_URL.endsWith("/") ? BASE_URL : `${BASE_URL}/`;
  return normalizedBase === "/" ? path : `${normalizedBase}${path.slice(1)}`;
}

export function rewriteAssetsDeep<T>(value: T): T {
  if (typeof value === "string") {
    return (value.startsWith("/assets/") ? assetUrl(value) : value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteAssetsDeep(item)) as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = rewriteAssetsDeep(v);
    }
    return out as T;
  }
  return value;
}
