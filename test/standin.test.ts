import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { setup as fixtures } from "./fixtures.ts";
import { checkParameters, Rejected, type WireParameters } from "../src/standin/checks.ts";
import { encryptRecord } from "../src/standin/record.ts";
import { deserializeResourcesPayload } from "@anomaorg/anoma-app-sdk";
import { toHex } from "@anomaorg/anoma-app-sdk/primitives";

let f: Awaited<ReturnType<typeof fixtures>>;
before(async () => {
  f = await fixtures();
});

type Body = { resource: Record<string, unknown>; nullifierKey?: string; witnessData: any };
const body = (parameters: WireParameters, index: number) =>
  Object.values(parameters.resources[index]!)[0] as unknown as Body;

const refuses = (parameters: WireParameters, reason: RegExp, created = true) =>
  assert.throws(
    () => checkParameters(parameters, f.view(created)),
    (error: unknown) => error instanceof Rejected && reason.test(error.message),
  );

describe("the stand-in's rules", () => {
  test("accepts a deposit built by the SDK", () => {
    const { resources } = checkParameters(f.wire(f.depositParameters), f.view());
    assert.deepEqual(resources.map((r) => [r.consumed, r.call?.kind]), [[true, "wrap"], [false, undefined]]);
  });

  test("accepts a signed send with change", () => {
    const { resources } = checkParameters(f.wire(f.sendParameters(40n)), f.view());
    assert.deepEqual(resources.map((r) => r.resource.quantity), [100n, 40n, 60n]);
  });

  test("refuses a note that was never created on the chain", () => {
    refuses(f.wire(f.sendParameters(40n)), /never created/, false);
  });

  test("refuses a changed amount", () => {
    const parameters = f.wire(f.sendParameters(40n));
    body(parameters, 1).resource.quantity = "41";
    refuses(parameters, /signature|balance/);
  });

  test("refuses outputs that do not add up to the inputs", () => {
    const parameters = f.wire(f.depositParameters);
    body(parameters, 1).resource.quantity = "101";
    refuses(parameters, /balance/);
  });

  test("refuses someone else's nullifier key", () => {
    const parameters = f.wire(f.sendParameters(40n));
    body(parameters, 0).nullifierKey = Buffer.from(f.bob.nullifierKeyPair.nk).toString("base64");
    refuses(parameters, /nullifier key/);
  });

  test("refuses a forged authorization signature", () => {
    const parameters = f.wire(f.sendParameters(40n));
    const witness = body(parameters, 0).witnessData.TokenTransferPersistent;
    const signature = Buffer.from(witness.senderAuthorizationSignature, "base64");
    signature[10] = signature[10]! ^ 1;
    witness.senderAuthorizationSignature = signature.toString("base64");
    refuses(parameters, /signature/);
  });

  test("refuses the same note twice", () => {
    const parameters = f.wire(f.sendParameters(40n));
    parameters.resources.unshift(structuredClone(parameters.resources[0]!));
    refuses(parameters, /twice/);
  });
});

test("a record written by the stand-in is read back by the SDK, by its recipient only", async () => {
  const encoded = f.mint.createdResource.encode();
  const blob = encryptRecord(encoded, f.chain.forwarderAddress, f.token.address, f.bob.encryptionKeyPair.publicKey);
  const item = { payload: toHex(new Uint8Array(blob)), transactionHash: "0x", transactionTimestamp: 0, chainId: 56 };

  const [mine] = await deserializeResourcesPayload(f.bob.encryptionKeyPair.privateKey, [item]);
  assert.equal(mine!.resource.commitment().toHex(), f.mint.createdResource.commitment().toHex());
  assert.equal(mine!.erc20TokenAddress.toLowerCase(), f.token.address.toLowerCase());
  assert.deepEqual(await deserializeResourcesPayload(f.alice.encryptionKeyPair.privateKey, [item]), []);
});
