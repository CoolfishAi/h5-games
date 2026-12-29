import { useEffect, useState } from "react";
import {
  EditorPreviewMessageSchema,
  type ActivityId,
  type GameEngineManifest,
} from "@h5-games/contract";

export interface SkinPreviewDrawerProps {
  readonly open: boolean;
  readonly activityId: ActivityId;
  readonly manifest: GameEngineManifest | undefined;
  readonly currentSkin: Readonly<Record<string, string>>;
  readonly onClose: () => void;
}

interface SkinPreset {
  readonly label: string;
  readonly swatch: string;
  readonly skin: Readonly<Record<string, string>>;
}

const WHEEL_PRESETS: readonly SkinPreset[] = [
  {
    label: "新春红金",
    swatch: "#E63946",
    skin: {
      primaryColor: "#E63946",
      accentColor: "#FFD166",
      rimColor: "#9B1C1C",
      pointerColor: "#FF9F1C",
      centerButtonText: "立即抽奖",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#2A0808",
    },
  },
  {
    label: "尊享星夜",
    swatch: "#312E81",
    skin: {
      primaryColor: "#4338CA",
      accentColor: "#FCD34D",
      rimColor: "#1E1B4B",
      pointerColor: "#F59E0B",
      centerButtonText: "星愿抽奖",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#090D1F",
    },
  },
  {
    label: "春日森语",
    swatch: "#059669",
    skin: {
      primaryColor: "#059669",
      accentColor: "#FDE68A",
      rimColor: "#065F46",
      pointerColor: "#F97316",
      centerButtonText: "春日好礼",
      themeBgTop: "#064E3B",
      themeBgBottom: "#022C22",
    },
  },
];

const FALLING_CATCH_PRESETS: readonly SkinPreset[] = [
  {
    label: "天降红包雨",
    swatch: "#D62828",
    skin: {
      themePrimary: "#D62828",
      themeBgTop: "#780000",
      themeBgBottom: "#2B0707",
      catcherLabel: "聚宝盆",
      goodItemLabel: "福",
      bonusItemLabel: "大吉",
      hazardItemLabel: "雷",
    },
  },
  {
    label: "中秋月饼雨",
    swatch: "#D97706",
    skin: {
      themePrimary: "#D97706",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#0F172A",
      catcherLabel: "玉兔篮",
      goodItemLabel: "月饼",
      bonusItemLabel: "金月",
      hazardItemLabel: "乌云",
    },
  },
  {
    label: "夏日冰爽节",
    swatch: "#0284C7",
    skin: {
      themePrimary: "#0284C7",
      themeBgTop: "#0C4A6E",
      themeBgBottom: "#082F49",
      catcherLabel: "冰桶",
      goodItemLabel: "冷饮",
      bonusItemLabel: "免单",
      hazardItemLabel: "晒伤",
    },
  },
];

function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

const SLOT_ALIASES: Readonly<Record<string, string>> = {
  primaryColor: "themePrimary",
  accentColor: "themeSecondary",
  rimColor: "themeBgTop",
  centerButtonText: "buttonLabel",
};

function readInitialSlotValue(
  skin: Readonly<Record<string, string>>,
  key: string,
  defaultValue: string,
): string {
  const direct = skin[key]?.trim();
  if (direct && direct.length > 0) {
    return direct;
  }
  const alias = SLOT_ALIASES[key];
  if (alias) {
    const aliasVal = skin[alias]?.trim();
    if (aliasVal && aliasVal.length > 0) {
      return aliasVal;
    }
  }
  return defaultValue;
}

