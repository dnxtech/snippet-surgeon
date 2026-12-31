/** Turns checked parameters into the protocol adapter's `Transaction` struct. */
import type { Digest } from "@anomaorg/anoma-app-sdk";
import { fromBase64 } from "@anomaorg/anoma-app-sdk/primitives";
import { concatHex, encodeAbiParameters, keccak256, parseAbi, toHex, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Checked } from "./checks.ts";
import type { CircuitResource } from "./circuits.ts";
import { encryptRecord } from "./record.ts";

export const adapterAbi = parseAbi([
  "struct ExpirableBlob { uint8 deletionCriterion; bytes blob; }",
  "struct AppData { ExpirableBlob[] resourcePayload; ExpirableBlob[] discoveryPayload; ExpirableBlob[] externalPayload; ExpirableBlob[] applicationPayload; }",
  "struct ResourceInstance { bool consumed; bytes32 tag; bytes32 logicRef; bytes32 commitmentTreeRoot; AppData appData; }",
  "struct Delta { uint256 x; uint256 y; }",
  "struct Action { ResourceInstance[] resources; Delta unitDelta; bytes32 actionTreeRoot; }",
  "struct Transaction { Action[] actions; bytes deltaProof; bytes aggregationProof; bytes32 kindTreeRoot; }",
  "function execute(Transaction transaction)",
  "error PreExistingNullifier(bytes32 nullifier)",
  "function latestCommitmentTreeRoot() view returns (bytes32)",
  "function RISC_ZERO_VERIFIER_ROUTER() view returns (address)",
  "function RISC_ZERO_VERIFIER_SELECTOR() view returns (bytes4)",
  "event ActionExecuted(bytes32 actionTreeRoot, bytes32[] nullifiers, bytes32[] consumedLogicRefs, bytes32[] commitments, bytes32[] createdLogicRefs)",
  "event ResourcePayload(bytes32 indexed tag, uint256 index, bytes blob)",
]);

const EMPTY_KIND_TREE_ROOT: Hex = "0xcc1d2f838445db7aec431df9ee8a871f40e7aa5e064fc056633ef8c60fab7b06";
const NEVER = 1;

const digest = (value: Digest): Hex => `0x${value.toHex()}`;
const bytes = (base64: string) => toHex(fromBase64(base64));

const forwarderInput = (item: Checked, actionTreeRoot: Hex): Hex => {
  const call = item.call!;
  const head = encodeAbiParameters(
    [{ type: "uint8" }, { type: "address" }, { type: "uint128" }],
    [call.kind === "wrap" ? 0 : 1, item.token, item.resource.quantity],
  );
  if (call.kind === "unwrap") return concatHex([head, encodeAbiParameters([{ type: "address" }], [call.receiver])]);

  const signature = bytes(call.permit.signature);
  const word = (from: number) => `0x${signature.slice(2 + from * 2, 2 + (from + 32) * 2)}` as Hex;
  const tail = encodeAbiParameters(
    [
      { type: "uint256" },
      { type: "uint256" },
      { type: "address" },
      { type: "bytes32" },
      { type: "bytes32" },
      { type: "bytes32" },
      { type: "uint8" },
    ],
    [
      BigInt(bytes(call.permit.nonce)),
      BigInt(call.permit.deadline),
      call.owner,
      actionTreeRoot,
      word(0),
      word(32),
      Number(`0x${signature.slice(130)}`),
    ],
  );
  return concatHex([head, tail]);
};

export const buildTransaction = async (
  resources: Checked[],
  actionTreeRootDigest: Digest,
  chain: { forwarder: Address; commitmentTreeRoot: Hex; verifierSelector: Hex },
  /** What Anoma's circuit computed for each resource, in order. Used in place of our own payloads. */
  circuit?: CircuitResource[],
) => {
  const actionTreeRoot = digest(actionTreeRootDigest);
  const blobs = (payload: string[] = []) => payload.map((blob) => ({ deletionCriterion: NEVER, blob: `0x${blob}` as Hex }));

  const instances = resources.map((item, i) => ({
    consumed: item.consumed,
    tag: digest(item.tag),
    logicRef: `0x${item.logicRef}` as Hex,
    commitmentTreeRoot: item.consumed ? chain.commitmentTreeRoot : EMPTY_KIND_TREE_ROOT,
    appData: {
      resourcePayload: item.readerKey
        ? [{ deletionCriterion: NEVER, blob: toHex(encryptRecord(item.resource, chain.forwarder, item.token, item.readerKey)) }]
        : [],
      discoveryPayload: [],
      externalPayload: item.call
        ? [
            {
              deletionCriterion: NEVER,
              blob: encodeAbiParameters(
                [{ type: "address" }, { type: "bytes" }, { type: "bytes" }],
                [chain.forwarder, forwarderInput(item, actionTreeRoot), "0x"],
              ),
            },
          ]
        : [],
      applicationPayload: [],
    },
    ...(circuit && {
      appData: {
        resourcePayload: blobs(circuit[i]!.resourcePayload),
        discoveryPayload: blobs(circuit[i]!.discoveryPayload),
        externalPayload: blobs(circuit[i]!.externalPayload),
        applicationPayload: [],
      },
    }),
  }));

  // With proofs off nothing ties the delta to the amounts, so any key signs it.
  const delta = privateKeyToAccount(generatePrivateKey());
  const [x, y] = [`0x${delta.publicKey.slice(4, 68)}`, `0x${delta.publicKey.slice(68)}`] as [Hex, Hex];
  const deltaProof = await delta.sign({ hash: keccak256(concatHex([actionTreeRoot, x, y])) });

  return {
    actions: [{ resources: instances, unitDelta: { x: BigInt(x), y: BigInt(y) }, actionTreeRoot }],
    deltaProof,
    // A dummy seal. The fork's verifier router is replaced, so nothing reads past the selector.
    aggregationProof: concatHex([chain.verifierSelector, `0x${"00".repeat(32)}`]),
    kindTreeRoot: EMPTY_KIND_TREE_ROOT,
  };
};
