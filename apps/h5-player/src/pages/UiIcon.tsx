import { assetUrl } from "../asset-url.js";

export type UiIconName =
  | "ui-gift-box"
  | "ui-rules-scroll"
  | "ui-trophy-cup"
  | "ui-sound-on"
  | "ui-sound-off"
  | "ui-sparkle-star"
  | "ui-megaphone"
  | "ui-fire-combo"
  | "ui-wheel-mini"
  | "ui-lightning"
  | "ui-ticket"
  | "ui-playing-card"
  | "ui-mooncake-moon"
  | "ui-redpacket"
  | "ui-treasure-key"
  | "ui-dart-bull"
  | "ui-anchor-fish"
  | "ui-soccer-ball"
  | "ui-blossom-wish"
  | "ui-card-foil"
  | "ui-lantern-glow"
  | "ui-rocket-star"
  | "ui-brain-bolt"
  | "redpacket"
  | "jade-rabbit"
  | "gashapon"
  | "hammer"
  | "ui-firecracker"
  | "ui-koi-fish"
  | "ui-candy"
  | "ui-tarot-moon"
  | "ui-magic-wand"
  | "ui-vault-lock"
  | "ui-boba-tea"
  | "ui-bowling"
  | "ui-rocket"
  | "ui-stopwatch"
  | "ui-potion-tube"
  | "ui-earth-globe"
  | "ui-fortune-cookie"
  | "ui-vending-box"
  | "ui-pearl-shell"
  | "ui-vinyl-disc"
  | "ui-snow-globe"
  | "ui-billiards-ball"
  | "ui-skateboard"
  | "ui-watermelon"
  | "ui-burger"
  | "ui-coffee-cup"
  | "ui-taiko-drum"
  | "ui-puzzle-cube"
  | "ui-gift-ribbon"
  | "ui-compass-star"
  | "ui-gold-ingot"
  | "ui-wax-seal"
  | "ui-crystal-prism"
  | "ui-ski-goggles"
  | "ui-surf-wave"
  | "ui-frog-crown"
  | "ui-icecream"
  | "ui-popcorn"
  | "ui-dj-headset"
  | "ui-chess-knight"
  | "ui-sky-lantern"
  | "ui-music-box"
  | "ui-drift-bottle"
  | "ui-dragon-drum"
  | "ui-origami-crane"
  | "ui-coin-stack"
  | "ui-slingshot"
  | "ui-curling"
  | "ui-boba-cup"
  | "ui-ramen-bowl"
  | "ui-electric-guitar"
  | "ui-gomoku-stone"
  | "ui-amber-gem"
  | "ui-perfume-mist"
  | "ui-paper-kite"
  | "ui-lotus-lamp"
  | "ui-jade-charm"
  | "ui-marble-orb"
  | "ui-domino-piece"
  | "ui-tennis-racket"
  | "ui-dimsum-bun"
  | "ui-pottery-vase"
  | "ui-xiangqi-piece"
  | "ui-go-stone";

const SPECIAL_ICON_PATHS: Readonly<Partial<Record<UiIconName, string>>> = {
  hammer: "/assets/nano-banana/egg-golden-hammer.png",
  redpacket: "/assets/nano-banana/sprite-rp-good.png",
  "jade-rabbit": "/assets/nano-banana/sprite-ma-catcher.png",
  gashapon: "/assets/nano-banana/gashapon-capsule.png",
};

export interface UiIconProps {
  readonly name: UiIconName;
  readonly size?: number;
  readonly className?: string;
}

export function UiIcon(props: UiIconProps) {
  const size = props.size ?? 18;
  const path =
    SPECIAL_ICON_PATHS[props.name] ?? `/assets/nano-banana/ui/${props.name}.png`;
  return (
    <img
      src={assetUrl(path)}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      className={props.className ? `h5p-ui-icon ${props.className}` : "h5p-ui-icon"}
      style={{ width: size, height: size }}
    />
  );
}
