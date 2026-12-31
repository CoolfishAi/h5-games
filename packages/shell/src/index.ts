export {
  ENGINE_REGISTRY,
  createGameRegistry,
  createLazyGameRegistry,
  registerGameModule,
  type GameRegistry,
  type LazyGameEntry,
  type MutableGameRegistry,
} from "./registry.js";
export {
  GameApiError,
  SIGNED_GUEST_TOKEN_STORAGE_KEY,
  buildParticipantHeaders,
  buildSignedParticipantHeaders,
  createGameApiClient,
  isGameApiError,
  type GameApiClient,
  type GameApiClientOptions,
  type VerifyRedeemInput,
  type VerifyRedeemOptions,
} from "./api-client.js";
export {
  createFreshIdempotencyKey,
  createInitialShellState,
  getShellData,
  getShellMuted,
  shellReducer,
  type ShellAction,
  type ShellBaseData,
  type ShellState,
} from "./state-machine.js";
export {
  copyTextToClipboard,
  formatCountdownMs,
  formatHostEnvLabel,
  formatIsoDateTime,
  formatLeadFieldLabel,
  formatLeadFieldPlaceholder,
  formatLeadIssueMessage,
} from "./format.js";
export {
  mountStageRuntime,
  resolveStageMountTarget,
  runActivityReload,
  shouldAllowLotteryDrawRequest,
  shouldPauseRuntimeForShell,
  useActivityController,
  type ActivityControllerHandle,
  type MountStageRuntimeParams,
  type RunActivityReloadParams,
  type UseActivityControllerOptions,
} from "./use-activity-controller.js";
export {
  PrizeThumb,
  shouldRenderPrizeThumbImage,
  type PrizeThumbProps,
} from "./components/PrizeThumb.js";
export {
  ActivityShell,
  type ActivityShellProps,
} from "./components/ActivityShell.js";
export {
  ActivityKitModal,
  type ActivityKitModalProps,
  type ActivityKitTab,
} from "./components/ActivityKitModal.js";
export {
  PrizeResultModal,
  type PrizeResultModalProps,
} from "./components/PrizeResultModal.js";
export {
  SettledModal,
  type SettledModalProps,
} from "./components/SettledModal.js";
export {
  LeadCaptureForm,
  type LeadCaptureFormProps,
} from "./components/LeadCaptureForm.js";
