// SPDX-License-Identifier: Apache-2.0
// Adapted from examples/balance/src/main.ts in pull request 90 of anoma/anoma-app-sdk.
// Changed here: one chain, returns resources instead of totals, initialises the SDK itself.
/**
 * Read an account's spendable resources.
 * Replaces `parseIndexerResourceResponse`, `buildTransactionLookup` and
 * `buildAppResources`, which the SDK no longer exports.
 */
import {
  attachNullifiers,
  deserializeResourcesPayload,
  initSdk,
  isAllowedToken,
  NullifierKey,
  pickNonEphemeralResources,
  type AppResource,
  type SupportedChainConfig,
  type UserKeyring,
} from "@anomaorg/anoma-app-sdk";
import { toHex } from "@anomaorg/anoma-app-sdk/primitives";
import { getEncryptedResources, getSpentNullifiers, type Endpoints } from "./client.js";

export const getResources = async (
  endpoints: Endpoints,
  chain: SupportedChainConfig,
  keyring: UserKeyring,
): Promise<AppResource[]> => {
  // A keyring restored from storage has not initialised the SDK, and decryption then fails silently.
  await initSdk();
  const encrypted = await getEncryptedResources(endpoints, {
    privateKey: toHex(keyring.discoveryKeyPair.privateKey),
    publicKey: toHex(keyring.discoveryKeyPair.publicKey),
  });
  const decrypted = await deserializeResourcesPayload(keyring.encryptionKeyPair.privateKey, encrypted);
  const owned = attachNullifiers(pickNonEphemeralResources(decrypted), new NullifierKey(keyring.nullifierKeyPair.nk));
  const spent = await getSpentNullifiers(endpoints, owned.map((r) => r.nullifierHex));

  return owned.flatMap((r): AppResource[] => {
    if (r.chainId !== chain.chainId || spent.has(r.nullifierHex)) return [];
    if (!isAllowedToken(chain.tokens, chain.network, r.erc20TokenAddress)) return [];
    return [
      {
        ...r.encoded,
        chainId: r.chainId,
        network: chain.network,
        erc20TokenAddress: r.erc20TokenAddress,
        forwarder: r.forwarder,
      },
    ];
  });
};

export const totalOf = (resources: AppResource[], token: string): bigint =>
  resources
    .filter((r) => r.erc20TokenAddress.toLowerCase() === token.toLowerCase())
    .reduce((sum, r) => sum + r.quantity, 0n);
