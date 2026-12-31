/**
 * Runs Anoma's own circuit binaries over a request, through the program in `verify/`.
 * The circuits are executed, not proved: it shows that every constraint holds.
 * Optional: without the program the stand-in relies on its own checks alone.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Address } from "viem";
import { Rejected, type WireParameters } from "./checks.ts";

export const CIRCUIT_CHECK = fileURLToPath(new URL("../../verify/target/release/circuit-check", import.meta.url));

export const circuitsBuilt = () => existsSync(CIRCUIT_CHECK);

export type CircuitResource = {
  consumed: boolean;
  tag: string;
  ok: boolean;
  error?: string;
  tagMatches?: boolean;
  /** Hex, without `0x`: what the transfer circuit says must go on chain. */
  externalPayload?: string[];
  resourcePayload?: string[];
  discoveryPayload?: string[];
};

export type CircuitReport = {
  transferCircuit: string;
  transferBinary: string;
  complianceCircuit: string;
  complianceBinary: string;
  actionTreeRoot: string;
  compliance: { ok: boolean; balanced?: boolean; error?: string };
  resources: CircuitResource[];
};

export const runCircuits = (request: WireParameters, forwarder: Address, tokens: Address[]) =>
  new Promise<CircuitReport>((resolve, reject) => {
    const child = spawn(CIRCUIT_CHECK, [], { stdio: ["pipe", "pipe", "pipe"], timeout: 60_000 });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (err += chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(JSON.parse(out) as CircuitReport);
      else reject(new Rejected(`the circuit check failed: ${err.trim().split("\n").at(-1) ?? code}`));
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(JSON.stringify({ forwarder, tokens, request }));
  });

/** Throws unless both circuits accept every part of the request. */
export const requireAccepted = (report: CircuitReport) => {
  if (!report.compliance.ok) throw new Rejected(`Anoma's compliance circuit refused: ${report.compliance.error}`);
  if (!report.compliance.balanced) throw new Rejected("Anoma's compliance circuit: amounts do not balance");
  if (report.transferBinary !== report.transferCircuit || report.complianceBinary !== report.complianceCircuit) {
    throw new Rejected("a circuit binary does not match its published identifier");
  }
  for (const resource of report.resources) {
    if (!resource.ok || !resource.tagMatches) {
      throw new Rejected(`Anoma's transfer circuit refused: ${resource.error ?? "the tag does not match"}`);
    }
  }
  return report;
};
