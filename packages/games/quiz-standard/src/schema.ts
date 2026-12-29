import {
  DEFAULT_FEEDBACK_DELAY_MS,
  DEFAULT_POINTS_PER_CORRECT,
  DEFAULT_QUIZ_QUESTIONS,
  DEFAULT_STREAK_BONUS,
  QUIZ_OPTION_LABELS,
  type QuizOptionIndex,
  type QuizOptionTuple,
  type QuizQuestion,
} from "./default-questions.js";

export interface QuizEngineParams {
  readonly questions: readonly [QuizQuestion, ...QuizQuestion[]];
  readonly pointsPerCorrect: number;
  readonly streakBonus: number;
  readonly feedbackDelayMs: number;
}

export interface SchemaIssue {
  readonly path: readonly (string | number)[];
  readonly message: string;
}

export class QuizSchemaError extends Error {
  readonly issues: readonly [SchemaIssue, ...SchemaIssue[]];

  constructor(issues: readonly [SchemaIssue, ...SchemaIssue[]]) {
    const summary = issues
      .map((i) => (i.path.length > 0 ? `${i.path.join(".")}: ${i.message}` : i.message))
      .join("; ");
    super(`Quiz schema validation failed: ${summary}`);
    this.name = "QuizSchemaError";
    this.issues = issues;
  }
}

export type SafeParseResult<T> =
  | { readonly success: true; readonly data: T }
  | { readonly success: false; readonly error: QuizSchemaError };

export interface BoundarySchema<T> {
  parse(input: unknown): T;
  safeParse(input: unknown): SafeParseResult<T>;
}

export const DEFAULT_QUIZ_ENGINE_PARAMS: QuizEngineParams = {
  questions: DEFAULT_QUIZ_QUESTIONS,
  pointsPerCorrect: DEFAULT_POINTS_PER_CORRECT,
  streakBonus: DEFAULT_STREAK_BONUS,
  feedbackDelayMs: DEFAULT_FEEDBACK_DELAY_MS,
};

