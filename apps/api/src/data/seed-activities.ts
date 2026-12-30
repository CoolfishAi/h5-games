import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ActivitySnapshotSchema,
  IsoDateTimeSchema,
  ParticipantIdSchema,
  parseActivityId,
  type ActivityId,
  type ActivitySnapshot,
  type IsoDateTime,
  type ParticipantId,
} from "@h5-games/contract";

export interface SeedLeaderboardRecord {
  readonly activityId: ActivityId;
  readonly participantId: ParticipantId;
  readonly displayName: string;
  readonly score: number;
  readonly achievedAt: IsoDateTime;
}

export const DEFAULT_TEMPLATES_DIR = fileURLToPath(
  new URL("../../../../templates", import.meta.url),
);

export function loadTemplateActivities(
  templatesDir?: string,
): readonly ActivitySnapshot[] {
  const envDir = process.env.TEMPLATES_DIR?.trim();
  const resolvedDir = path.resolve(
    templatesDir ?? (envDir && envDir.length > 0 ? envDir : DEFAULT_TEMPLATES_DIR),
  );

  const entries = readdirSync(resolvedDir, { withFileTypes: true });
  const jsonFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  if (jsonFiles.length === 0) {
    throw new Error(
      `No activity template JSON files found in '${resolvedDir}'`,
    );
  }

  const activities: ActivitySnapshot[] = [];
  const seenIds = new Set<ActivityId>();

  for (const fileName of jsonFiles) {
    const filePath = path.join(resolvedDir, fileName);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(readFileSync(filePath, "utf8"));
    } catch (error) {
      throw new Error(
        `Failed to parse activity template '${fileName}': ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    const snapshot = ActivitySnapshotSchema.parse(parsedJson);
    if (seenIds.has(snapshot.activityId)) {
      throw new Error(
        `Duplicate activityId '${snapshot.activityId}' found in '${fileName}'`,
      );
    }
    seenIds.add(snapshot.activityId);
    activities.push(snapshot);
  }

  return activities;
}

export function createSeedLeaderboard(): readonly SeedLeaderboardRecord[] {
  const redpacketId = parseActivityId("act-redpacket-rain");
  const mooncakeId = parseActivityId("act-midautumn-mooncake");
  const quizId = parseActivityId("act-knowledge-quiz");

  return [
    {
      activityId: redpacketId,
      participantId: ParticipantIdSchema.parse("seed_player_01"),
      displayName: "手速王者小陈",
      score: 265,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T10:12:00+08:00"),
    },
    {
      activityId: redpacketId,
      participantId: ParticipantIdSchema.parse("seed_player_02"),
      displayName: "锦鲤附体阿琳",
      score: 230,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T10:25:00+08:00"),
    },
    {
      activityId: redpacketId,
      participantId: ParticipantIdSchema.parse("seed_player_03"),
      displayName: "红包收割机",
      score: 195,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T11:03:00+08:00"),
    },
    {
      activityId: redpacketId,
      participantId: ParticipantIdSchema.parse("seed_player_04"),
      displayName: "好运连连周同学",
      score: 150,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T11:40:00+08:00"),
    },
    {
      activityId: redpacketId,
      participantId: ParticipantIdSchema.parse("seed_player_05"),
      displayName: "摸鱼达人老王",
      score: 115,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T12:18:00+08:00"),
    },
    {
      activityId: mooncakeId,
      participantId: ParticipantIdSchema.parse("seed_moon_01"),
      displayName: "玉兔捕手",
      score: 210,
      achievedAt: IsoDateTimeSchema.parse("2026-01-16T09:30:00+08:00"),
    },
    {
      activityId: mooncakeId,
      participantId: ParticipantIdSchema.parse("seed_moon_02"),
      displayName: "广寒宫值班员",
      score: 175,
      achievedAt: IsoDateTimeSchema.parse("2026-01-16T10:05:00+08:00"),
    },
    {
      activityId: mooncakeId,
      participantId: ParticipantIdSchema.parse("seed_moon_03"),
      displayName: "五仁月饼爱好者",
      score: 130,
      achievedAt: IsoDateTimeSchema.parse("2026-01-16T11:20:00+08:00"),
    },
    {
      activityId: quizId,
      participantId: ParticipantIdSchema.parse("seed_quiz_01"),
      displayName: "百科全书林同学",
      score: 175,
      achievedAt: IsoDateTimeSchema.parse("2026-01-17T09:15:00+08:00"),
    },
    {
      activityId: quizId,
      participantId: ParticipantIdSchema.parse("seed_quiz_02"),
      displayName: "答题小能手",
      score: 140,
      achievedAt: IsoDateTimeSchema.parse("2026-01-17T10:08:00+08:00"),
    },
    {
      activityId: quizId,
      participantId: ParticipantIdSchema.parse("seed_quiz_03"),
      displayName: "冷静思考者",
      score: 105,
      achievedAt: IsoDateTimeSchema.parse("2026-01-17T11:42:00+08:00"),
    },
  ];
}
