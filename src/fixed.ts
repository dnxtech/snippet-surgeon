/** The repaired examples as files, for the CLI and the MCP server. */
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./checker/typecheck.ts";

export const FLOWS = {
  deposit: ["deposit.ts", "client.ts"],
  send: ["send.ts", "client.ts"],
  withdraw: ["withdraw.ts", "send.ts", "client.ts"],
  balance: ["balance.ts", "client.ts"],
  keys: ["keys.ts"],
} as const;

export type Flow = keyof typeof FLOWS;
export const isFlow = (value: string): value is Flow => Object.hasOwn(FLOWS, value);

export const NOTE =
  "Type-checked against @anomaorg/anoma-app-sdk 2.0.1. Run end to end only on a local fork of BNB Chain with proof checking off; Anoma's circuits accept what they build (executed, not proved). Not run against Anoma's service.";

export const filesOf = async (flow: Flow) =>
  Promise.all(FLOWS[flow].map(async (name) => ({ name, code: await readFile(join(ROOT, "examples", name), "utf8") })));

/** Files adapted from Anoma's Apache-2.0 example travel with the licence. */
const APACHE: readonly string[] = ["client.ts", "send.ts", "balance.ts"];

/** Copies a flow's files into `dir`, leaving any file that is already there. */
export const copyFlow = async (flow: Flow, dir: string) => {
  await mkdir(dir, { recursive: true });
  const written: string[] = [];
  const kept: string[] = [];
  for (const name of FLOWS[flow]) {
    const target = join(dir, name);
    if (existsSync(target)) kept.push(name);
    else {
      await copyFile(join(ROOT, "examples", name), target);
      written.push(name);
    }
  }
  const licence = "LICENSE-Apache-2.0.txt";
  if (written.some((name) => APACHE.includes(name)) && !existsSync(join(dir, licence))) {
    await copyFile(join(ROOT, "LICENSES", "Apache-2.0.txt"), join(dir, licence));
    written.push(licence);
  }
  return { written, kept };
};
