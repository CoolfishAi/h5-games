import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIdSchema, type ActivityId } from "@h5-games/contract";
import { createHostBridge } from "@h5-games/host-bridge";
import {
  createGameApiClient,
  isGameApiError,
} from "@h5-games/shell";
import { playerEngineRegistry } from "virtual:h5-player-engines";
import { GamePageHost } from "./pages/GamePageHost.js";
import "./player.css";

function readActivityIdFromUrl(): ActivityId | null {
  if (typeof window === "undefined") {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("activity");
  const parsed = ActivityIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function PlayerApp() {
  const hostBridge = useMemo(() => createHostBridge(), []);
  const initialFromUrl = useMemo(() => readActivityIdFromUrl(), []);
  const [activityId, setActivityId] = useState<ActivityId | null>(
    initialFromUrl,
  );
  const [bootError, setBootError] = useState<string | null>(null);

  const resolveDefaultActivity = useCallback(async (): Promise<void> => {
    setBootError(null);
    const api = createGameApiClient({
      baseUrl: "",
      getHeaders: () => ({ "x-host-env": hostBridge.env }),
    });
    try {
      const list = await api.listActivities();
      const firstActive =
        list.activities.find((item) => item.status === "active") ??
        list.activities[0];
      if (!firstActive) {
        setBootError("当前暂无可参与的活动");
        return;
      }
      setActivityId(firstActive.activityId);
    } catch (err) {
      setBootError(
        isGameApiError(err)
          ? err.apiError.message
          : err instanceof Error
            ? err.message
            : "无法连接活动服务",
      );
    }
  }, [hostBridge.env]);

  useEffect(() => {
    if (activityId === null) {
      void resolveDefaultActivity();
    }
  }, [activityId, resolveDefaultActivity]);

  if (bootError !== null) {
    return (
      <main className="player-boot-panel" data-testid="player-boot-error">
        <p>{bootError}</p>
        <button
          type="button"
          className="player-boot-btn"
          data-testid="player-boot-retry-btn"
          onClick={() => void resolveDefaultActivity()}
        >
          重试加载
        </button>
      </main>
    );
  }

  if (activityId === null) {
    return (
      <main className="player-boot-panel" data-testid="player-boot-loading">
        <p>正在进入活动...</p>
      </main>
    );
  }

  return (
    <GamePageHost
      key={activityId}
      activityId={activityId}
      registry={playerEngineRegistry}
      hostBridge={hostBridge}
    />
  );
}
