import { useEffect, useRef } from "react";
import type { ActivityId, EngineId, GameEngineManifest } from "@h5-games/contract";
import type { HostBridge } from "@h5-games/host-bridge";
import { workbenchEngineRegistry } from "virtual:h5-workbench-engines";
import { GamePageHost } from "../pages/GamePageHost.js";

export interface WorkbenchPlayerStageProps {
  readonly activityId: ActivityId;
  readonly engineId?: EngineId;
  readonly hostBridge: HostBridge;
  readonly onBack?: () => void;
  readonly onSkinChange?: (skin: Readonly<Record<string, string>>) => void;
  readonly onManifestResolved?: (
    manifest: GameEngineManifest | undefined,
  ) => void;
}

export function WorkbenchPlayerStage(props: WorkbenchPlayerStageProps) {
  const {
    activityId,
    engineId,
    hostBridge,
    onBack,
    onSkinChange,
    onManifestResolved,
  } = props;

  const onManifestResolvedRef = useRef(onManifestResolved);
  onManifestResolvedRef.current = onManifestResolved;

  useEffect(() => {
    const notify = (manifest: GameEngineManifest | undefined): void => {
      onManifestResolvedRef.current?.(manifest);
    };
    if (!engineId) {
      notify(undefined);
      return;
    }
    const cached = workbenchEngineRegistry.getManifest(engineId);
    if (cached) {
      notify(cached);
      return;
    }
    notify(undefined);
    let cancelled = false;
    void workbenchEngineRegistry
      .resolveManifest(engineId)
      .then((loaded) => {
        if (!cancelled) {
          notify(loaded);
        }
      })
      .catch(() => {
        if (!cancelled) {
          notify(undefined);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [engineId]);

  return (
    <GamePageHost
      activityId={activityId}
      engineId={engineId}
      registry={workbenchEngineRegistry}
      hostBridge={hostBridge}
      embedded
      onBack={onBack}
      onSkinChange={onSkinChange}
    />
  );
}
