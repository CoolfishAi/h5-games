import type {
  ActivityId,
  ActivitySnapshot,
  EngineId,
  GameEngineManifest,
} from "@h5-games/contract";

export type GameMode = GameEngineManifest["mode"];
export type GameRenderer = "dom" | "canvas2d";
export type ThemePresetId = "festive" | "ocean" | "moonlight" | "spring";

export interface ThemePreset {
  readonly id: ThemePresetId;
  readonly label: string;
  readonly primary: string;
  readonly accent: string;
  readonly bgTop: string;
  readonly bgBottom: string;
  readonly rim: string;
  readonly pointer: string;
  readonly shareGlyph: string;
}

export interface NewGameOptions {
  readonly id: string;
  readonly name: string;
  readonly mode: GameMode;
  readonly renderer?: GameRenderer;
  readonly root?: string;
  readonly force?: boolean;
}

export type NewGameErrorCode =
  | "INVALID_ENGINE_ID"
  | "INVALID_ENGINE_NAME"
  | "TARGET_EXISTS"
  | "WRITE_FAILED";

export type NewGameResult =
  | {
      readonly ok: true;
      readonly engineId: EngineId;
      readonly packageName: string;
      readonly targetDir: string;
      readonly files: readonly string[];
      readonly nextSteps: readonly string[];
    }
  | {
      readonly ok: false;
      readonly code: NewGameErrorCode;
      readonly message: string;
    };

export interface NewTemplateOptions {
  readonly activityId: string;
  readonly engineId: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly theme?: ThemePresetId;
  readonly root?: string;
  readonly force?: boolean;
}

export type NewTemplateErrorCode =
  | "INVALID_ACTIVITY_ID"
  | "INVALID_ENGINE_ID"
  | "INVALID_TITLE"
  | "INVALID_SUBTITLE"
  | "INVALID_THEME"
  | "ENGINE_NOT_FOUND"
  | "MANIFEST_INVALID"
  | "TARGET_EXISTS"
  | "WRITE_FAILED";

export type NewTemplateResult =
  | {
      readonly ok: true;
      readonly activityId: ActivityId;
      readonly engineId: EngineId;
      readonly theme: ThemePresetId;
      readonly outputPath: string;
      readonly snapshot: ActivitySnapshot;
    }
  | {
      readonly ok: false;
      readonly code: NewTemplateErrorCode;
      readonly message: string;
    };

export type ValidationErrorCode =
  | "MANIFEST_MISSING"
  | "MANIFEST_SYNTAX_ERROR"
  | "MANIFEST_LOAD_ERROR"
  | "MANIFEST_EXPORT_MISSING"
  | "MANIFEST_SCHEMA_INVALID"
  | "DUPLICATE_ENGINE_ID"
  | "ENGINE_ID_DIR_MISMATCH"
  | "DUPLICATE_SKIN_SLOT_KEY"
  | "INVALID_SLOT_DEFAULT_COLOR"
  | "INVALID_SLOT_DEFAULT_ASSET_URL"
  | "TEMPLATE_JSON_INVALID"
  | "TEMPLATE_SCHEMA_INVALID"
  | "INVALID_ACTIVITY_TIME_RANGE"
  | "UNKNOWN_ENGINE_ID"
  | "DUPLICATE_PRIZE_ID"
  | "ZERO_TOTAL_PRIZE_WEIGHT"
  | "MISSING_REQUIRED_SKIN_SLOT"
  | "INVALID_SKIN_COLOR"
  | "INVALID_SKIN_ASSET_URL"
  | "INVALID_ENGINE_PARAMS"
  | "FORBIDDEN_GAME_IMPORT"
  | "UNAUTHORIZED_GAME_DEPENDENCY"
  | "FORBIDDEN_GAME_NETWORK"
  | "FORBIDDEN_LEGACY_SKIN_KEY"
  | "NOOP_APPLY_SKIN"
  | "ENGINE_NOT_WIRED_IN_PLAYER"
  | "BUDGET_DIST_MISSING"
  | "BUNDLE_BUDGET_EXCEEDED"
  | "WORKBENCH_BUDGET_EXCEEDED"
  | "ENGINE_CHUNK_BUDGET_EXCEEDED";

export type ValidationWarningCode =
  | "UNKNOWN_SKIN_KEY"
  | "LOCAL_ASSET_NOT_FOUND";

export interface ValidationIssue<TCode extends string = string> {
  readonly code: TCode;
  readonly file: string;
  readonly path?: string;
  readonly message: string;
}

export interface BundleAssetSize {
  readonly file: string;
  readonly rawBytes: number;
  readonly gzipBytes: number;
  readonly gzipKb: number;
}

export interface EngineChunkBudget {
  readonly engineId: string;
  readonly tier: "standard" | "heavy";
  readonly maxGzipKb: number;
  readonly withinBudget: boolean;
  readonly gzipBytes: number;
  readonly gzipKb: number;
  readonly files: readonly BundleAssetSize[];
}

export interface ValidationBudgetReport {
  readonly checked: boolean;
  readonly mode: "vite-manifest" | "assets-scan";
  readonly distAssetsDir: string;
  readonly maxJsGzipKb: number;
  readonly totalGzipBytes: number;
  readonly totalGzipKb: number;
  readonly entryCssGzipBytes: number;
  readonly entryCssGzipKb: number;
  readonly entryTotalGzipKb: number;
  readonly workbenchJsGzipKb: number | null;
  readonly maxEngineChunkGzipKb: number | null;
  readonly lazyEngines: readonly EngineChunkBudget[];
  readonly maxTemplateJsonKb: number | null;
  readonly withinBudget: boolean;
  readonly files: readonly BundleAssetSize[];
  readonly cssFiles: readonly BundleAssetSize[];
}

export interface ValidateOptions {
  readonly root?: string;
  readonly checkBudget?: boolean;
  readonly maxJsGzipKb?: number;
  readonly maxWorkbenchJsGzipKb?: number;
  readonly maxStandardEngineGzipKb?: number;
  readonly maxHeavyEngineGzipKb?: number;
  readonly strictWarnings?: boolean;
}

export interface ValidationReport {
  readonly ok: boolean;
  readonly root: string;
  readonly enginesChecked: number;
  readonly templatesChecked: number;
  readonly errors: readonly ValidationIssue<ValidationErrorCode>[];
  readonly warnings: readonly ValidationIssue<ValidationWarningCode>[];
  readonly budget: ValidationBudgetReport | null;
}
