#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { runNewGame } from "./commands/new-game.js";
import { isThemePresetId, runNewTemplate } from "./commands/new-template.js";
import { runValidate } from "./commands/validate.js";
import type {
  GameMode,
  GameRenderer,
  NewGameOptions,
  NewTemplateOptions,
  ValidateOptions,
  ValidationReport,
} from "./types.js";

export type ParsedCliCommand =
  | { readonly kind: "help" }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "new-game"; readonly options: NewGameOptions }
  | { readonly kind: "new-template"; readonly options: NewTemplateOptions }
  | {
      readonly kind: "validate";
      readonly options: ValidateOptions;
      readonly json: boolean;
    };

export interface CliIo {
  readonly writeStdout: (text: string) => void;
  readonly writeStderr: (text: string) => void;
}

const DEFAULT_CLI_IO: CliIo = {
  writeStdout: (text) => {
    process.stdout.write(text);
  },
  writeStderr: (text) => {
    process.stderr.write(text);
  },
};

export function formatHelpText(): string {
  return [
    "@h5-games/game-cli — H5 game engine & activity template toolchain",
    "",
    "Usage:",
    "  pnpm game-cli new-game --id <kebab-id> --name <name> --mode <lottery|score> [--renderer <dom|canvas2d>] [--root <dir>] [--force]",
    "  pnpm game-cli new-template --activity-id <id> --engine-id <id> --title <title> [--subtitle <text>] [--theme <festive|ocean|moonlight|spring>] [--root <dir>] [--force]",
    "  pnpm game-cli validate [--root <dir>] [--check-budget] [--max-js-gzip-kb <number>] [--strict-warnings] [--json]",
    "",
  ].join("\n");
}

function isGameMode(value: string): value is GameMode {
  return value === "lottery" || value === "score";
}

function isGameRenderer(value: string): value is GameRenderer {
  return value === "dom" || value === "canvas2d";
}

function parseNewGameArgs(args: readonly string[]): ParsedCliCommand {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: [...args],
      strict: true,
      allowPositionals: false,
      options: {
        id: { type: "string" },
        name: { type: "string" },
        mode: { type: "string" },
        renderer: { type: "string" },
        root: { type: "string" },
        force: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    return {
      kind: "error",
      message: error instanceof Error ? error.message : String(error),
    };
  }

  if (parsed.values.help === true) {
    return { kind: "help" };
  }

  const id = typeof parsed.values.id === "string" ? parsed.values.id : "";
  const name = typeof parsed.values.name === "string" ? parsed.values.name : "";
  const rawMode =
    typeof parsed.values.mode === "string" ? parsed.values.mode : "";
  const rawRenderer =
    typeof parsed.values.renderer === "string" ? parsed.values.renderer : "dom";
  const root =
    typeof parsed.values.root === "string" ? parsed.values.root : undefined;
  const force = parsed.values.force === true;

  if (id.trim().length === 0) {
    return { kind: "error", message: "Missing required argument: --id" };
  }
  if (name.trim().length === 0) {
    return { kind: "error", message: "Missing required argument: --name" };
  }
  if (!isGameMode(rawMode)) {
    return {
      kind: "error",
      message: `Invalid or missing --mode "${rawMode}": expected "lottery" or "score"`,
    };
  }
  if (!isGameRenderer(rawRenderer)) {
    return {
      kind: "error",
      message: `Invalid --renderer "${rawRenderer}": expected "dom" or "canvas2d"`,
    };
  }

  return {
    kind: "new-game",
    options: {
      id,
      name,
      mode: rawMode,
      renderer: rawRenderer,
      root,
      force,
    },
  };
}

