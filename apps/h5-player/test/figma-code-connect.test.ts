import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "@h5-games/contract";

const FigmaConfigSchema = z.object({
  codeConnect: z.object({
    include: z.array(z.string()).nonempty(),
    exclude: z.array(z.string()).optional(),
    label: z.literal("React"),
    language: z.literal("tsx"),
    documentUrlSubstitutions: z.record(z.string(), z.string().url()).optional(),
  }),
});

interface ParsedTemplateHeader {
  readonly filePath: string;
  readonly relPath: string;
  readonly url: string;
  readonly fileKey: string;
  readonly nodeId: string;
  readonly source: string;
  readonly component: string;
  readonly id: string;
  readonly content: string;
}

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function parseTemplateHeader(
  filePath: string,
  repoRoot: string,
): ParsedTemplateHeader {
  const content = readFileSync(filePath, "utf8");
  const relPath = path.relative(repoRoot, filePath).replaceAll("\\", "/");
  const urlMatch = /^\/\/\s*url=(.+)$/m.exec(content);
  const sourceMatch = /^\/\/\s*source=(.+)$/m.exec(content);
  const componentMatch = /^\/\/\s*component=(.+)$/m.exec(content);
  const idMatch = /\bid:\s*['"]([^'"]+)['"]/.exec(content);

  if (!urlMatch?.[1] || !sourceMatch?.[1] || !componentMatch?.[1] || !idMatch?.[1]) {
    throw new Error(`Missing Code Connect header or id in ${relPath}`);
  }

  const url = urlMatch[1].trim();
  const parsedUrl = new URL(url);
  const pathMatch = /^\/design\/([a-zA-Z0-9]+)\//.exec(parsedUrl.pathname);
  const nodeId = parsedUrl.searchParams.get("node-id");
  if (!pathMatch?.[1] || !nodeId || !/^\d+-\d+$/.test(nodeId)) {
    throw new Error(`Invalid Figma design URL or node-id in ${relPath}: ${url}`);
  }

  return {
    filePath,
    relPath,
    url,
    fileKey: pathMatch[1],
    nodeId,
    source: sourceMatch[1].trim(),
    component: componentMatch[1].trim(),
    id: idMatch[1].trim(),
    content,
  };
}

function extractEmittedJsxPropNames(
  templateContent: string,
  componentName: string,
): string[] {
  const tagRegex = new RegExp(
    `<${componentName}\\b([\\s\\S]*?)(?:/>|>)`,
    "m",
  );
  const match = tagRegex.exec(templateContent);
  if (!match?.[1]) {
    return [];
  }
  const attrSection = match[1];
  const props: string[] = [];
  for (const attrMatch of attrSection.matchAll(/^\s*([a-zA-Z][a-zA-Z0-9]*)=/gm)) {
    if (attrMatch[1]) {
      props.push(attrMatch[1]);
    }
  }
  for (const inlineMatch of attrSection.matchAll(/\s([a-zA-Z][a-zA-Z0-9]*)=/g)) {
    if (inlineMatch[1] && !props.includes(inlineMatch[1])) {
      props.push(inlineMatch[1]);
    }
  }
  return props;
}

