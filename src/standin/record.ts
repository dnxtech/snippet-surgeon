/**
 * The encrypted record a recipient decrypts. The SDK can open it
 * (`ResourceWithLabel.fromEncrypted`) but has no function to create one, so this
 * writes the same bytes: the bincode layout of `{ resource, forwarder, token }`,
 * encrypted to the recipient.
 */
import { Ciphertext, PublicKey, SecretKey, type EncodedResource } from "@anomaorg/anoma-app-sdk";
import type { Address } from "viem";

const b64 = (value: string) => Buffer.from(value, "base64");
const hex = (value: string) => Buffer.from(value.replace(/^0x/, ""), "hex");

const u64 = (value: bigint) => {
  const out = Buffer.alloc(8);
  out.writeBigUInt64LE(value);
  return out;
};

const vec = (bytes: Buffer) => Buffer.concat([u64(BigInt(bytes.length)), bytes]);

export const recordPlaintext = (resource: EncodedResource, forwarder: Address, token: Address): Uint8Array =>
  Buffer.concat([
    b64(resource.logicRef),
    b64(resource.labelRef),
    u64(resource.quantity & 0xffff_ffff_ffff_ffffn),
    u64(resource.quantity >> 64n),
    b64(resource.valueRef),
    Buffer.from([resource.isEphemeral ? 1 : 0]),
    b64(resource.nonce),
    b64(resource.nkCommitment),
    b64(resource.randSeed),
    vec(hex(forwarder)),
    vec(hex(token)),
  ]);

export const encryptRecord = (
  resource: EncodedResource,
  forwarder: Address,
  token: Address,
  receiverEncryptionKey: Uint8Array<ArrayBuffer>,
): Uint8Array =>
  Ciphertext.encrypt(
    new Uint8Array(recordPlaintext(resource, forwarder, token)),
    new PublicKey(receiverEncryptionKey),
    SecretKey.random(),
  ).inner();
