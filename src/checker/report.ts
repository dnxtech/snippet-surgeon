/** Writes the report as data and as one self-contained page (the project's website). */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DOCS_ORIGIN, fetchPages, type Page } from "./extract.ts";
import { checkBlocks, checkExamples, ROOT, SUBSTITUTED, VERSIONS, type Result } from "./typecheck.ts";

export type Report = {
  generatedAt: string;
  current: string;
  pages: { page: string; url: string; fetchedAt: string; codeHash: string; blocks: number }[];
  results: Result[];
  examples: { file: string; errors: number }[];
};

export const buildReport = async (pages?: Page[], versions: readonly string[] = VERSIONS): Promise<Report> => {
  const docs = pages ?? (await fetchPages());
  const blocks = docs.flatMap((p) => p.blocks);
  const results: Result[] = [];
  for (const version of versions) results.push(await checkBlocks(version, blocks));
  const current = versions.at(-1)!;
  const files = (await readdir(join(ROOT, "examples"))).filter((f) => f.endsWith(".ts")).sort();
  const examples = (await checkExamples(current, files)).map((c) => ({
    file: c.path.split("/").pop()!,
    errors: c.found.length + c.missing.length + c.moved.length + (c.parsed ? 0 : 1),
  }));
  return {
    generatedAt: new Date().toISOString(),
    current,
    pages: docs.map((p) => ({ page: p.page, url: p.url, fetchedAt: p.fetchedAt, codeHash: p.codeHash, blocks: p.blocks.length })),
    results,
    examples,
  };
};

export const failingBlocks = (result: Result) => new Set(result.problems.map((p) => `${p.page}#${p.block}`));

