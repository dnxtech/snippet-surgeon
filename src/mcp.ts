/** MCP server, so a coding agent reads code that compiles instead of the stale page. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readReport } from "./checker/report.ts";
import { filesOf, FLOWS, NOTE, type Flow } from "./fixed.ts";

const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });

export const createServer = () => {
  const server = new McpServer({ name: "snippet-surgeon", version: "0.1.0" });

  server.registerTool(
    "list_broken_examples",
    {
      description:
        "Which AnomaPay SDK doc examples no longer type-check against the current @anomaorg/anoma-app-sdk. Call before copying code from docs.anoma.net.",
      inputSchema: { page: z.string().optional().describe("A docs page such as build-simple-app; omit for all pages.") },
    },
    async ({ page }) => {
      const report = await readReport();
      const now = report.results.at(-1)!;
      const problems = now.problems.filter((p) => !page || p.page === page);
      return text(
        [
          `Checked ${report.generatedAt.slice(0, 10)} against SDK ${now.version}.`,
          `Names gone from the SDK: ${now.missingNames.join(", ")}`,
          `Names to import from another path: ${now.movedNames.map((n) => `${n} from ${now.movedTo[n]}`).join(", ")}`,
          ...problems.map((p) => `${p.page} block ${p.block} line ${p.line}: ${p.reason}`),
        ].join("\n"),
      );
    },
  );

  server.registerTool(
    "get_fixed_example",
    {
      description: "Source files that do one AnomaPay flow with the current SDK.",
      inputSchema: { flow: z.enum(Object.keys(FLOWS) as [Flow, ...Flow[]]) },
    },
    async ({ flow }) =>
      text([NOTE, ...(await filesOf(flow)).map((f) => `// ===== ${f.name} =====\n${f.code}`)].join("\n\n")),
  );

  return server;
};

export const serve = async () => {
  await createServer().connect(new StdioServerTransport());
};
