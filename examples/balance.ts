/**
 * Read an account's spendable resources.
 * Replaces `parseIndexerResourceResponse`, `buildTransactionLookup` and
 * `buildAppResources`, which the SDK no longer exports.
 */
import {
  attachNullifiers,
  deserializeResourcesPayload,
  isAllowedToken,
  NullifierKey,
  pickNonEphemeralResources,
  type AppResource,
  type SupportedChainConfig,
  type UserKeyring,
} from "@anomaorg/anoma-app-sdk";
import { toHex } from "@anomaorg/anoma-app-sdk/primitives";
import { getEncryptedResources, getSpentNullifiers, type Endpoints } from "./client.ts";

export const getResources = async (
  endpoints: Endpoints,
  chain: SupportedChainConfig,
  keyring: UserKeyring,
): Promise<AppResource[]> => {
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
