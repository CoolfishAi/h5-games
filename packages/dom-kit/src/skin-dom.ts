export interface SafeImageOptions {
  readonly alt: string;
  readonly fallbackText: string;
  readonly imgStyle?: string;
  readonly fallbackStyle?: string;
}

export interface SafeImageHandle {
  readonly img: HTMLImageElement;
  readonly fallback: HTMLDivElement;
  setSrc(url: string): void;
  setFallbackStyle(styles: {
    readonly background?: string;
    readonly borderColor?: string;
    readonly color?: string;
  }): void;
  destroy(): void;
}

function toKebabCase(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

export function pickSkinToken(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function bindSkinCssVars(
  target: HTMLElement,
  skin: Readonly<Record<string, string>>,
  prefix = "--h5-",
): void {
  for (const [key, raw] of Object.entries(skin)) {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const varName = `${prefix}${toKebabCase(key)}`;
    if (typeof target.style.setProperty === "function") {
      target.style.setProperty(varName, trimmed);
    }
  }
  const primary = skin["themePrimary"]?.trim();
  const accent = skin["accentColor"]?.trim();
  if (primary) {
    target.setAttribute("data-skin-primary", primary);
  }
  if (accent) {
    target.setAttribute("data-skin-accent", accent);
  }
}

export function createSafeImage(
  doc: Document,
  options: SafeImageOptions,
): SafeImageHandle {
  const img = doc.createElement("img");
  img.alt = options.alt;
  img.draggable = false;
  if (options.imgStyle) {
    img.style.cssText = options.imgStyle;
  }

  const fallback = doc.createElement("div");
  fallback.textContent = options.fallbackText;
  fallback.style.cssText =
    options.fallbackStyle ??
    "display:none;align-items:center;justify-content:center;width:144px;height:144px;border-radius:24px;font-weight:900;font-size:18px;color:#fffbeb;border:3px solid #facc15;";

  const showFallback = (): void => {
    img.style.display = "none";
    fallback.style.display = "flex";
  };

  let currentSrc = "";
  let hasFailed = false;
  let loadSeq = 0;

  return {
    img,
    fallback,
    setSrc(url: string): void {
      const trimmed = url.trim();
      if (trimmed.length === 0) {
        loadSeq += 1;
        currentSrc = "";
        hasFailed = false;
        img.onload = null;
        img.onerror = null;
        img.src = "";
        showFallback();
        return;
      }
      if (trimmed === currentSrc) {
        if (hasFailed) {
          showFallback();
        } else {
          img.style.display = "block";
          fallback.style.display = "none";
        }
        return;
      }
      loadSeq += 1;
      const seq = loadSeq;
      currentSrc = trimmed;
      hasFailed = false;
      img.onload = () => {
        if (seq !== loadSeq || currentSrc !== trimmed) {
          return;
        }
        hasFailed = false;
        img.style.display = "block";
        fallback.style.display = "none";
      };
      img.onerror = () => {
        if (seq !== loadSeq || currentSrc !== trimmed) {
          return;
        }
        hasFailed = true;
        showFallback();
      };
      img.style.display = "block";
      fallback.style.display = "none";
      img.src = trimmed;
    },
    setFallbackStyle(styles): void {
      if (styles.background !== undefined) {
        fallback.style.background = styles.background;
      }
      if (styles.borderColor !== undefined) {
        fallback.style.borderColor = styles.borderColor;
      }
      if (styles.color !== undefined) {
        fallback.style.color = styles.color;
      }
    },
    destroy(): void {
      img.onerror = null;
      img.onload = null;
    },
  };
}
