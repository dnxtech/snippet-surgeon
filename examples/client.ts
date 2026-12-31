// SPDX-License-Identifier: Apache-2.0
// Adapted from examples/balance/src/api.ts in pull request 90 of anoma/anoma-app-sdk.
// Changed here: endpoints are parameters, submitting waits for the result, errors keep the request id.
/**
 * The backend and indexer calls that `@anomaorg/anoma-app-sdk` dropped in 1.0.0.
 * Replaces `TransferBackendClient` and `IndexerClient` from the docs.
 *
 * Anoma's production services, as that pull request names them, are
 * https://pay.v2.prod.heliax.app (backend) and https://galileo.v2.prod.heliax.app
 * (indexer). They are mainnet: everything sent there moves real funds. This
 * repository has only run these calls against a local stand-in.
 */
import type {
  EncryptedResource,
  FeeResponse,
  Parameters,
  SupportedChainConfig,
  TokenRegistry,
} from "@anomaorg/anoma-app-sdk";
import { bigIntReplacer, fromHex, normalizeHex } from "@anomaorg/anoma-app-sdk/primitives";
import type { Address, Hex } from "viem";

export type Endpoints = { backendUrl: string; indexerUrl: string };

type NetworkConfiguration = Omit<SupportedChainConfig, "network" | "tokens" | "feePublicKeys"> & {
  chain: string;
  tokens: Omit<TokenRegistry, "network">[];
  feeAuthorityPk: string;
  feeDiscoveryPk: string;
  feeEncryptionPk: string;
  feeNullifierKeyCommitment: string;
};

export type TransactionResult = {
  requestId: string;
  status: "pending" | "validating" | "proofGeneration" | "broadcast" | "completed" | "failed";
  transactionHash?: Hex | null;
  error?: string | null;
};

export class ResponseError extends Error {
  readonly status: number;
  constructor(status: number, url: string, body: string) {
    super(`${url} failed: ${status} ${body}`);
    this.status = status;
  }
}

const request = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(url, init);
  if (!response.ok) throw new ResponseError(response.status, url, await response.text());
  return (await response.json()) as T;
};

const post = <T>(url: string, body: unknown) =>
  request<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body, bigIntReplacer),
  });

/** The SDK writes resources in camelCase, the backend reads snake_case. */
export const toBackendParameters = ({ resources }: Parameters) => {
  const format = <T extends { resource: object }>(item: T) => ({
    ...item,
    resource: Object.fromEntries(
      Object.entries(item.resource).map(([key, value]) => [key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), value]),
    ),
  });
  return {
    resources: resources.map((r) =>
      "consumed" in r ? { consumed: format(r.consumed) } : { created: format(r.created) },
    ),
  };
};

/** Replaces `allSupportedChains`: chains now come from the backend. */
export const getChain = async ({ backendUrl }: Endpoints, network: string): Promise<SupportedChainConfig> => {
  const { configurations } = await request<{ configurations: NetworkConfiguration[] }>(
    `${backendUrl}/configuration/all`,
  );
  const config = configurations.find((c) => c.enabled && c.chain === network);
  if (!config) throw new Error(`The backend has no enabled chain called ${network}`);
  return {
    ...config,
    network: config.chain,
    tokens: config.tokens.map((token) => ({ ...token, network: config.chain })),
    feePublicKeys: {
      authorityPublicKey: fromHex(`0x${config.feeAuthorityPk}`),
      discoveryPublicKey: fromHex(`0x${config.feeDiscoveryPk}`),
      encryptionPublicKey: fromHex(`0x${config.feeEncryptionPk}`),
      nullifierKeyCommitment: fromHex(`0x${config.feeNullifierKeyCommitment}`),
    },
  };
};

export const estimateFee = async (
  { backendUrl }: Endpoints,
  network: string,
  feeToken: Address,
  parameters: Parameters,
): Promise<bigint> => {
  const { baseFee, percentageFee } = await post<FeeResponse>(`${backendUrl}/transactions/${network}/estimate-fee`, {
    feeToken,
    transaction: toBackendParameters(parameters),
  });
  const [base, percentage] = [BigInt(baseFee), BigInt(percentageFee)];
  return base > percentage ? base : percentage;
};

/**
 * The request was accepted but its outcome is not known. Do NOT send again: check
 * `requestId`, or read the balance, first. A second send can pay twice.
 */
export class PendingError extends Error {
  readonly requestId: string;
  constructor(requestId: string, cause: unknown) {
    super(`Request ${requestId} was accepted, but its outcome is unknown. Do not send it again. (${String(cause)})`);
    this.requestId = requestId;
  }
}

/**
 * Submits a request and waits until it is on chain. Against a real service this moves funds.
 * If the call that submits it fails on the network, the service may still have it:
 * read the balance before trying again.
 */
export const submit = async (
  { backendUrl }: Endpoints,
  network: string,
  parameters: Parameters,
  pollMs = 1000,
): Promise<Hex> => {
  const { requestId } = await post<{ requestId: string }>(
    `${backendUrl}/transactions/${network}`,
    toBackendParameters(parameters),
  );
  let failures = 0;
  let last: unknown = "it did not finish in time";
  for (let attempt = 0; attempt < 600 && failures < 20; attempt += 1) {
    let result: TransactionResult | undefined;
    try {
      result = await request<TransactionResult>(`${backendUrl}/transactions/${requestId}`);
      failures = 0;
    } catch (error) {
      failures += 1;
      last = error;
    }
    if (result?.status === "failed") throw new Error(`Request ${requestId} failed: ${result.error ?? "no reason given"}`);
    if (result?.status === "completed" && result.transactionHash) return result.transactionHash;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
  throw new PendingError(requestId, last);
};

type IndexerResources = {
  resources: {
    chain: number;
    resources: { resource_payload: { blob: string }; transaction_hash: string; transaction_timestamp: number }[];
  }[];
};

/**
 * Encrypted records for a discovery key. The indexer only scans for keys it knows
 * and answers 401 to others, so an unknown key is registered (which hands its
 * private half to the indexer) and the call retried.
 */
export const getEncryptedResources = async (
  { indexerUrl }: Endpoints,
  keyPair: { privateKey: Hex; publicKey: Hex },
): Promise<EncryptedResource[]> => {
  const read = () =>
    request<IndexerResources>(`${indexerUrl}/tags`, { headers: { "x-discovery-key": keyPair.privateKey } });

  const { resources } = await read().catch(async (error: unknown) => {
    if (!(error instanceof ResponseError) || error.status !== 401) throw error;
    await post(`${indexerUrl}/add_key`, { public_key: keyPair.publicKey, secret_key: keyPair.privateKey });
    return read();
  });

  return resources.flatMap((group) =>
    group.resources.map((resource) => ({
      payload: `0x${normalizeHex(resource.resource_payload.blob)}` as const,
      transactionHash: resource.transaction_hash,
      transactionTimestamp: resource.transaction_timestamp,
      chainId: group.chain,
    })),
  );
};

/** Which of these nullifiers are already on chain, meaning spent. */
export const getSpentNullifiers = async ({ indexerUrl }: Endpoints, nullifiers: string[]): Promise<Set<string>> => {
  if (nullifiers.length === 0) return new Set();
  const spent = await post<{ nullifiers: { tag: string }[] }[]>(`${indexerUrl}/nullifying-transactions`, {
    nullifiers,
  });
  return new Set(spent.flatMap((contract) => contract.nullifiers.map((n) => normalizeHex(n.tag))));
};
