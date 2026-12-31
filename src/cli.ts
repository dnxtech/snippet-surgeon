import "./node-wasm.ts";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { buildReport, failingBlocks, writeReport } from "./checker/report.ts";
import { copyFlow, FLOWS, isFlow, NOTE } from "./fixed.ts";

const USAGE = `snippet-surgeon <command>

  check [--out site] [--fail-on-new <report.json>]
                        check the docs against the SDK and write the report page
  swap <flow> [--dir .] put the repaired files for a flow in your project (${Object.keys(FLOWS).join(", ")})
  demo                  run deposit, private send and withdraw on a local fork (simulated)
  mcp                   serve the findings and the repaired files to a coding agent (stdio)`;

export const main = async (argv: string[], say: (line: string) => void = console.log): Promise<number> => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { out: { type: "string" }, dir: { type: "string" }, "fail-on-new": { type: "string" } },
  });
  const [command, flow] = positionals;

  if (command === "check") {
    const report = await buildReport();
    const dir = await writeReport(report, values.out ? resolve(values.out) : undefined);
    for (const result of report.results) {
      say(`SDK ${result.version}: ${result.missingNames.length} of ${result.importedNames.length} imported names gone, ${failingBlocks(result).size} blocks fail`);
    }
    say(`report: ${dir}/index.html`);
    if (report.examples.some((e) => e.errors > 0)) {
      say("our own replacements no longer type-check");
      return 1;
    }
    if (values["fail-on-new"]) {
      const { readFile } = await import("node:fs/promises");
      const before = JSON.parse(await readFile(values["fail-on-new"], "utf8"));
      const known = failingBlocks(before.results.at(-1));
      const fresh = [...failingBlocks(report.results.at(-1)!)].filter((key) => !known.has(key));
      if (fresh.length > 0) {
        say(`newly failing: ${fresh.join(", ")}`);
        return 1;
      }
    }
    return 0;
  }

  if (command === "swap" && flow && isFlow(flow)) {
    const dir = resolve(values.dir ?? ".");
    const { written, kept } = await copyFlow(flow, dir);
    if (written.length) say(`wrote ${written.join(", ")} to ${dir}`);
    if (kept.length) say(`left existing files untouched: ${kept.join(", ")}`);
    say(NOTE);
    return 0;
  }

  if (command === "demo") {
    const { runDemo } = await import("./demo.ts");
    await runDemo(say);
    return 0;
  }

  if (command === "mcp") {
    const { serve } = await import("./mcp.ts");
    await serve();
    return 0;
  }

  say(USAGE);
  return command === undefined || command === "help" ? 0 : 2;
};

process.exitCode = await main(process.argv.slice(2));
