/**
 * Rules the stand-in re-checks before it builds a transaction, because the fork has
 * proof checking switched off. This is our own re-implementation of some of what
 * Anoma's circuits enforce. It is NOT those circuits, and passing it does not show
 * that a real proof could be made.
 */
import {
  ActionTree,
  AUTH_SIGNATURE_DOMAIN,
  AuthoritySignature,
  AuthorityVerifyingKey,
  calculateLabelRef,
  calculateValueRefFromAuth,
  calculateValueRefFromUserAddress,
  deriveNonceFromNullifiers,
  NullifierKey,
  PublicKey,
  Resource,
  type ConsumedWitnessData,
  type CreatedWitnessData,
  type Digest,
  type EncodedResource,
} from "@anomaorg/anoma-app-sdk";
import { fromBase64, toHex } from "@anomaorg/anoma-app-sdk/primitives";
import type { Address } from "viem";

export class Rejected extends Error {}

function require_(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Rejected(reason);
}

/** The SDK sends public keys as base64 of a quoted hex string, so only it can decode them. */
const keyBytes = (encoded: string) => new Uint8Array(PublicKey.fromBase64(encoded).toBytes());

/** Resource fields arrive in snake_case, the form the real backend reads. */
export type WireResource = Record<string, unknown>;

export type WireParameters = {
  resources: (
    | { consumed: { resource: WireResource; nullifierKey: string; witnessData: ConsumedWitnessData } }
    | { created: { resource: WireResource; witnessData: CreatedWitnessData } }
  )[];
};

export const fromWire = (wire: WireResource): EncodedResource => {
  const fields = Object.fromEntries(
    Object.entries(wire).map(([key, value]) => [key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()), value]),
  ) as unknown as EncodedResource;
  return { ...fields, quantity: BigInt(fields.quantity) };
};

export type Checked = {
  consumed: boolean;
  tag: Digest;
  logicRef: string;
  resource: EncodedResource;
  token: Address;
  /** Set for resources that leave or enter the shielded pool. */
  call?:
    | { kind: "wrap"; owner: Address; permit: { nonce: string; deadline: number; signature: string } }
    | { kind: "unwrap"; receiver: Address };
  /** Set for created resources someone must later be able to read. */
  readerKey?: Uint8Array<ArrayBuffer>;
};

export type ChainView = {
  forwarder: Address;
  logicRef: string;
  tokens: Address[];
  /** Hex commitments already recorded on the fork. */
  commitments: Set<string>;
};

const same = (a: Digest, base64: string) => a.toHex() === Buffer.from(base64, "base64").toString("hex");

export const checkParameters = (parameters: WireParameters, chain: ChainView) => {
  const items = parameters.resources;
  require_(Array.isArray(items) && items.length > 0, "no resources");

  const decoded = items.map((item) => {
    const consumed = "consumed" in item;
    const body = consumed ? item.consumed : item.created;
    const encoded = fromWire(body.resource);
    return { item, consumed, encoded, resource: Resource.decode(encoded) };
  });

  const nullifierKeys = decoded.map(({ item, encoded }) => {
    if (!("consumed" in item)) return undefined;
    const key = NullifierKey.fromBase64(item.consumed.nullifierKey);
    require_(same(key.commit().inner(), encoded.nkCommitment), "nullifier key does not belong to this resource");
    return key;
  });
  const tags = decoded.map(({ resource }, i) => {
    const key = nullifierKeys[i];
    return key ? resource.nullifier(key) : resource.commitment();
  });
  require_(new Set(tags.map((tag) => tag.toHex())).size === tags.length, "the same resource appears twice");
  const nullifiers = tags.filter((_, i) => nullifierKeys[i]);
  const actionTreeRoot = new ActionTree(tags).root();

  const balance = new Map<string, bigint>();
  let createdIndex = 0;

  const checked = decoded.map(({ item, consumed, encoded, resource }, i): Checked => {
    require_(Buffer.from(encoded.logicRef, "base64").toString("hex") === chain.logicRef, "wrong token logic");

    const token = chain.tokens.find((t) => same(calculateLabelRef(chain.forwarder, t), encoded.labelRef));
    require_(token, "unknown token");
    balance.set(token, (balance.get(token) ?? 0n) + (consumed ? encoded.quantity : -encoded.quantity));

    const base = { consumed, tag: tags[i]!, logicRef: chain.logicRef, resource: encoded, token };

    if ("consumed" in item) {
      const { TokenTransferEphemeralWrap: wrap, TokenTransferPersistent: spend } = item.consumed.witnessData;
      if (wrap) {
        require_(encoded.isEphemeral, "a deposit input must be ephemeral");
        require_(wrap.tokenContractAddress.toLowerCase() === token.toLowerCase(), "token does not match the label");
        require_(
          same(calculateValueRefFromUserAddress(wrap.senderWalletAddress), encoded.valueRef),
          "deposit wallet does not match the resource",
        );
        return { ...base, call: { kind: "wrap", owner: wrap.senderWalletAddress as Address, permit: wrap.permit2Data } };
      }
      require_(spend && !encoded.isEphemeral, "unsupported input");
      const authorityKey = new AuthorityVerifyingKey(keyBytes(spend.senderAuthorizationVerifyingKey));
      require_(
        same(calculateValueRefFromAuth(authorityKey, toHex(keyBytes(spend.senderEncryptionPublicKey))), encoded.valueRef),
        "these keys do not own the resource",
      );
      try {
        authorityKey.verify(
          AUTH_SIGNATURE_DOMAIN,
          actionTreeRoot.toBytes(),
          AuthoritySignature.fromBytes(fromBase64(spend.senderAuthorizationSignature)),
        );
      } catch {
        throw new Rejected("authorization signature is not valid for this transaction");
      }
      require_(chain.commitments.has(resource.commitment().toHex()), "resource was never created on this chain");
      return base;
    }

    require_(
      same(deriveNonceFromNullifiers(createdIndex++, nullifiers), encoded.nonce),
      "output nonce is not derived from the inputs",
    );
    const { TokenTransferEphemeralUnwrap: unwrap, TokenTransferPersistent: output } = item.created.witnessData;
    if (unwrap) {
      require_(encoded.isEphemeral, "a withdrawal output must be ephemeral");
      require_(unwrap.tokenContractAddress.toLowerCase() === token.toLowerCase(), "token does not match the label");
      require_(
        same(calculateValueRefFromUserAddress(unwrap.receiverWalletAddress), encoded.valueRef),
        "withdrawal wallet does not match the resource",
      );
      return { ...base, call: { kind: "unwrap", receiver: unwrap.receiverWalletAddress as Address } };
    }
    require_(output && !encoded.isEphemeral, "unsupported output");
    require_(output.receiverAuthorizationVerifyingKey, "receiver authorization key is missing");
    const readerKey = keyBytes(output.receiverEncryptionPublicKey);
    const owner = new AuthorityVerifyingKey(keyBytes(output.receiverAuthorizationVerifyingKey));
    require_(
      same(calculateValueRefFromAuth(owner, toHex(readerKey)), encoded.valueRef),
      "receiver keys do not match the output",
    );
    return { ...base, readerKey };
  });

  for (const [token, difference] of balance) require_(difference === 0n, `amounts do not balance for ${token}`);

  return { resources: checked, actionTreeRoot };
};