const esc = (value: string) => value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export const renderHtml = (report: Report): string => {
  const now = report.results.find((r) => r.version === report.current)!;
  const totalBlocks = report.pages.reduce((n, p) => n + p.blocks, 0);
  const keys = [...new Set(report.results.flatMap((r) => [...failingBlocks(r)]))].sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  );

  const history = keys
    .map((key) => {
      const [page, block] = key.split("#") as [string, string];
      const heading = report.results.flatMap((r) => r.problems).find((p) => p.page === page && p.block === Number(block))!.heading;
      const cells = report.results
        .map((r) => (failingBlocks(r).has(key) ? '<td class="bad">fails</td>' : '<td class="ok">ok</td>'))
        .join("");
      return `<tr><td><a href="${DOCS_ORIGIN}/${esc(page)}">${esc(page)}</a> block ${block}<br><small>${esc(heading)}</small></td>${cells}</tr>`;
    })
    .join("\n");

  const details = report.pages
    .map((page) => {
      const problems = now.problems.filter((p) => p.page === page.page);
      if (problems.length === 0) return "";
      const rows = problems
        .map((p) => `<li><b>block ${p.block}, line ${p.line}</b> <span class="kind">${esc(p.kind)}</span><br><code>TS${p.code}: ${esc(p.reason)}</code></li>`)
        .join("\n");
      return `<details><summary>${esc(page.page)} <span class="count">${problems.length}</span></summary><ul>${rows}</ul></details>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Snippet Surgeon: which AnomaPay examples still compile</title>
<style>
:root{color-scheme:light dark;--line:#8884;--bad:#c0362c;--ok:#1a7f4b}
body{font:16px/1.5 system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem}
h1{font-size:1.9rem;margin-bottom:0}h2{margin-top:2.5rem}
.big{font-size:2.6rem;font-weight:700;color:var(--bad);margin:.2rem 0}
table{border-collapse:collapse;width:100%}th,td{border:1px solid var(--line);padding:.3rem .5rem;text-align:left;vertical-align:top}
.bad{color:var(--bad);font-weight:600}.ok{color:var(--ok)}
code{font-size:.85rem;overflow-wrap:anywhere}small,.kind{opacity:.7}
.count{color:var(--bad);font-weight:700}li{margin:.5rem 0}
.sim{border:2px dashed var(--bad);padding:.6rem 1rem;border-radius:.4rem}
.scroll{overflow-x:auto}
</style>
</head>
<body>
<h1>Snippet Surgeon</h1>
<p>Checks the code in AnomaPay's SDK docs against the published SDK. An independent project, not affiliated with Anoma or Heliax.</p>
<p class="big">${now.missingNames.length} of ${now.importedNames.length} imported names are gone</p>
<p>The docs import them from <code>@anomaorg/anoma-app-sdk</code>, and ${esc(report.current)} does not export them.
${now.movedNames.length} more still exist, but not at the import path the docs use. ${failingBlocks(now).size} of ${totalBlocks} TypeScript blocks on ${report.pages.length} pages do not type-check.
Checked ${esc(report.generatedAt.slice(0, 10))}.</p>
<p><a href="https://github.com/dnxtech/snippet-surgeon">Code, fixed examples and how to reproduce this</a> · <a href="snippet-surgeon.mp4">Watch the 90-second demo</a></p>

<h2>What fails on which release</h2>
<p>${failingBlocks(report.results[0]!).size} blocks already fail on ${esc(report.results[0]!.version)}, the oldest release checked. 1.1.0 and 1.2.0 were not checked.</p>
<div class="scroll"><table>
<tr><th>Docs block</th>${report.results.map((r) => `<th>${esc(r.version)}</th>`).join("")}</tr>
<tr><td><b>Imported names gone</b></td>${report.results.map((r) => `<td><b>${r.missingNames.length}</b></td>`).join("")}</tr>
<tr><td><b>Import paths removed</b></td>${report.results.map((r) => `<td><b>${r.removedPaths.length}</b></td>`).join("")}</tr>
<tr><td><b>Blocks failing</b></td>${report.results.map((r) => `<td><b>${failingBlocks(r).size}</b></td>`).join("")}</tr>
${history}
</table></div>
<p><small>${report.results.filter((r) => SUBSTITUTED[r.version]).map((r) => esc(r.version)).join(" and ")} declare a preview-build dependency
(a <code>pkg.pr.new</code> address), so they were checked with the registry release of <code>arm-bindings</code> instead.</small></p>

<h2>Every failing line, SDK ${esc(report.current)}</h2>
${details}

<h2>Replacements</h2>
<p>Deposit, private send, withdraw and balance, rewritten for SDK ${esc(report.current)} and checked the same way:
${report.examples.map((e) => `<code>${esc(e.file)}</code> <span class="${e.errors ? "bad" : "ok"}">${e.errors ? `${e.errors} errors` : "ok"}</span>`).join(", ")}.
Swaps and earn are flagged above and not rewritten.</p>
<p class="sim"><b>Simulated.</b> The replacements have run end to end only on a local fork of BNB Chain with proof checking switched off and a stand-in for Anoma's backend. On 2026-12-31 Anoma's transfer and compliance circuits, the ones the BNB Chain contracts name, accepted what the replacements build for a deposit, a send and a withdrawal. The circuits were executed, not proved. This does not show that a proof was generated or verified on chain, that Anoma's service accepts these requests, or that a payment is private.</p>

<h2>Limits of this check</h2>
<p>It is a type check: it finds code that cannot compile, not code that compiles and then fails. Errors from fragments (undeclared names, local files, other libraries) are not counted.
${now.unparsed.length} block(s) could not be parsed and are not counted.</p>
<p>Gone (${esc(report.current)}): <code>${esc(now.missingNames.join(", "))}</code></p>
<p>Elsewhere now: ${now.movedNames.map((n) => `<code>${esc(n)}</code> in <code>${esc(now.movedTo[n]!)}</code>`).join(", ")}.
Import paths that no longer exist: <code>${esc(now.removedPaths.join(", "))}</code></p>

<h2>Pages checked</h2>
<div class="scroll"><table><tr><th>Page</th><th>Blocks</th><th>Fetched</th><th>Code hash</th></tr>
${report.pages.map((p) => `<tr><td><a href="${esc(p.url)}">${esc(p.page)}</a></td><td>${p.blocks}</td><td>${esc(p.fetchedAt.slice(0, 19))}Z</td><td><code>${esc(p.codeHash)}</code></td></tr>`).join("\n")}
</table></div>
</body>
</html>
`;
};

export const writeReport = async (report: Report, dir = join(ROOT, "site")) => {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "report.json"), `${JSON.stringify(report, null, 1)}\n`);
  await writeFile(join(dir, "index.html"), renderHtml(report));
  return dir;
};

export const readReport = async (dir = join(ROOT, "site")): Promise<Report> =>
  JSON.parse(await readFile(join(dir, "report.json"), "utf8"));
