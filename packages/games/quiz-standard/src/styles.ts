export const QUIZ_STAGE_CSS = `
.h5q-root {
  position: relative; width: 100%; height: 100%;
  overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch;
  box-sizing: border-box; display: flex; flex-direction: column; gap: 10px;
  padding: 12px 12px 16px; color: #fffbeb;
  background:
    radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.15), transparent 58%),
    linear-gradient(180deg, var(--h5q-bg-top, #7f1d1d) 0%, var(--h5q-bg-bottom, #1f0a0a) 100%);
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
}
.h5q-root-transparent {
  background: transparent;
}
.h5q-root *, .h5q-root *::before, .h5q-root *::after { box-sizing: border-box; }
.h5q-meta {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
}
.h5q-badge {
  display: inline-flex; align-items: center; max-width: 100%; padding: 4px 10px;
  border-radius: 999px; background: var(--h5q-primary, #e63946);
  border: 1px solid var(--h5q-secondary, #ffd166); color: #fffdf5;
  font-size: 11px; font-weight: 800; letter-spacing: 0.03em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.h5q-combo {
  display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px;
  border-radius: 999px; background: rgba(0, 0, 0, 0.28);
  border: 1px solid rgba(255, 255, 255, 0.2); color: #fef3c7;
  font-size: 11px; font-weight: 800; font-variant-numeric: tabular-nums;
  white-space: nowrap; transition: transform 0.16s ease, background-color 0.16s ease;
}
.h5q-combo-hot {
  background: linear-gradient(135deg, var(--h5q-secondary, #ffd166) 0%, #f59e0b 100%);
  border-color: #fffbeb; color: #451a03;
  box-shadow: 0 4px 14px rgba(245, 158, 11, 0.36);
}
.h5q-progress { display: flex; flex-direction: column; gap: 5px; }
.h5q-progress-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; color: #fef3c7;
}
.h5q-accuracy { font-size: 11px; opacity: 0.88; }
.h5q-progress-track {
  width: 100%; height: 7px; border-radius: 999px;
  background: rgba(0, 0, 0, 0.34); border: 1px solid rgba(255, 255, 255, 0.14);
  overflow: hidden;
}
.h5q-progress-fill {
  height: 100%; width: 0%; border-radius: 999px;
  background: linear-gradient(90deg, var(--h5q-primary, #e63946) 0%, var(--h5q-secondary, #ffd166) 100%);
  transition: width 0.24s ease;
}
.h5q-question-card {
  width: 100%; padding: 13px 14px 14px; border-radius: 18px;
  background: var(--h5q-card-bg, #fffbf0);
  border: 1.5px solid var(--h5q-secondary, #ffd166);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28); color: #0f172a;
}
.h5q-q-tag {
  display: inline-flex; align-items: center; padding: 2px 9px; margin-bottom: 7px;
  border-radius: 999px; background: var(--h5q-primary, #e63946);
  color: #ffffff; font-size: 11px; font-weight: 800; letter-spacing: 0.04em;
}
.h5q-q-prompt {
  margin: 0; font-size: 15px; font-weight: 800; line-height: 1.48;
  color: #0f172a; word-break: break-word;
}
.h5q-options { display: flex; flex-direction: column; gap: 8px; }
.h5q-option {
  width: 100%; min-height: 46px; padding: 9px 12px; border-radius: 14px;
  border: 1.5px solid rgba(255, 255, 255, 0.24); background: var(--h5q-card-bg, #fffbf0);
  color: #1e293b; display: flex; align-items: center; gap: 10px;
  text-align: left; font-family: inherit; font-size: 14px; font-weight: 700;
  line-height: 1.35; cursor: pointer; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.16);
  transition: transform 0.12s ease, border-color 0.16s ease, background-color 0.16s ease, opacity 0.16s ease;
}
.h5q-option:hover:not(:disabled) { border-color: var(--h5q-secondary, #ffd166); filter: brightness(1.02); }
.h5q-option:active:not(:disabled) { transform: scale(0.985); }
.h5q-option:disabled { cursor: default; }
.h5q-opt-letter {
  width: 26px; height: 26px; border-radius: 50%; flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--h5q-primary, #e63946); color: #ffffff; font-size: 12px; font-weight: 900;
}
.h5q-opt-label { flex: 1; min-width: 0; word-break: break-word; }
.h5q-opt-mark { flex-shrink: 0; min-width: 18px; text-align: center; font-size: 15px; font-weight: 900; }
.h5q-option-correct {
  background: #ecfdf5; border-color: #10b981; color: #065f46;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.24);
}
.h5q-option-correct .h5q-opt-letter { background: #10b981; }
.h5q-option-wrong {
  background: #fef2f2; border-color: #ef4444; color: #991b1b;
  box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.24);
}
.h5q-option-wrong .h5q-opt-letter { background: #ef4444; }
.h5q-option-dim { opacity: 0.56; }
.h5q-feedback {
  padding: 10px 12px; border-radius: 14px;
  display: flex; flex-direction: column; gap: 3px; font-size: 12px; line-height: 1.45;
}
.h5q-feedback-hidden { display: none; }
.h5q-feedback-correct {
  background: rgba(16, 185, 129, 0.22); border: 1px solid rgba(110, 231, 183, 0.7); color: #ecfdf5;
}
.h5q-feedback-wrong {
  background: rgba(239, 68, 68, 0.24); border: 1px solid rgba(252, 165, 165, 0.72); color: #fef2f2;
}
.h5q-feedback-summary {
  background: rgba(0, 0, 0, 0.34); border: 1px solid var(--h5q-secondary, #ffd166); color: #fffbeb;
}
.h5q-feedback-title { margin: 0; font-size: 13px; font-weight: 800; }
.h5q-feedback-desc { margin: 0; opacity: 0.92; word-break: break-word; }
`;
