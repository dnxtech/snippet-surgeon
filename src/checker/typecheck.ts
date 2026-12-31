/**
 * Type-checks code blocks against one published SDK version and keeps only the errors
 * the SDK is responsible for. Blocks are often fragments, so undeclared names, local
 * files and other libraries are not counted against the docs.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import ts from "typescript";
import type { Block } from "./extract.ts";

export const SDK = "@anomaorg/anoma-app-sdk";
export const VERSIONS = ["0.18.1", "1.0.0", "2.0.0", "2.0.1"] as const;
/**
 * These releases depend on a preview build (a pkg.pr.new URL) of `arm-bindings`, which
 * npm refuses when remote packages are disabled. They are checked with the registry
 * release instead, and the report says so.
 */
export const SUBSTITUTED: Record<string, string> = { "1.0.0": "2.0.0", "2.0.0": "2.0.0" };

export const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));

export type Problem = {
  page: string;
  block: number;
  heading: string;
  line: number;
  kind: "missing from the SDK" | "used in a way the SDK does not allow";
  code: number;
  reason: string;
};

export type Result = {
  version: string;
  problems: Problem[];
  /** Distinct names the docs import from the SDK. */
  importedNames: string[];
  /** Of those, names this version exports nowhere. */
  missingNames: string[];
  /** Names still exported, but imported by the docs from a path this version no longer has. */
  movedNames: string[];
  removedPaths: string[];
  unparsed: { page: string; block: number }[];
};

/** Installs one SDK version into `.cache/`, with install scripts off. */
export const installSdk = async (version: string): Promise<string> => {
  const dir = join(ROOT, ".cache", "sdk", version);
  const marker = join(dir, ".installed");
  if (!existsSync(marker)) {
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    const substitute = SUBSTITUTED[version];
    const overrides = substitute ? { overrides: { "@anomaorg/arm-bindings": substitute } } : {};
    await writeFile(join(dir, "package.json"), JSON.stringify({ private: true, ...overrides }));
    await promisify(execFile)(
      "npm",
      ["install", "--ignore-scripts", "--no-audit", "--no-fund", `${SDK}@${version}`, "viem@2"],
      { cwd: dir, maxBuffer: 10_000_000 },
    );
    await writeFile(marker, "");
  }
  return dir;
};

const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.Preserve,
  lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  types: [],
  strict: false,
  strictNullChecks: true,
  noEmit: true,
  skipLibCheck: true,
  allowImportingTsExtensions: true,
};

/** Module and export errors. */
const MISSING = new Set([2305, 2307, 2459, 2460, 2614, 2724, 2792]);
/** Shape errors, counted only when the thing misused is declared by the SDK. */
const MISUSE = new Set([2322, 2339, 2345, 2353, 2551, 2554, 2555, 2559, 2561, 2673, 2674, 2739, 2740, 2741, 2769]);

const declaredBySdk = (symbol: ts.Symbol | undefined, checker: ts.TypeChecker): boolean => {
  if (!symbol) return false;
  const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  return (target.declarations ?? []).some((d) => d.getSourceFile().fileName.includes("/node_modules/@anomaorg/"));
};

/** Is the call, construction or property access around this error about an SDK declaration? */
const blamesSdk = (file: ts.SourceFile, position: number, checker: ts.TypeChecker): boolean => {
  let node: ts.Node | undefined = file;
  for (let next: ts.Node | undefined = node; next; next = ts.forEachChild(next, (child) =>
    child.getStart(file) <= position && position < child.getEnd() ? child : undefined,
  )) {
    node = next;
  }
  const typeFromSdk = (expression: ts.Node) => {
    const type = checker.getTypeAtLocation(expression);
    return declaredBySdk(type.getSymbol(), checker) || declaredBySdk(type.aliasSymbol, checker);
  };
  for (; node && !ts.isSourceFile(node); node = node.parent) {
    if (ts.isPropertyAccessExpression(node)) {
      if (typeFromSdk(node.expression) || declaredBySdk(checker.getSymbolAtLocation(node.name), checker)) return true;
    }
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const callee = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
      return declaredBySdk(checker.getSymbolAtLocation(callee), checker) || declaredBySdk(checker.getResolvedSignature(node)?.declaration && checker.getTypeAtLocation(node.expression).getSymbol(), checker);
    }
    if (ts.isObjectLiteralExpression(node)) {
      const contextual = checker.getContextualType(node);
      if (declaredBySdk(contextual?.aliasSymbol ?? contextual?.getSymbol(), checker)) return true;
    }
    if (ts.isVariableDeclaration(node) && node.type && typeFromSdk(node.name)) return true;
  }
  return false;
};

