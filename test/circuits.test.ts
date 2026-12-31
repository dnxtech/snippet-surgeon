/** Anoma's circuit binaries on what the repaired client builds. Needs `verify/build.sh` first. */
import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { deserializeResourcesPayload } from "@anomaorg/anoma-app-sdk";
import type { Hex } from "viem";
import { checkParameters, type WireParameters } from "../src/standin/checks.ts";
import { circuitsBuilt, requireAccepted, runCircuits, type CircuitReport } from "../src/standin/circuits.ts";
import { buildTransaction } from "../src/standin/transaction.ts";
import { setup } from "./fixtures.ts";

/** What the BNB Chain forwarder names as its token logic. */
const DEPLOYED_TRANSFER_LOGIC = "bcab4a348e091a47923a602d09d79077ff8a31f227355c9acdf628b6900db9f3";
/** Compiled into the BNB Chain protocol adapter, version 2.0.2 (checked by the end-to-end test). */
const DEPLOYED_COMPLIANCE = "5f337810d11c37f60cde3e52a0b0bc3fc4516fa3daf94c7f24a359efefe86cc8";

describe("Anoma's circuits", { skip: !circuitsBuilt() && "verify/build.sh has not been run" }, () => {
  let s: Awaited<ReturnType<typeof setup>>;
  before(async () => {
    s = await setup();
  });

  const run = (request: WireParameters) =>
    runCircuits(request, s.chain.forwarderAddress, s.chain.tokens.map((t) => t.address));

  const read = async (report: CircuitReport, key: Uint8Array<ArrayBuffer>) => {
    const payloads = report.resources.flatMap((r) => r.resourcePayload ?? []);
    const found = await deserializeResourcesPayload(
      key,
      payloads.map((blob) => ({ payload: `0x${blob}` as Hex, transactionHash: "0x", transactionTimestamp: 0, chainId: 56 })),
    );
    return found.map((r) => r.encoded.quantity);
  };

  test("accept a deposit, and are the ones deployed on BNB Chain", async () => {
    const report = requireAccepted(await run(s.wire(s.depositParameters)));
    assert.equal(report.transferBinary, DEPLOYED_TRANSFER_LOGIC);
    assert.equal(s.chain.transferLogicVerifyingKey, DEPLOYED_TRANSFER_LOGIC);
    assert.equal(report.complianceBinary, DEPLOYED_COMPLIANCE);
    assert.deepEqual(await read(report, s.alice.encryptionKeyPair.privateKey), [100n]);
  });

  test("accept a private send whose records only their owners can read", async () => {
    const report = requireAccepted(await run(s.wire(s.sendParameters(40n))));
    assert.deepEqual(await read(report, s.bob.encryptionKeyPair.privateKey), [40n]);
    assert.deepEqual(await read(report, s.alice.encryptionKeyPair.privateKey), [60n]);
  });

  test("accept a withdrawal", async () => {
    requireAccepted(await run(s.wire(s.withdrawParameters(30n))));
  });

  test("ask the forwarder for exactly what the stand-in asks without them", async () => {
    for (const parameters of [s.depositParameters, s.withdrawParameters(30n)]) {
      const request = s.wire(parameters);
      const report = requireAccepted(await run(request));
      const { resources, actionTreeRoot } = checkParameters(request, s.view());
      const ours = await buildTransaction(resources, actionTreeRoot, {
        forwarder: s.chain.forwarderAddress,
        commitmentTreeRoot: `0x${"00".repeat(32)}`,
        verifierSelector: "0x00000000",
      });
      assert.deepEqual(
        ours.actions[0]!.resources.map((r) => r.appData.externalPayload.map((b) => b.blob.slice(2))),
        report.resources.map((r) => r.externalPayload),
      );
    }
  });

  const changed = (change: (items: any[]) => void) => {
    const request = s.wire(s.sendParameters(40n));
    change(request.resources as any[]);
    return run(request);
  };

  test("refuse a forged signature", async () => {
    const report = await changed(([input]) => {
      const data = input.consumed.witnessData.TokenTransferPersistent;
      data.senderAuthorizationSignature = Buffer.alloc(64, 1).toString("base64");
    });
    assert.throws(() => requireAccepted(report), /transfer circuit refused/);
  });

  test("refuse amounts that do not add up", async () => {
    const report = await changed(([, output]) => (output.created.resource.quantity = "41"));
    assert.throws(() => requireAccepted(report), /refused|balance/);
  });

  // A record on its own, worth nothing, gets past the compliance circuit whatever logic it names.
  test("refuse a record that names another logic, which compliance alone would not", async () => {
    const request = s.wire(s.depositParameters);
    const lone = (request.resources as any[]).filter((item) => item.consumed);
    lone[0].consumed.resource.quantity = "0";
    lone[0].consumed.resource.logic_ref = Buffer.alloc(32, 7).toString("base64");
    const report = await run({ ...request, resources: lone });
    assert.deepEqual(report.compliance, { ok: true, balanced: true });
    assert.throws(() => requireAccepted(report), /names another logic/);
  });

  test("refuse someone else's nullifier key", async () => {
    const report = await changed(([input]) => (input.consumed.nullifierKey = Buffer.alloc(32, 7).toString("base64")));
    assert.throws(() => requireAccepted(report), /compliance circuit refused/);
  });

  test("refuse a record addressed to keys that do not own the output", async () => {
    const report = await changed(([, toBob, change]) => {
      toBob.created.witnessData.TokenTransferPersistent.receiverEncryptionPublicKey =
        change.created.witnessData.TokenTransferPersistent.receiverEncryptionPublicKey;
    });
    assert.throws(() => requireAccepted(report), /transfer circuit refused/);
  });
});
