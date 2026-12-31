/** The client against a fake local service. No chain, no network. */
import "../src/node-wasm.ts";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer, type RequestListener } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { PendingError, submit } from "../examples/client.ts";
import { createKeyring, saveKeyring } from "../examples/keys.ts";
import { ROOT } from "../src/checker/typecheck.ts";

const serve = async (listener: RequestListener) => {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  return { endpoints: { backendUrl: url, indexerUrl: url }, close: () => (server.closeAllConnections(), server.close()) };
};

/** Accepts a request, then fails the first `failures` status reads. */
const backend = (failures: number) => {
  let posts = 0;
  let polls = 0;
  const listener: RequestListener = (req, res) => {
    if (req.method === "POST") {
      posts += 1;
      return void res.end(JSON.stringify({ requestId: "r1" }));
    }
    polls += 1;
    if (polls <= failures) return void res.writeHead(502).end();
    res.end(JSON.stringify({ requestId: "r1", status: "completed", transactionHash: "0xabc" }));
  };
  return { listener, posts: () => posts };
};

test("a failed status read is retried, and nothing is sent twice", async () => {
  const fake = backend(2);
  const service = await serve(fake.listener);
  assert.equal(await submit(service.endpoints, "bsc", { resources: [] }, 1), "0xabc");
  assert.equal(fake.posts(), 1);
  service.close();
});

test("when the outcome stays unknown the error keeps the request id", async () => {
  const service = await serve(backend(1000).listener);
  await assert.rejects(
    submit(service.endpoints, "bsc", { resources: [] }, 1),
    (error: unknown) => error instanceof PendingError && error.requestId === "r1" && /Do not send it again/.test(error.message),
  );
  service.close();
});

test("an account restored from storage can read its balance in a fresh process", async () => {
  const saved = saveKeyring(await createKeyring(new Uint8Array(32).fill(5)));
  const service = await serve((_, res) => void res.end(JSON.stringify({ resources: [] })));
  const script = `
    import "./src/node-wasm.ts";
    import { getResources } from "./examples/balance.ts";
    import { loadKeyring } from "./examples/keys.ts";
    const keyring = loadKeyring(process.env.SAVED);
    console.log((await getResources({ backendUrl: process.env.URL_, indexerUrl: process.env.URL_ }, { chainId: 56, tokens: [], network: "bsc" }, keyring)).length);
  `;
  const { stdout } = await promisify(execFile)("node", ["--import", "tsx", "--input-type=module", "-e", script], {
    cwd: join(ROOT),
    env: { ...process.env, SAVED: saved, URL_: service.endpoints.indexerUrl },
  });
  assert.equal(stdout.trim(), "0");
  service.close();
});
