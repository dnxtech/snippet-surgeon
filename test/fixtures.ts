/** SDK-built requests for testing the stand-in's rules without a chain. */
import "../src/node-wasm.ts";
import { readFile } from "node:fs/promises";
import {
  decodePayAddress,
  getUserPublicKeysFromKeyring,
  NullifierKey,
  ParametersDraftResolver,
  PayloadBuilder,
  Resource,
  TransferBuilder,
  type AppResource,
  type SupportedChainConfig,
} from "@anomaorg/anoma-app-sdk";
import { fromHex, toBase64 } from "@anomaorg/anoma-app-sdk/primitives";
import type { Address } from "viem";
import { toBackendParameters } from "../examples/client.ts";
import { createKeyring, payAddressOf } from "../examples/keys.ts";
import type { ChainView, WireParameters } from "../src/standin/checks.ts";

export const WALLET: Address = "0x1111111111111111111111111111111111111111";

export const setup = async () => {
  const raw = JSON.parse(await readFile(new URL("../src/standin/configuration.bsc.json", import.meta.url), "utf8"));
  const config = raw.configurations[0];
  const chain: SupportedChainConfig = {
    ...config,
    network: config.chain,
    tokens: config.tokens.map((t: object) => ({ ...t, network: config.chain })),
    feePublicKeys: {
      authorityPublicKey: fromHex(`0x${config.feeAuthorityPk}`),
      discoveryPublicKey: fromHex(`0x${config.feeDiscoveryPk}`),
      encryptionPublicKey: fromHex(`0x${config.feeEncryptionPk}`),
      nullifierKeyCommitment: fromHex(`0x${config.feeNullifierKeyCommitment}`),
    },
  };
  const token = chain.tokens.find((t) => t.symbol === "USDT")!;
  const alice = await createKeyring(new Uint8Array(32).fill(1));
  const bob = await createKeyring(new Uint8Array(32).fill(2));
  const builder = await TransferBuilder.init(chain.transferLogicVerifyingKey);

  const mint = builder.client.createMintResources({
    userAddress: WALLET,
    forwarderAddress: chain.forwarderAddress,
    token: token.address,
    quantity: 100n,
    keyring: alice,
  });
  const permit = { deadline: 2_000_000_000, nonce: toBase64(new Uint8Array(32).fill(9)), signature: toBase64(new Uint8Array(65).fill(27)) };
  const depositParameters = builder.buildMintParameters(mint, permit, WALLET, token.address, alice);

  const note: AppResource = {
    ...mint.createdResource.encode(),
    chainId: chain.chainId,
    network: chain.network,
    erc20TokenAddress: token.address,
    forwarder: chain.forwarderAddress,
  };

  /** Alice sends `quantity` of her deposited note to Bob. */
  const sendParameters = (quantity: bigint) => {
    const resolved = new ParametersDraftResolver(builder, getUserPublicKeysFromKeyring(alice), alice.nullifierKeyPair.nk, chain)
      .addReceiver({ type: "AnomaAddress", userPublicKeys: decodePayAddress(payAddressOf(bob)), quantity, token })
      .build([note]);
    return new PayloadBuilder(resolved).withAuthorization(alice.authorityKeyPair.privateKey).build();
  };

  /** Alice withdraws `quantity` of her deposited note to a wallet. */
  const withdrawParameters = (quantity: bigint) => {
    const resolved = new ParametersDraftResolver(builder, getUserPublicKeysFromKeyring(alice), alice.nullifierKeyPair.nk, chain)
      .addReceiver({ type: "EvmAddress", address: WALLET, quantity, token })
      .build([note]);
    return new PayloadBuilder(resolved).withAuthorization(alice.authorityKeyPair.privateKey).build();
  };

  const view = (created = true): ChainView => ({
    forwarder: chain.forwarderAddress,
    logicRef: chain.transferLogicVerifyingKey,
    tokens: chain.tokens.map((t) => t.address),
    commitments: new Set(created ? [Resource.decode(mint.createdResource.encode()).commitment().toHex()] : []),
  });

  const wire = (parameters: Parameters<typeof toBackendParameters>[0]) =>
    JSON.parse(JSON.stringify(toBackendParameters(parameters), (_, v) => (typeof v === "bigint" ? String(v) : v))) as WireParameters;

  return { chain, token, alice, bob, mint, note, depositParameters, sendParameters, withdrawParameters, view, wire, NullifierKey };
};
