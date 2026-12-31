/** Checks the checker against made-up snippets and the SDK in node_modules. No network. */
import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { blocksOf, markdownOf } from "../src/checker/extract.ts";
import { checkFiles, ROOT } from "../src/checker/typecheck.ts";

const dir = join(ROOT, ".cache", "test-snippets");
const SDK = "@anomaorg/anoma-app-sdk";

const snippets = {
  gone: `import { TransferBackendClient } from "${SDK}";\nnew TransferBackendClient("x").transfer({});`,
  moved: `import { encodePayAddress } from "${SDK}/lib";\nencodePayAddress;`,
  elsewhere: `import { toHex } from "${SDK}";\ntoHex;`,
  arity: `import { TransferBuilder } from "${SDK}";\nconst builder = await TransferBuilder.init();`,
  fragment: `import { TransferBuilder } from "${SDK}";\nimport { config } from "../config";\nimport { useState } from "react";\nconst builder = await TransferBuilder.init(config.key);\nsomethingUndeclared(balance, useState);`,
  unparsed: `const parameters = { ... };`,
};

let results: Record<string, ReturnType<typeof checkFiles>[number]>;

before(async () => {
  await mkdir(dir, { recursive: true });
  const names = Object.keys(snippets) as (keyof typeof snippets)[];
  const files = await Promise.all(
    names.map(async (name) => {
      const path = join(dir, `${name}.ts`);
      await writeFile(path, `${snippets[name]}\nexport {};\n`);
      return path;
    }),
  );
  results = Object.fromEntries(checkFiles(files).map((r, i) => [names[i]!, r]));
});
after(() => rm(dir, { recursive: true, force: true }));

test("a name the SDK no longer has is gone", () => {
  assert.deepEqual(results.gone!.missing, ["TransferBackendClient"]);
  assert.equal(results.gone!.found[0]!.kind, "missing from the SDK");
});

test("a name imported from a removed path is moved, not gone", () => {
  assert.deepEqual([results.moved!.missing, results.moved!.moved], [[], ["encodePayAddress"]]);
  assert.deepEqual(results.moved!.removed, [`${SDK}/lib`]);
});

test("a name exported only by another entry point is moved, and the entry point is named", () => {
  assert.deepEqual(results.elsewhere!.missing, []);
  assert.deepEqual(results.elsewhere!.movedTo, { toHex: `${SDK}/primitives` });
});

test("a call the SDK does not allow is reported", () => {
  assert.deepEqual(results.arity!.found.map((f) => [f.line, f.code]), [[2, 2554]]);
});

test("errors that are not the SDK's are ignored", () => {
  assert.deepEqual(results.fragment!.found, []);
});

test("a block that does not parse is set aside, not counted", () => {
  assert.equal(results.unparsed!.parsed, false);
  assert.deepEqual(results.unparsed!.found, []);
});

test("code blocks are read from the page's embedded Markdown", () => {
  const markdown = "## Send\n```ts\nconst a = 1;\n```\n```bash\nnpm i\n```\n```typescript title\nconst b = 2;\n```\n";
  const html = `<script>self.__next_f.push([1,${JSON.stringify(markdown)}])</script>`;
  assert.deepEqual(
    blocksOf("p", markdownOf(html)).map((b) => [b.block, b.heading, b.code]),
    [[1, "Send", "const a = 1;"], [2, "Send", "const b = 2;"]],
  );
});