const tidy = (diagnostic: ts.Diagnostic) => {
  const text = ts.flattenDiagnosticMessageText(diagnostic.messageText, " ").split("\n")[0]!;
  // Long inline types would quote the docs' own code back.
  return text.replace(/\{[^{}]{40,}\}/g, "{ … }").replace(/"[^"]*\/node_modules\//g, '"').slice(0, 220);
};

/** `files` are absolute paths that resolve the SDK from the version under test. */
export const checkFiles = (files: string[]) => {
  const program = ts.createProgram(files, OPTIONS);
  const checker = program.getTypeChecker();
  const rootFile = files[0] && ts.resolveModuleName(SDK, files[0], OPTIONS, ts.sys).resolvedModule?.resolvedFileName;
  const rootSource = rootFile ? program.getSourceFile(rootFile) : undefined;
  const rootModule = rootSource && checker.getSymbolAtLocation(rootSource);
  const atRoot = new Set(rootModule ? checker.getExportsOfModule(rootModule).map((s) => s.name) : []);
  return files.map((path) => {
    const source = program.getSourceFile(path)!;
    const syntax = program.getSyntacticDiagnostics(source);
    const imported: string[] = [];
    const missing: string[] = [];
    const moved: string[] = [];
    const removed: string[] = [];
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      if (!statement.moduleSpecifier.text.startsWith(SDK)) continue;
      const module = checker.getSymbolAtLocation(statement.moduleSpecifier);
      if (!module) removed.push(statement.moduleSpecifier.text);
      const exported = new Set(module ? checker.getExportsOfModule(module).map((s) => s.name) : []);
      const bindings = statement.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) {
        for (const element of bindings.elements) {
          const name = (element.propertyName ?? element.name).text;
          imported.push(name);
          if (!exported.has(name)) (atRoot.has(name) ? moved : missing).push(name);
        }
      }
    }
    const found =
      syntax.length > 0
        ? []
        : program.getSemanticDiagnostics(source).flatMap((d) => {
            const position = d.start ?? 0;
            const reason = tidy(d);
            const isMissing = MISSING.has(d.code) && reason.includes(SDK);
            if (!isMissing && !(MISUSE.has(d.code) && blamesSdk(source, position, checker))) return [];
            return [
              {
                line: source.getLineAndCharacterOfPosition(position).line + 1,
                kind: isMissing ? ("missing from the SDK" as const) : ("used in a way the SDK does not allow" as const),
                code: d.code,
                reason,
              },
            ];
          });
    return { path, parsed: syntax.length === 0, found, imported, missing, moved, removed };
  });
};

export const checkBlocks = async (version: string, blocks: Block[]): Promise<Result> => {
  const dir = await installSdk(version);
  const out = join(dir, "blocks");
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const byPath = new Map<string, Block>();
  for (const block of blocks) {
    const path = join(out, `${block.page}-${block.block}.${block.lang}`);
    // `export {}` makes each block its own module, so blocks do not see each other.
    await writeFile(path, `${block.code}\nexport {};\n`);
    byPath.set(path, block);
  }

  // The root module is only in the program if some file imports it.
  const probe = join(out, "root-probe.ts");
  await writeFile(probe, `export * from "${SDK}";\n`);
  const checked = checkFiles([...byPath.keys(), probe]).filter((c) => c.path !== probe);
  const names = (pick: (c: (typeof checked)[number]) => string[]) => [...new Set(checked.flatMap(pick))].sort();
  return {
    version,
    problems: checked.flatMap((c) => {
      const { page, block, heading } = byPath.get(c.path)!;
      return c.found.map((problem) => ({ page, block, heading, ...problem }));
    }),
    importedNames: names((c) => c.imported),
    missingNames: names((c) => c.missing),
    movedNames: names((c) => c.moved).filter((name) => !checked.some((c) => c.missing.includes(name))),
    removedPaths: names((c) => c.removed),
    unparsed: checked.filter((c) => !c.parsed).map((c) => {
      const { page, block } = byPath.get(c.path)!;
      return { page, block };
    }),
  };
};

/** Checks this repository's own replacements against the current SDK, the same way. */
export const checkExamples = async (version: string, files: string[]) => {
  const dir = await installSdk(version);
  const out = join(dir, "examples");
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const paths = await Promise.all(
    files.map(async (name) => {
      const path = join(out, name);
      await writeFile(path, await import("node:fs/promises").then((fs) => fs.readFile(join(ROOT, "examples", name), "utf8")));
      return path;
    }),
  );
  return checkFiles(paths);
};