describe("Figma v2.2.1 Code Connect templates", () => {
  const repoRoot = path.resolve(process.cwd(), "../..");
  const configPath = path.join(repoRoot, "figma.config.json");
  const figmaDir = path.join(repoRoot, "figma");

  it("ships a valid figma.config.json targeting parserless .figma.ts templates", () => {
    expect(existsSync(configPath)).toBe(true);
    const parsed = FigmaConfigSchema.parse(
      JSON.parse(readFileSync(configPath, "utf8")) as unknown,
    );
    expect(parsed.codeConnect.include).toContain("figma/**/*.figma.ts");
    expect(parsed.codeConnect.label).toBe("React");
    expect(parsed.codeConnect.language).toBe("tsx");
    expect(
      parsed.codeConnect.documentUrlSubstitutions?.["<H5_GAMES_FIGMA>"],
    ).toContain("cmC7K3GIlDak8pM8crYITU");
  });

  it("contains only parserless .figma.ts templates bound to real exported React components and valid props", () => {
    const allFiles = collectFiles(figmaDir);
    const tsxFiles = allFiles.filter((file) => file.endsWith(".figma.tsx"));
    expect(tsxFiles).toEqual([]);

    const templateFiles = allFiles.filter((file) => file.endsWith(".figma.ts"));
    expect(templateFiles.length).toBeGreaterThanOrEqual(13);

    const seenIds = new Set<string>();
    const seenNodeIds = new Set<string>();

    for (const filePath of templateFiles) {
      const tpl = parseTemplateHeader(filePath, repoRoot);
      expect(tpl.fileKey).toBe("cmC7K3GIlDak8pM8crYITU");
      expect(seenIds.has(tpl.id)).toBe(false);
      expect(seenNodeIds.has(tpl.nodeId)).toBe(false);
      seenIds.add(tpl.id);
      seenNodeIds.add(tpl.nodeId);

      // Must be parserless template format (figma.code), never parser-based figma.connect()
      expect(tpl.content).toContain("import figma from 'figma'");
      expect(tpl.content).toContain("figma.code`");
      expect(tpl.content).not.toContain("figma.connect(");
      expect(tpl.content).toContain("export default {");
      expect(tpl.content).toContain("imports:");

      // Source component file must exist and export the named component
      const sourcePath = path.join(repoRoot, tpl.source);
      expect(existsSync(sourcePath)).toBe(true);
      const sourceCode = readFileSync(sourcePath, "utf8");
      const exportPattern = new RegExp(
        `export\\s+(?:function|const)\\s+${tpl.component}\\b`,
      );
      expect(sourceCode).toMatch(exportPattern);

      // Every emitted JSX prop must exist in the component's source Props definition
      const emittedProps = extractEmittedJsxPropNames(tpl.content, tpl.component);
      for (const propName of emittedProps) {
        const propPattern = new RegExp(`readonly\\s+${propName}\\??\\s*:`);
        expect(sourceCode).toMatch(propPattern);
      }
    }
  });

  it("exhaustively maps all Figma component variant options for stateful modals and cards", () => {
    const expectedVariants: readonly {
      readonly relPath: string;
      readonly propName: string;
      readonly options: readonly string[];
    }[] = [
      {
        relPath: "figma/shell/PrizeResultModal.figma.ts",
        propName: "Kind",
        options: ["RedeemCode", "LeadCapture", "LeadSubmitted", "Miss"],
      },
      {
        relPath: "figma/shell/SettledModal.figma.ts",
        propName: "Eligible",
        options: ["True", "False"],
      },
      {
        relPath: "figma/shell/ActivityKitModal.figma.ts",
        propName: "Tab",
        options: ["Info", "Leaderboard", "Prizes"],
      },
      {
        relPath: "figma/workbench/TemplateCard.figma.ts",
        propName: "State",
        options: ["Default", "Hover"],
      },
      {
        relPath: "figma/workbench/PricingCard.figma.ts",
        propName: "Tier",
        options: ["Standard", "Featured"],
      },
      {
        relPath: "figma/workbench/SkinPreviewDrawer.figma.ts",
        propName: "Preset",
        options: ["Light", "Dark"],
      },
      {
        relPath: "figma/workbench/RedeemVerifyDesk.figma.ts",
        propName: "Status",
        options: ["Idle", "Success", "Error"],
      },
      {
        relPath: "figma/shell/LeadCaptureForm.figma.ts",
        propName: "State",
        options: ["Default", "ValidationError", "Submitting"],
      },
    ];

    for (const spec of expectedVariants) {
      const content = readFileSync(path.join(repoRoot, spec.relPath), "utf8");
      expect(content).toContain(`getEnum('${spec.propName}'`);
      for (const option of spec.options) {
        expect(content).toMatch(new RegExp(`\\b${option}\\s*:`));
      }
    }
  });
});
