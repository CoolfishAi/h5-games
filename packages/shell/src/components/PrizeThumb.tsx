import { useState } from "react";
import { Gift } from "lucide-react";

export interface PrizeThumbProps {
  readonly src: string;
  readonly alt: string;
  readonly size: "lg" | "md" | "sm";
  readonly testId?: string;
}

export function shouldRenderPrizeThumbImage(
  src: string,
  failedSrc: string | null,
): boolean {
  const trimmed = src.trim();
  return trimmed.length > 0 && failedSrc !== trimmed;
}

export function PrizeThumb(props: PrizeThumbProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const trimmed = props.src.trim();

  if (!shouldRenderPrizeThumbImage(trimmed, failedSrc)) {
    return (
      <span
        className={`h5s-prize-thumb h5s-prize-thumb-${props.size} h5s-prize-thumb-fallback`}
        data-testid={props.testId}
        aria-hidden="true"
      >
        <Gift size={props.size === "lg" ? 28 : props.size === "md" ? 20 : 16} strokeWidth={1.8} />
      </span>
    );
  }

  return (
    <span
      className={`h5s-prize-thumb h5s-prize-thumb-${props.size}`}
      data-testid={props.testId}
    >
      <img
        className="h5s-prize-thumb-img"
        src={trimmed}
        alt={props.alt}
        loading="lazy"
        onError={() => setFailedSrc(trimmed)}
      />
    </span>
  );
}
