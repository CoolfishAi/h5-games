import type { ActivityId, ActivitySnapshot } from "@h5-games/contract";
import type { ActivityControllerHandle } from "@h5-games/shell";

export interface GamePageMeta {
  readonly pageId: string;
  readonly activityIds: readonly string[];
  readonly engineIds: readonly string[];
  readonly match?: (activity: ActivitySnapshot) => boolean;
}

export interface GamePageProps {
  readonly activityId: ActivityId;
  readonly controller: ActivityControllerHandle;
  readonly embedded?: boolean;
  readonly onBack?: () => void;
}