function isPlainRecord(input: unknown): input is Readonly<Record<string, unknown>> {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

export function isQuizOptionIndex(value: unknown): value is QuizOptionIndex {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function failIssues(issues: readonly SchemaIssue[], fallback: string): SafeParseResult<never> {
  const first = issues[0] ?? { path: [], message: fallback };
  return { success: false, error: new QuizSchemaError([first, ...issues.slice(1)]) };
}

function parseBoundedInt(
  raw: unknown,
  field: string,
  defaultValue: number,
  min: number,
  max: number,
  issues: SchemaIssue[],
): number {
  if (raw === undefined) {
    return defaultValue;
  }
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < min || raw > max) {
    issues.push({ path: [field], message: `${field} must be an integer in [${min}, ${max}]` });
    return defaultValue;
  }
  return raw;
}

function parseQuestionWithFallbackId(
  input: unknown,
  fallbackId: string,
): SafeParseResult<QuizQuestion> {
  if (!isPlainRecord(input)) {
    return failIssues([{ path: [], message: "Expected question object" }], "Invalid question");
  }

  const issues: SchemaIssue[] = [];
  let id = fallbackId;
  if (input.id !== undefined) {
    if (typeof input.id !== "string" || input.id.trim().length === 0 || input.id.trim().length > 64) {
      issues.push({ path: ["id"], message: "id must be 1..64 non-empty chars" });
    } else {
      id = input.id.trim();
    }
  }

  let prompt = "";
  if (typeof input.prompt !== "string" || input.prompt.trim().length === 0 || input.prompt.trim().length > 200) {
    issues.push({ path: ["prompt"], message: "prompt must be 1..200 non-empty chars" });
  } else {
    prompt = input.prompt.trim();
  }

  let options: QuizOptionTuple | null = null;
  if (!Array.isArray(input.options) || input.options.length !== 4) {
    issues.push({ path: ["options"], message: "options must contain exactly 4 choices" });
  } else {
    const trimmed = input.options.map((item, idx) => {
      if (typeof item !== "string" || item.trim().length === 0 || item.trim().length > 120) {
        issues.push({ path: ["options", idx], message: "option must be 1..120 non-empty chars" });
        return "";
      }
      return item.trim();
    });
    const [opt0, opt1, opt2, opt3] = trimmed;
    if (opt0 && opt1 && opt2 && opt3) {
      options = [opt0, opt1, opt2, opt3];
    }
  }

  let correctIndex: QuizOptionIndex = 0;
  if (!isQuizOptionIndex(input.correctIndex)) {
    issues.push({ path: ["correctIndex"], message: "correctIndex must be integer 0..3" });
  } else {
    correctIndex = input.correctIndex;
  }

  let explanation = "";
  if (input.explanation !== undefined) {
    if (typeof input.explanation !== "string" || input.explanation.trim().length > 240) {
      issues.push({ path: ["explanation"], message: "explanation must be string <= 240 chars" });
    } else {
      explanation = input.explanation.trim();
    }
  }

  if (issues.length > 0 || options === null) {
    return failIssues(issues, "Invalid quiz question");
  }
  return { success: true, data: { id, prompt, options, correctIndex, explanation } };
}

export const QuizQuestionSchema: BoundarySchema<QuizQuestion> = {
  safeParse: (input) => parseQuestionWithFallbackId(input, "q-custom"),
  parse(input) {
    const result = this.safeParse(input);
    if (!result.success) {
      throw result.error;
    }
    return result.data;
  },
};

export const QuizEngineParamsSchema: BoundarySchema<QuizEngineParams> = {
  safeParse(input) {
    if (!isPlainRecord(input)) {
      return failIssues([{ path: [], message: "Expected engineParams object" }], "Invalid params");
    }
    const issues: SchemaIssue[] = [];
    let questions: readonly [QuizQuestion, ...QuizQuestion[]] = DEFAULT_QUIZ_QUESTIONS;

    if (input.questions !== undefined) {
      if (!Array.isArray(input.questions) || input.questions.length === 0) {
        issues.push({ path: ["questions"], message: "questions must be a non-empty array" });
      } else {
        const parsedList: QuizQuestion[] = [];
        for (let i = 0; i < input.questions.length; i += 1) {
          const item = parseQuestionWithFallbackId(input.questions[i], `q-${i + 1}`);
          if (!item.success) {
            for (const sub of item.error.issues) {
              issues.push({ path: ["questions", i, ...sub.path], message: sub.message });
            }
          } else {
            parsedList.push(item.data);
          }
        }
        const first = parsedList[0];
        if (first !== undefined) {
          questions = [first, ...parsedList.slice(1)];
        }
      }
    }

    const pointsPerCorrect = parseBoundedInt(input.pointsPerCorrect, "pointsPerCorrect", DEFAULT_POINTS_PER_CORRECT, 1, 500, issues);
    const streakBonus = parseBoundedInt(input.streakBonus, "streakBonus", DEFAULT_STREAK_BONUS, 0, 200, issues);
    const feedbackDelayMs = parseBoundedInt(input.feedbackDelayMs, "feedbackDelayMs", DEFAULT_FEEDBACK_DELAY_MS, 0, 5000, issues);

    if (issues.length > 0) {
      return failIssues(issues, "Invalid quiz engineParams");
    }
    return { success: true, data: { questions, pointsPerCorrect, streakBonus, feedbackDelayMs } };
  },
  parse(input) {
    const result = this.safeParse(input);
    if (!result.success) {
      throw result.error;
    }
    return result.data;
  },
};

export function resolveQuizEngineParams(input: unknown): QuizEngineParams {
  const parsed = QuizEngineParamsSchema.safeParse(input);
  return parsed.success ? parsed.data : DEFAULT_QUIZ_ENGINE_PARAMS;
}

export {
  DEFAULT_FEEDBACK_DELAY_MS,
  DEFAULT_POINTS_PER_CORRECT,
  DEFAULT_QUIZ_QUESTIONS,
  DEFAULT_STREAK_BONUS,
  QUIZ_OPTION_LABELS,
  type QuizOptionIndex,
  type QuizOptionTuple,
  type QuizQuestion,
};