function parseNewTemplateArgs(args: readonly string[]): ParsedCliCommand {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: [...args],
      strict: true,
      allowPositionals: false,
      options: {
        "activity-id": { type: "string" },
        "engine-id": { type: "string" },
        title: { type: "string" },
        subtitle: { type: "string" },
        theme: { type: "string" },
        root: { type: "string" },
        force: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    return {
      kind: "error",
      message: error instanceof Error ? error.message : String(error),
    };
  }

  if (parsed.values.help === true) {
    return { kind: "help" };
  }

  const activityId =
    typeof parsed.values["activity-id"] === "string"
      ? parsed.values["activity-id"]
      : "";
  const engineId =
    typeof parsed.values["engine-id"] === "string"
      ? parsed.values["engine-id"]
      : "";
  const title =
    typeof parsed.values.title === "string" ? parsed.values.title : "";
  const subtitle =
    typeof parsed.values.subtitle === "string"
      ? parsed.values.subtitle
      : undefined;
  const rawTheme =
    typeof parsed.values.theme === "string" ? parsed.values.theme : "festive";
  const root =
    typeof parsed.values.root === "string" ? parsed.values.root : undefined;
  const force = parsed.values.force === true;

  if (activityId.trim().length === 0) {
    return {
      kind: "error",
      message: "Missing required argument: --activity-id",
    };
  }
  if (engineId.trim().length === 0) {
    return {
      kind: "error",
      message: "Missing required argument: --engine-id",
    };
  }
  if (title.trim().length === 0) {
    return { kind: "error", message: "Missing required argument: --title" };
  }
  if (!isThemePresetId(rawTheme)) {
    return {
      kind: "error",
      message: `Invalid --theme "${rawTheme}": expected festive, ocean, moonlight, or spring`,
    };
  }

  return {
    kind: "new-template",
    options: {
      activityId,
      engineId,
      title,
      subtitle,
      theme: rawTheme,
      root,
      force,
    },
  };
}

function parseValidateArgs(args: readonly string[]): ParsedCliCommand {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: [...args],
      strict: true,
      allowPositionals: false,
      options: {
        root: { type: "string" },
        "max-js-gzip-kb": { type: "string" },
        "check-budget": { type: "boolean" },
        "strict-warnings": { type: "boolean" },
        json: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    return {
      kind: "error",
      message: error instanceof Error ? error.message : String(error),
    };
  }

  if (parsed.values.help === true) {
    return { kind: "help" };
  }

  const root =
    typeof parsed.values.root === "string" ? parsed.values.root : undefined;
  const checkBudget = parsed.values["check-budget"] === true;
  const strictWarnings = parsed.values["strict-warnings"] === true;
  const json = parsed.values.json === true;

  let maxJsGzipKb: number | undefined;
  if (typeof parsed.values["max-js-gzip-kb"] === "string") {
    const numeric = Number(parsed.values["max-js-gzip-kb"]);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return {
        kind: "error",
        message: `Invalid --max-js-gzip-kb "${parsed.values["max-js-gzip-kb"]}": expected a positive number`,
      };
    }
    maxJsGzipKb = numeric;
  }

  return {
    kind: "validate",
    options: {
      root,
      checkBudget,
      maxJsGzipKb,
      strictWarnings,
    },
    json,
  };
}

export function parseCliArgs(rawArgv: readonly string[]): ParsedCliCommand {
  const argv = rawArgv[0] === "--" ? rawArgv.slice(1) : [...rawArgv];
  const command = argv[0];

  if (
    command === undefined ||
    command === "--help" ||
    command === "-h" ||
    command === "help"
  ) {
    return { kind: "help" };
  }

  const rest = argv.slice(1);
  if (command === "new-game") {
    return parseNewGameArgs(rest);
  }
  if (command === "new-template") {
    return parseNewTemplateArgs(rest);
  }
  if (command === "validate") {
    return parseValidateArgs(rest);
  }

  return {
    kind: "error",
    message: `Unknown command "${command}". Expected one of: new-game, new-template, validate`,
  };
}