export function SkinPreviewDrawer(props: SkinPreviewDrawerProps) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [sentCount, setSentCount] = useState(0);

  useEffect(() => {
    const next: Record<string, string> = {};
    if (props.manifest) {
      for (const slot of props.manifest.skinSlots) {
        next[slot.key] = readInitialSlotValue(
          props.currentSkin,
          slot.key,
          slot.defaultValue,
        );
      }
    }
    setDraft(next);
  }, [props.activityId, props.manifest, props.currentSkin]);

  if (!props.open) {
    return null;
  }

  const sendSkinPatch = (patch: Readonly<Record<string, string>>): void => {
    const message = EditorPreviewMessageSchema.parse({
      source: "h5-games-editor",
      type: "skin_patch",
      activityId: props.activityId,
      skin: patch,
    });
    window.postMessage(message, window.location.origin);
    setSentCount((count) => count + 1);
  };

  const handleSlotChange = (key: string, value: string): void => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    sendSkinPatch({ [key]: value });
  };

  const handleApplyPreset = (preset: SkinPreset): void => {
    setDraft((prev) => ({ ...prev, ...preset.skin }));
    sendSkinPatch(preset.skin);
  };

  const handleResetSkin = (): void => {
    if (!props.manifest) {
      return;
    }
    const defaults: Record<string, string> = {};
    for (const slot of props.manifest.skinSlots) {
      defaults[slot.key] = slot.defaultValue;
    }
    setDraft(defaults);
    sendSkinPatch(defaults);
  };

  const handleResetGame = (): void => {
    const message = EditorPreviewMessageSchema.parse({
      source: "h5-games-editor",
      type: "reset_game",
    });
    window.postMessage(message, window.location.origin);
    setSentCount((count) => count + 1);
  };

  const presets =
    props.manifest?.engineId === "wheel-lottery"
      ? WHEEL_PRESETS
      : FALLING_CATCH_PRESETS;

  return (
    <aside className="app-skin-drawer" aria-label="换皮实时预览">
      <div className="app-drawer-header">
        <div>
          <h3 className="app-drawer-title">皮肤实时调试</h3>
          <p className="app-drawer-subtitle">
            通过 <code>postMessage(EditorPreviewMessage)</code> 零刷新热更新
          </p>
        </div>
        <button
          type="button"
          className="app-drawer-close"
          aria-label="收起皮肤调试"
          onClick={props.onClose}
        >
          ×
        </button>
      </div>

      <div className="app-drawer-section">
        <div className="app-drawer-label">一键主题换皮预设</div>
        <div className="app-preset-grid">
          {presets.map((preset) => (
            <button
              type="button"
              key={preset.label}
              className="app-preset-btn"
              onClick={() => handleApplyPreset(preset)}
            >
              <span
                className="app-preset-dot"
                style={{ backgroundColor: preset.swatch }}
              />
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="app-drawer-section app-slot-list">
        <div className="app-drawer-label">
          引擎皮肤槽位（{props.manifest?.name ?? "加载中"}）
        </div>
        {props.manifest?.skinSlots.map((slot) => {
          const val = draft[slot.key] ?? slot.defaultValue;
          return (
            <div className="app-slot-field" key={slot.key}>
              <div className="app-slot-head">
                <label className="app-slot-name" htmlFor={`skin-${slot.key}`}>
                  {slot.label}
                </label>
                <code className="app-slot-key">{slot.key}</code>
              </div>

              {slot.type === "color" ? (
                <div className="app-color-row">
                  <input
                    id={`skin-${slot.key}`}
                    type="color"
                    className="app-color-picker"
                    value={isHexColor(val) ? val : slot.defaultValue}
                    onChange={(e) => handleSlotChange(slot.key, e.target.value)}
                  />
                  <input
                    type="text"
                    className="app-text-input"
                    value={val}
                    aria-label={`${slot.label} 色值`}
                    onChange={(e) => handleSlotChange(slot.key, e.target.value)}
                  />
                </div>
              ) : (
                <input
                  id={`skin-${slot.key}`}
                  type="text"
                  className="app-text-input"
                  value={val}
                  onChange={(e) => handleSlotChange(slot.key, e.target.value)}
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="app-drawer-footer">
        <div className="app-postmessage-status">
          已发送热更新消息：<strong>{sentCount}</strong> 条
        </div>
        <div className="app-drawer-actions">
          <button
            type="button"
            className="app-btn app-btn-outline"
            onClick={handleResetSkin}
          >
            恢复默认皮肤
          </button>
          <button
            type="button"
            className="app-btn app-btn-secondary"
            onClick={handleResetGame}
          >
            重置游戏状态
          </button>
        </div>
      </div>
    </aside>
  );
}
