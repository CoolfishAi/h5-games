import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface TokenAliasValue {
  readonly aliasOf: string;
  readonly resolved: string | number;
}

type TokenModeValue = string | number | TokenAliasValue;

interface FigmaVariableRecord {
  readonly name: string;
  readonly resolvedType: string;
  readonly webSyntax: string | null;
  readonly modes: Readonly<Record<string, TokenModeValue>>;
}

interface FigmaCollectionRecord {
  readonly name: string;
  readonly modes: readonly string[];
  readonly variableCount: number;
  readonly variables: readonly FigmaVariableRecord[];
}

interface FigmaTokensSnapshot {
  readonly source: {
    readonly fileKey: string;
    readonly fileVersionId: string;
    readonly version: string;
  };
  readonly collections: readonly FigmaCollectionRecord[];
  readonly textStyles: readonly { readonly name: string }[];
  readonly effectStyles: readonly { readonly name: string }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTokenModeValue(value: unknown): value is TokenModeValue {
  if (typeof value === "string" || typeof value === "number") {
    return true;
  }
  return (
    isRecord(value) &&
    typeof value.aliasOf === "string" &&
    (typeof value.resolved === "string" || typeof value.resolved === "number")
  );
}

function parseSnapshot(raw: unknown): FigmaTokensSnapshot {
  if (
    !isRecord(raw) ||
    !isRecord(raw.source) ||
    typeof raw.source.fileKey !== "string" ||
    typeof raw.source.fileVersionId !== "string" ||
    typeof raw.source.version !== "string" ||
    !Array.isArray(raw.collections) ||
    !Array.isArray(raw.textStyles) ||
    !Array.isArray(raw.effectStyles)
  ) {
    throw new Error("Invalid figma-tokens.v2.2.json root shape");
  }

  const collections: FigmaCollectionRecord[] = raw.collections.map((entry) => {
    if (
      !isRecord(entry) ||
      typeof entry.name !== "string" ||
      !Array.isArray(entry.modes) ||
      typeof entry.variableCount !== "number" ||
      !Array.isArray(entry.variables)
    ) {
      throw new Error("Invalid collection entry in figma-tokens.v2.2.json");
    }
    const modes = entry.modes.map((m) => {
      if (typeof m !== "string") {
        throw new Error("Invalid mode name");
      }
      return m;
    });
    const variables: FigmaVariableRecord[] = entry.variables.map((v) => {
      if (
        !isRecord(v) ||
        typeof v.name !== "string" ||
        typeof v.resolvedType !== "string" ||
        (v.webSyntax !== null && typeof v.webSyntax !== "string") ||
        !isRecord(v.modes)
      ) {
        throw new Error("Invalid variable entry in figma-tokens.v2.2.json");
      }
      const modeMap: Record<string, TokenModeValue> = {};
      for (const [modeName, modeVal] of Object.entries(v.modes)) {
        if (!isTokenModeValue(modeVal)) {
          throw new Error(`Invalid mode value for ${v.name}.${modeName}`);
        }
        modeMap[modeName] = modeVal;
      }
      return {
        name: v.name,
        resolvedType: v.resolvedType,
        webSyntax: v.webSyntax,
        modes: modeMap,
      };
    });
    return {
      name: entry.name,
      modes,
      variableCount: entry.variableCount,
      variables,
    };
  });

  const textStyles = raw.textStyles.map((s) => {
    if (!isRecord(s) || typeof s.name !== "string") {
      throw new Error("Invalid text style entry");
    }
    return { name: s.name };
  });

  const effectStyles = raw.effectStyles.map((s) => {
    if (!isRecord(s) || typeof s.name !== "string") {
      throw new Error("Invalid effect style entry");
    }
    return { name: s.name };
  });

  return {
    source: {
      fileKey: raw.source.fileKey,
      fileVersionId: raw.source.fileVersionId,
      version: raw.source.version,
    },
    collections,
    textStyles,
    effectStyles,
  };
}

function unwrapModeValue(value: TokenModeValue): string | number {
  return typeof value === "object" ? value.resolved : value;
}

function extractCssVarName(webSyntax: string | null): string | null {
  if (webSyntax === null) {
    return null;
  }
  const match = /^var\((--[a-z0-9-]+)\)$/i.exec(webSyntax);
  return match?.[1] ?? null;
}

function normalizeCssColor(value: string | number): string {
  const str = String(value);
  return str.startsWith("#") ? str.toLowerCase() : str;
}

function parseBlockVars(css: string, selector: string): Map<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`, "m").exec(css);
  const vars = new Map<string, string>();
  if (!match?.[1]) {
    return vars;
  }
  for (const decl of match[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const key = decl[1];
    const val = decl[2];
    if (key && val) {
      vars.set(key, val.trim().toLowerCase());
    }
  }
  return vars;
}

describe("Figma v2.2 Design Tokens sync", () => {
  const repoRoot = path.resolve(process.cwd(), "../..");
  const jsonPath = path.resolve(
    process.cwd(),
    "src/tokens/figma-tokens.v2.2.json",
  );
  const cssPath = path.resolve(process.cwd(), "src/tokens/figma-tokens.css");
  const stylesPath = path.resolve(process.cwd(), "src/styles.css");
  const shellCssPath = path.join(repoRoot, "packages/shell/src/shell.css");

  const snapshot = parseSnapshot(
    JSON.parse(readFileSync(jsonPath, "utf8")) as unknown,
  );
  const tokensCss = readFileSync(cssPath, "utf8");
  const stylesCss = readFileSync(stylesPath, "utf8");
  const shellCss = readFileSync(shellCssPath, "utf8");

  it("records the complete Figma v2.2 token inventory", () => {
    expect(snapshot.source.fileKey).toBe("cmC7K3GIlDak8pM8crYITU");
    expect(snapshot.source.version).toBe("v2.2");
    expect(snapshot.collections).toHaveLength(5);
    expect(snapshot.textStyles).toHaveLength(18);
    expect(snapshot.effectStyles).toHaveLength(6);
    const totalVars = snapshot.collections.reduce(
      (sum, col) => sum + col.variables.length,
      0,
    );
    expect(totalVars).toBe(111);
  });

  it("keeps every Semantic Color (Light & Dark), Spacing, and Radius CSS var aligned with Figma", () => {
    const rootVars = parseBlockVars(tokensCss, ":root");
    const darkVars = parseBlockVars(tokensCss, '[data-theme="dark"]');

    const semantic = snapshot.collections.find(
      (c) => c.name === "02 · Semantic Color",
    );
    const spacing = snapshot.collections.find((c) => c.name === "03 · Spacing");
    const radius = snapshot.collections.find((c) => c.name === "04 · Radius");
    expect(semantic).toBeDefined();
    expect(spacing).toBeDefined();
    expect(radius).toBeDefined();

    for (const v of semantic?.variables ?? []) {
      const cssVar = extractCssVarName(v.webSyntax);
      expect(cssVar).not.toBeNull();
      if (!cssVar) continue;
      const lightVal = v.modes.Light;
      const darkVal = v.modes.Dark;
      expect(lightVal).toBeDefined();
      expect(darkVal).toBeDefined();
      if (lightVal !== undefined) {
        expect(rootVars.get(cssVar)).toBe(
          normalizeCssColor(unwrapModeValue(lightVal)),
        );
      }
      if (darkVal !== undefined) {
        expect(darkVars.get(cssVar)).toBe(
          normalizeCssColor(unwrapModeValue(darkVal)),
        );
      }
    }

    for (const v of [...(spacing?.variables ?? []), ...(radius?.variables ?? [])]) {
      const cssVar = extractCssVarName(v.webSyntax);
      expect(cssVar).not.toBeNull();
      if (!cssVar) continue;
      const rawVal = v.modes.Value;
      expect(rawVal).toBeDefined();
      if (rawVal !== undefined) {
        expect(rootVars.get(cssVar)).toBe(`${String(unwrapModeValue(rawVal))}px`);
      }
    }
  });

  it("exposes all 8 H5 Theme Archetype presets in CSS and wires styles.css & shell.css", () => {
    const h5Themes = snapshot.collections.find(
      (c) => c.name === "05 · H5 Theme Presets",
    );
    expect(h5Themes?.modes).toHaveLength(8);
    for (const mode of h5Themes?.modes ?? []) {
      const slug = mode
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const presetVars = parseBlockVars(tokensCss, `[data-h5-theme="${slug}"]`);
      expect(presetVars.size).toBe(6);
      for (const v of h5Themes?.variables ?? []) {
        const cssVar = extractCssVarName(v.webSyntax);
        const rawVal = v.modes[mode];
        if (cssVar && rawVal !== undefined) {
          expect(presetVars.get(cssVar)).toBe(
            normalizeCssColor(unwrapModeValue(rawVal)),
          );
        }
      }
    }

    expect(stylesCss).toContain('@import "./tokens/figma-tokens.css";');

    const shellRoot = parseBlockVars(shellCss, ":root");
    for (const required of [
      "--h5-glass-bg",
      "--h5-glass-border",
      "--h5-scrim-top",
      "--h5-scrim-bottom",
      "--h5-text-on-stage",
      "--h5-text-on-stage-muted",
    ]) {
      expect(shellRoot.has(required)).toBe(true);
    }

    for (const forbidden of [
      "primaryColor",
      "themeSecondary",
      "buttonLabel",
      "SLOT_ALIASES",
    ]) {
      expect(tokensCss).not.toContain(forbidden);
      expect(readFileSync(jsonPath, "utf8")).not.toContain(forbidden);
    }
  });
});
