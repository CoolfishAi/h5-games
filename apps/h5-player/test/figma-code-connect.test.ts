import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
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

function buildSyntheticJsxFromFigmaCode(templateContent: string): {
  readonly snippet: string;
  readonly interpolatedIdentifiers: ReadonlySet<string>;
} {
  const sf = ts.createSourceFile(
    "template.figma.ts",
    templateContent,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  let snippet: string | null = null;
  const interpolatedIdentifiers = new Set<string>();

  function collectIds(node: ts.Node): void {
    if (ts.isIdentifier(node)) {
      interpolatedIdentifiers.add(node.text);
    }
    ts.forEachChild(node, collectIds);
  }

  function visit(node: ts.Node): void {
    if (
      ts.isTaggedTemplateExpression(node) &&
      ts.isPropertyAccessExpression(node.tag) &&
      ts.isIdentifier(node.tag.expression) &&
      node.tag.expression.text === "figma" &&
      node.tag.name.text === "code"
    ) {
      if (ts.isNoSubstitutionTemplateLiteral(node.template)) {
        snippet = node.template.text;
      } else if (ts.isTemplateExpression(node.template)) {
        let out = node.template.head.text;
        for (const span of node.template.templateSpans) {
          collectIds(span.expression);
          out += "__FIGMA_EXPR__" + span.literal.text;
        }
        snippet = out;
      }
      return;
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  if (snippet === null) {
    throw new Error("Template is missing a figma.code tagged template literal");
  }
  return { snippet, interpolatedIdentifiers };
}

function extractEmittedJsxPropNames(
  templateContent: string,
  componentName: string,
): readonly string[] {
  const { snippet } = buildSyntheticJsxFromFigmaCode(templateContent);
  // Wrap snippet in a JSX fragment so leading comments + JSX element parse cleanly
  const wrapped = `const __example = (<>${snippet}</>);`;
  const transpiled = ts.transpileModule(wrapped, {
    fileName: "example.tsx",
    reportDiagnostics: true,
    compilerOptions: {
      jsx: ts.JsxEmit.Preserve,
      target: ts.ScriptTarget.ESNext,
    },
  });
  const syntaxErrors = (transpiled.diagnostics ?? []).filter(
    (d) => d.category === ts.DiagnosticCategory.Error,
  );
  if (syntaxErrors.length > 0) {
    throw new Error(
      `Invalid JSX emitted for <${componentName}>: ${syntaxErrors
        .map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "))
        .join("; ")}`,
    );
  }
  const jsxSf = ts.createSourceFile(
    "example.tsx",
    wrapped,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  const props: string[] = [];
  let foundComponent = false;

  function visit(node: ts.Node): void {
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      if (node.tagName.getText(jsxSf) === componentName) {
        foundComponent = true;
        for (const attr of node.attributes.properties) {
          if (ts.isJsxAttribute(attr)) {
            const name = attr.name.getText(jsxSf);
            if (!props.includes(name)) {
              props.push(name);
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(jsxSf);
  if (!foundComponent) {
    throw new Error(`Did not find emitted <${componentName}> JSX element`);
  }
  return props;
}

function collectTypeMemberNames(
  sf: ts.SourceFile,
  typeNode: ts.TypeNode | undefined,
  seenRefs = new Set<string>(),
): ReadonlySet<string> {
  const names = new Set<string>();
  if (!typeNode) {
    return names;
  }

  if (ts.isTypeLiteralNode(typeNode)) {
    for (const member of typeNode.members) {
      if (
        (ts.isPropertySignature(member) || ts.isMethodSignature(member)) &&
        member.name
      ) {
        const rawName = ts.isIdentifier(member.name)
          ? member.name.text
          : ts.isStringLiteral(member.name)
            ? member.name.text
            : member.name.getText(sf);
        names.add(rawName);
      }
    }
    return names;
  }

  if (ts.isIntersectionTypeNode(typeNode)) {
    for (const part of typeNode.types) {
      for (const n of collectTypeMemberNames(sf, part, seenRefs)) {
        names.add(n);
      }
    }
    return names;
  }

  if (ts.isTypeReferenceNode(typeNode)) {
    const typeName = typeNode.typeName.getText(sf);
    if (seenRefs.has(typeName)) {
      return names;
    }
    seenRefs.add(typeName);
    for (const stmt of sf.statements) {
      if (ts.isInterfaceDeclaration(stmt) && stmt.name.text === typeName) {
        for (const member of stmt.members) {
          if (
            (ts.isPropertySignature(member) || ts.isMethodSignature(member)) &&
            member.name
          ) {
            const rawName = ts.isIdentifier(member.name)
              ? member.name.text
              : ts.isStringLiteral(member.name)
                ? member.name.text
                : member.name.getText(sf);
            names.add(rawName);
          }
        }
        for (const clause of stmt.heritageClauses ?? []) {
          for (const expr of clause.types) {
            const baseName = expr.expression.getText(sf);
            const syntheticRef = ts.factory.createTypeReferenceNode(baseName);
            for (const n of collectTypeMemberNames(sf, syntheticRef, seenRefs)) {
              names.add(n);
            }
          }
        }
      } else if (ts.isTypeAliasDeclaration(stmt) && stmt.name.text === typeName) {
        for (const n of collectTypeMemberNames(sf, stmt.type, seenRefs)) {
          names.add(n);
        }
      }
    }
  }

  return names;
}

function extractComponentDeclaredProps(
  sourceCode: string,
  componentName: string,
): ReadonlySet<string> {
  const sf = ts.createSourceFile(
    "component.tsx",
    sourceCode,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  for (const stmt of sf.statements) {
    const isExported = Boolean(
      ts.canHaveModifiers(stmt) &&
        ts.getModifiers(stmt)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword),
    );
    if (!isExported) {
      continue;
    }

    if (ts.isFunctionDeclaration(stmt) && stmt.name?.text === componentName) {
      const firstParam = stmt.parameters[0];
      return collectTypeMemberNames(sf, firstParam?.type);
    }

    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.name.text === componentName) {
          if (
            decl.initializer &&
            (ts.isArrowFunction(decl.initializer) ||
              ts.isFunctionExpression(decl.initializer))
          ) {
            const firstParam = decl.initializer.parameters[0];
            return collectTypeMemberNames(sf, firstParam?.type);
          }
        }
      }
    }
  }

  throw new Error(`Exported component "${componentName}" not found in source file`);
}

function findUnusedTopLevelVoidDiscards(templateContent: string): readonly string[] {
  const sf = ts.createSourceFile(
    "template.figma.ts",
    templateContent,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const discards: string[] = [];
  for (const stmt of sf.statements) {
    if (
      ts.isExpressionStatement(stmt) &&
      ts.isVoidExpression(stmt.expression) &&
      ts.isIdentifier(stmt.expression.expression)
    ) {
      discards.push(stmt.expression.expression.text);
    }
  }
  return discards;
}

function verifyEnumFlowsToFigmaCode(
  templateContent: string,
  enumPropName: string,
): boolean {
  const sf = ts.createSourceFile(
    "template.figma.ts",
    templateContent,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const { interpolatedIdentifiers } = buildSyntheticJsxFromFigmaCode(templateContent);

  const enumVars = new Set<string>();
  const deps = new Map<string, Set<string>>();

  const collectRefs = (node: ts.Node, out: Set<string>): void => {
    if (ts.isIdentifier(node)) out.add(node.text);
    ts.forEachChild(node, (child) => collectRefs(child, out));
  };

  for (const stmt of sf.statements) {
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.initializer) continue;
        const name = decl.name.text;
        const init = decl.initializer;
        if (
          ts.isCallExpression(init) &&
          ts.isPropertyAccessExpression(init.expression) &&
          init.expression.name.text === "getEnum" &&
          init.arguments[0] &&
          ts.isStringLiteral(init.arguments[0]) &&
          init.arguments[0].text === enumPropName
        ) {
          enumVars.add(name);
        } else {
          const refs = new Set<string>();
          collectRefs(init, refs);
          deps.set(name, refs);
        }
      }
    } else if (ts.isIfStatement(stmt)) {
      // Track `let drawExpr; if (kind === ...) drawExpr = ...` style assignments
      const condRefs = new Set<string>();
      collectRefs(stmt.expression, condRefs);
      const recordAssigned = (node: ts.Node): void => {
        if (
          ts.isBinaryExpression(node) &&
          node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          ts.isIdentifier(node.left)
        ) {
          const target = node.left.text;
          const existing = deps.get(target) ?? new Set<string>();
          for (const r of condRefs) existing.add(r);
          deps.set(target, existing);
        }
        ts.forEachChild(node, recordAssigned);
      };
      recordAssigned(stmt);
    }
  }

  const reachable = new Set<string>(enumVars);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [varName, refs] of deps) {
      if (reachable.has(varName)) continue;
      for (const r of refs) {
        if (reachable.has(r)) {
          reachable.add(varName);
          grew = true;
          break;
        }
      }
    }
  }

  for (const id of interpolatedIdentifiers) {
    if (reachable.has(id)) return true;
  }
  return false;
}

describe("Figma v2.3 Code Connect templates", () => {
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

  it("contains only parserless .figma.ts templates bound to real exported React components and exact scoped props", () => {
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

      // No dead top-level `void state` / `void instance` discards
      expect(findUnusedTopLevelVoidDiscards(tpl.content)).toEqual([]);

      // Source component file must exist and export the named component
      const sourcePath = path.join(repoRoot, tpl.source);
      expect(existsSync(sourcePath)).toBe(true);
      const sourceCode = readFileSync(sourcePath, "utf8");
      const declaredProps = extractComponentDeclaredProps(
        sourceCode,
        tpl.component,
      );

      // AST-parse emitted JSX props (handles arrow functions like () => ... without early > cutoff)
      const emittedProps = extractEmittedJsxPropNames(tpl.content, tpl.component);
      for (const propName of emittedProps) {
        expect(
          declaredProps.has(propName),
          `${tpl.relPath} emitted undeclared prop "${propName}" for ${tpl.component}`,
        ).toBe(true);
      }
    }

    // Verify AST parser extracts props that appear AFTER arrow-function props (`=>`)
    const templateCardProps = extractEmittedJsxPropNames(
      readFileSync(path.join(repoRoot, "figma/workbench/TemplateCard.figma.ts"), "utf8"),
      "ActivityGallery",
    );
    expect(templateCardProps).toContain("onRetry");
    expect(templateCardProps).toContain("onSelectActivity");

    const settledProps = extractEmittedJsxPropNames(
      readFileSync(path.join(repoRoot, "figma/shell/SettledModal.figma.ts"), "utf8"),
      "SettledModal",
    );
    expect(settledProps).toContain("onDraw");
    expect(settledProps).toContain("onReplay");
    expect(settledProps).toContain("onClose");

    // Verify SkinSlotRow sanitizes arbitrary Figma text layers via JSON.stringify
    const skinSlotRow = readFileSync(
      path.join(repoRoot, "figma/workbench/SkinSlotRow.figma.ts"),
      "utf8",
    );
    expect(skinSlotRow).toContain("JSON.stringify(slotKey)");
    expect(skinSlotRow).toContain("JSON.stringify(hexValue)");
    expect(skinSlotRow).not.toContain('currentSkin={{ ${slotKey}: "${hexValue}" }}');
  });

  it("exhaustively maps all Figma component variant options and uses each enum in emitted output", () => {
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
      expect(
        verifyEnumFlowsToFigmaCode(content, spec.propName),
        `${spec.relPath} getEnum('${spec.propName}') must flow into figma.code`,
      ).toBe(true);
    }
  });
});
