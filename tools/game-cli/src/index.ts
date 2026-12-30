export {
  KEBAB_ENGINE_ID_PATTERN,
  deriveIdentifierNames,
  runNewGame,
} from "./commands/new-game.js";
export {
  THEME_PRESETS,
  buildActivityTemplateFromManifest,
  isThemePresetId,
  runNewTemplate,
} from "./commands/new-template.js";
export { runValidate } from "./commands/validate.js";
export {
  HEX_COLOR_PATTERN,
  discoverEngineManifests,
  isValidHexColor,
  loadEngineManifestById,
  loadManifestFromFile,
  type EngineDiscoveryResult,
  type LoadedEngineManifest,
  type ManifestLoadFailure,
  type ManifestLoadResult,
  type ManifestLoadSuccess,
} from "./manifest-loader.js";
export {
  pathExists,
  resolveRepoRoot,
  toPosixRelative,
  writeFileAtomic,
} from "./fs-utils.js";
export type {
  BundleAssetSize,
  EngineChunkBudget,
  GameMode,
  GameRenderer,
  NewGameErrorCode,
  NewGameOptions,
  NewGameResult,
  NewTemplateErrorCode,
  NewTemplateOptions,
  NewTemplateResult,
  ThemePreset,
  ThemePresetId,
  ValidateOptions,
  ValidationBudgetReport,
  ValidationErrorCode,
  ValidationIssue,
  ValidationReport,
  ValidationWarningCode,
} from "./types.js";
