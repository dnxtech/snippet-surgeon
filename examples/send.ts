// SPDX-License-Identifier: Apache-2.0
// Adapted from examples/balance/src/transfer.ts in pull request 90 of anoma/anoma-app-sdk.
// Changed here: any receiver type, so that withdrawals share it.
/**
 * Private send, and the shared transfer step used by withdraw.
 * The docs' `new ParametersDraftResolver(builder, keyring)` no longer exists in this
 * form: the resolver now takes the public keys, the nullifier key and the chain.
 * `resolver.build` takes only the resources, and the fee is an output of its own.
 */
import {
  decodePayAddress,
  getUserPublicKeysFromKeyring,
  ParametersDraftResolver,
  PayloadBuilder,
  TransferBuilder,
  type AppResource,
  type Receiver,
  type SupportedChainConfig,
  type TokenRegistry,
  type UserKeyring,
} from "@anomaorg/anoma-app-sdk";
import { estimateFee, submit, type Endpoints } from "./client.js";

export const transfer = async (
  endpoints: Endpoints,
  chain: SupportedChainConfig,
  keyring: UserKeyring,
  resources: AppResource[],
  receiver: Receiver,
) => {
  const builder = await TransferBuilder.init(chain.transferLogicVerifyingKey);
  const token: TokenRegistry = receiver.token;

  const build = (fee: bigint) => {
    const resolved = new ParametersDraftResolver(
      builder,
      getUserPublicKeysFromKeyring(keyring),
      keyring.nullifierKeyPair.nk,
      chain,
    )
      .addReceiver(receiver)
      .addReceiver({ type: "AnomaAddress", userPublicKeys: chain.feePublicKeys, quantity: fee, token })
      .build(resources.filter((r) => r.chainId === chain.chainId));
    return new PayloadBuilder(resolved).withAuthorization(keyring.authorityKeyPair.privateKey).build();
  };

  // Estimated once. A real app should re-estimate until the fee settles.
  const fee = await estimateFee(endpoints, chain.network, token.address, build(0n));
  return submit(endpoints, chain.network, build(fee));
};

/** Send `quantity` (smallest unit) to a Pay Address. */
export const send = (
  endpoints: Endpoints,
  chain: SupportedChainConfig,
  keyring: UserKeyring,
  resources: AppResource[],
  payAddress: string,
  token: TokenRegistry,
  quantity: bigint,
) =>
  transfer(endpoints, chain, keyring, resources, {
    type: "AnomaAddress",
    userPublicKeys: decodePayAddress(payAddress),
    quantity,
    token,
  });
