/** The command line and the MCP server, without network. Uses the committed report. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ROOT } from "../src/checker/typecheck.ts";
import { createServer } from "../src/mcp.ts";

const cli = (...args: string[]) => promisify(execFile)("node", [join(ROOT, "bin", "snippet-surgeon.mjs"), ...args]);

test("swap writes a flow's files and never overwrites", async () => {
  const dir = await mkdtemp(join(tmpdir(), "surgeon-"));
  try {
    await writeFile(join(dir, "client.ts"), "mine");
    const { stdout } = await cli("swap", "send", "--dir", dir);
    assert.deepEqual((await readdir(dir)).sort(), ["LICENSE-Apache-2.0.txt", "client.ts", "send.ts"]);
    assert.equal(await readFile(join(dir, "client.ts"), "utf8"), "mine");
    assert.match(stdout, /left existing files untouched: client\.ts/);
    assert.match(stdout, /proof checking off/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("an unknown command exits with an error", async () => {
  await assert.rejects(cli("swap", "../../etc"), (error: { code: number }) => error.code === 2);
});

test("an agent can list what is broken and fetch a replacement", async () => {
  const [near, far] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([createServer().connect(far), client.connect(near)]);
  const textOf = async (name: string, args: Record<string, string>) =>
    ((await client.callTool({ name, arguments: args })).content as { text: string }[])[0]!.text;

  assert.match(await textOf("list_broken_examples", { page: "build-simple-app" }), /TransferBackendClient/);
  const fixed = await textOf("get_fixed_example", { flow: "withdraw" });
  assert.match(fixed, /===== withdraw\.ts =====[\s\S]*===== send\.ts =====[\s\S]*===== client\.ts =====/);
  assert.match(fixed, /proof checking off/);
  await client.close();
});
