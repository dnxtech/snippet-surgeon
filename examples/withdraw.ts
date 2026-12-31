/** Withdraw from the shielded pool to an ordinary wallet. The amount and wallet are public on chain. */
import type { AppResource, SupportedChainConfig, TokenRegistry, UserKeyring } from "@anomaorg/anoma-app-sdk";
import type { Address } from "viem";
import type { Endpoints } from "./client.js";
import { transfer } from "./send.js";

export const withdraw = (
  endpoints: Endpoints,
  chain: SupportedChainConfig,
  keyring: UserKeyring,
  resources: AppResource[],
  wallet: Address,
  token: TokenRegistry,
  quantity: bigint,
) => transfer(endpoints, chain, keyring, resources, { type: "EvmAddress", address: wallet, quantity, token });