function formatValidationReport(report: ValidationReport): string {
  const lines: string[] = [];
  const status = report.ok ? "PASS" : "FAIL";
  lines.push(
    `[game-cli validate] ${status} — engines: ${report.enginesChecked}, templates: ${report.templatesChecked}, errors: ${report.errors.length}, warnings: ${report.warnings.length}`,
  );

  if (report.budget !== null) {
    if (report.budget.mode === "vite-manifest") {
      lines.push(
        `  budget (C-end): JS ${report.budget.totalGzipKb} KB / ${report.budget.maxJsGzipKb} KB (${report.budget.withinBudget ? "OK" : "EXCEEDED"}), CSS ${report.budget.entryCssGzipKb} KB, total ${report.budget.entryTotalGzipKb} KB (${report.budget.files.length} JS, ${report.budget.cssFiles.length} CSS)`,
      );
      if (report.budget.lazyEngines.length > 0) {
        const engineSummary = report.budget.lazyEngines
          .map((engine) => `${engine.engineId}=${engine.gzipKb} KB`)
          .join(", ");
        lines.push(
          `  lazy engines: ${engineSummary} (max ${report.budget.maxEngineChunkGzipKb ?? 0} KB)`,
        );
      }
      const extras: string[] = [];
      if (report.budget.workbenchJsGzipKb !== null) {
        extras.push(`workbench JS ${report.budget.workbenchJsGzipKb} KB`);
      }
      if (report.budget.maxTemplateJsonKb !== null) {
        extras.push(`max template JSON ${report.budget.maxTemplateJsonKb} KB`);
      }
      if (extras.length > 0) {
        lines.push(`  breakdown: ${extras.join(", ")}`);
      }
    } else {
      lines.push(
        `  budget: ${report.budget.totalGzipKb} KB / ${report.budget.maxJsGzipKb} KB (${report.budget.withinBudget ? "OK" : "EXCEEDED"}) across ${report.budget.files.length} JS asset(s)`,
      );
    }
  }

  for (const issue of report.errors) {
    const location = issue.path ? `${issue.file} (${issue.path})` : issue.file;
    lines.push(`  ERROR [${issue.code}] ${location}: ${issue.message}`);
  }

  for (const warning of report.warnings) {
    const location = warning.path
      ? `${warning.file} (${warning.path})`
      : warning.file;
    lines.push(`  WARN  [${warning.code}] ${location}: ${warning.message}`);
  }

  return `${lines.join("\n")}\n`;
}

export async function runCli(
  argv: readonly string[],
  io: CliIo = DEFAULT_CLI_IO,
): Promise<number> {
  const parsed = parseCliArgs(argv);

  switch (parsed.kind) {
    case "help": {
      io.writeStdout(formatHelpText());
      return 0;
    }
    case "error": {
      io.writeStderr(`Error: ${parsed.message}\n\n${formatHelpText()}`);
      return 1;
    }
    case "new-game": {
      const result = await runNewGame(parsed.options);
      if (!result.ok) {
        io.writeStderr(`Error [${result.code}]: ${result.message}\n`);
        return 1;
      }
      const lines = [
        `Created game package ${result.packageName} (${result.engineId}):`,
        ...result.files.map((file) => `  - ${file}`),
        "",
        "Next wiring steps:",
        ...result.nextSteps.map((step, index) => `  ${index + 1}. ${step}`),
        "",
      ];
      io.writeStdout(lines.join("\n"));
      return 0;
    }
    case "new-template": {
      const result = await runNewTemplate(parsed.options);
      if (!result.ok) {
        io.writeStderr(`Error [${result.code}]: ${result.message}\n`);
        return 1;
      }
      const lines = [
        `Created activity template ${result.outputPath} (engine: ${result.engineId}, theme: ${result.theme})`,
        `Validate with: pnpm game-cli validate`,
        "",
      ];
      io.writeStdout(lines.join("\n"));
      return 0;
    }
    case "validate": {
      const report = await runValidate(parsed.options);
      if (parsed.json) {
        io.writeStdout(`${JSON.stringify(report, null, 2)}\n`);
      } else {
        io.writeStdout(formatValidationReport(report));
      }
      return report.ok ? 0 : 1;
    }
    default: {
      const _exhaustive: never = parsed;
      return _exhaustive;
    }
  }
}

function isDirectCliInvocation(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  const currentFile = path.resolve(fileURLToPath(import.meta.url));
  const invokedFile = path.resolve(entry);
  if (process.platform === "win32") {
    return currentFile.toLowerCase() === invokedFile.toLowerCase();
  }
  return currentFile === invokedFile;
}

if (isDirectCliInvocation()) {
  void runCli(process.argv.slice(2)).then((exitCode) => {
    process.exitCode = exitCode;
  });
}
