import type { GamePageMeta } from "../types.js";

export const pageMeta: GamePageMeta = {
  pageId: "blindbox",
  activityIds: ["act-mystery-blindbox"],
  engineIds: [],
  match: (activity) =>
    activity.engineId === "grid-lottery" &&
    activity.engineParams["variant"] === "blind_box",
};
