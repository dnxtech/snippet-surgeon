/**
 * SDK 2.0.1 loads its WebAssembly with `fetch()` on a `file:` URL, which Node refuses.
 * Importing this module first makes that one kind of request work. Browsers and bundlers do not need it.
 */
import { readFile } from "node:fs/promises";

const realFetch = globalThis.fetch;

globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
  const href = input instanceof URL ? input.href : typeof input === "string" ? input : input.url;
  if (href.startsWith("file:")) {
    return new Response(await readFile(new URL(href)), { headers: { "content-type": "application/wasm" } });
  }
  return realFetch(input, init);
};
