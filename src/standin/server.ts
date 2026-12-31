/**
 * The stand-in for Anoma's backend and indexer, on the routes the repaired examples
 * call. It is a simulation: it makes no proofs, and it serves every record to every
 * key (the recipient finds its own by decrypting).
 */
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { bigIntReplacer, fromHex } from "@anomaorg/anoma-app-sdk/primitives";
import { calculateValueRefFromAuth, AuthorityVerifyingKey, initSdk } from "@anomaorg/anoma-app-sdk";
import { BaseError, ContractFunctionRevertedError, createWalletClient, type Address, type Hex } from "viem";
import { bsc } from "viem/chains";
import { checkParameters, Rejected, type Checked, type WireParameters } from "./checks.ts";
import { circuitsBuilt, requireAccepted, runCircuits } from "./circuits.ts";
import { ADAPTER, type Fork } from "./fork.ts";
import { adapterAbi, buildTransaction } from "./transaction.ts";

/** A made-up flat fee, so that the fee output code path runs. */
export const STAND_IN_FEE = 10n ** 16n;

type Configuration = {
  configurations: {
    chain: string;
    chainId: number;
    forwarderAddress: Address;
    transferLogicVerifyingKey: string;
    tokens: { address: Address; symbol: string; name: string; decimals: number }[];
    feeAuthorityPk: string;
    feeEncryptionPk: string;
  }[];
};

/** The adapter's own error name when it was the contract that refused. */
const reasonOf = (error: unknown) => {
  if (error instanceof BaseError) {
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data) return `the adapter refused: ${revert.data.errorName}`;
  }
  return error instanceof Error ? error.message.split("\n")[0]! : String(error);
};

type Request_ = { requestId: string; status: "completed" | "failed"; transactionHash?: Hex; error?: string };

const readBody = async (req: IncomingMessage) => {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 1_000_000) throw new Rejected("request too large");
  }
  return JSON.parse(text);
};

export const startStandIn = async (fork: Fork, { circuits = circuitsBuilt() } = {}) => {
  await initSdk();
  const configuration: Configuration = JSON.parse(
    await readFile(new URL("./configuration.bsc.json", import.meta.url), "utf8"),
  );
  const chain = configuration.configurations[0]!;
  const feeValueRef = calculateValueRefFromAuth(
    new AuthorityVerifyingKey(fromHex(`0x${chain.feeAuthorityPk}`)),
    `0x${chain.feeEncryptionPk}`,
  ).toHex();

  const submitter = await fork.fundedAccount();
  const wallet = createWalletClient({ account: submitter, chain: bsc, transport: fork.transport });
  const requests = new Map<string, Request_>();
  const discoveryKeys = new Set<string>();

  const logs = (eventName: "ActionExecuted" | "ResourcePayload") =>
    fork.client.getContractEvents({
      address: ADAPTER,
      abi: adapterAbi,
      eventName,
      fromBlock: fork.forkBlock + 1n,
      toBlock: "latest",
      strict: true,
    });

  const commitments = async () => {
    const actions = (await logs("ActionExecuted")) as unknown as { args: { commitments: Hex[] } }[];
    return new Set(actions.flatMap((log) => log.args.commitments.map((c) => c.slice(2))));
  };

  const view = async () => ({
    forwarder: chain.forwarderAddress,
    logicRef: chain.transferLogicVerifyingKey,
    tokens: chain.tokens.map((t) => t.address),
    commitments: await commitments(),
  });

  const feePaid = (resources: Checked[]) =>
    resources
      .filter((r) => !r.consumed && Buffer.from(r.resource.valueRef, "base64").toString("hex") === feeValueRef)
      .reduce((sum, r) => sum + r.resource.quantity, 0n);

  // One transaction at a time: each cites the latest commitment tree root.
  let queue: Promise<unknown> = Promise.resolve();

  const execute = async (parameters: WireParameters): Promise<Hex> => {
    const { resources, actionTreeRoot } = checkParameters(parameters, await view());
    const report = circuits
      ? requireAccepted(await runCircuits(parameters, chain.forwarderAddress, chain.tokens.map((t) => t.address)))
      : undefined;
    if (report && report.actionTreeRoot !== actionTreeRoot.toHex()) throw new Rejected("action tree roots differ");
    const isDeposit = resources.some((r) => r.call?.kind === "wrap");
    if (!isDeposit && feePaid(resources) < STAND_IN_FEE) throw new Rejected("the fee is missing or too small");
    const transaction = await buildTransaction(resources, actionTreeRoot, {
      forwarder: chain.forwarderAddress,
      verifierSelector: fork.verifierSelector,
      commitmentTreeRoot: await fork.client.readContract({
        address: ADAPTER,
        abi: adapterAbi,
        functionName: "latestCommitmentTreeRoot",
      }),
    }, report?.resources);
    const { request } = await fork.client.simulateContract({
      account: submitter,
      address: ADAPTER,
      abi: adapterAbi,
      functionName: "execute",
      args: [transaction],
    });
    const hash = await wallet.writeContract(request);
    const receipt = await fork.client.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Rejected("the transaction reverted on the fork");
    return hash;
  };

  const blockTime = async (blockNumber: bigint) => Number((await fork.client.getBlock({ blockNumber })).timestamp);

  const routes = async (req: IncomingMessage): Promise<[number, unknown]> => {
    const path = new URL(req.url ?? "/", "http://stand-in").pathname;

    if (req.method === "GET" && path === "/configuration/all") return [200, configuration];

    if (req.method === "POST" && path === `/transactions/${chain.chain}/estimate-fee`) {
      const { feeToken } = await readBody(req);
      const token = chain.tokens.find((t) => t.address.toLowerCase() === String(feeToken).toLowerCase());
      if (!token) return [400, { error: "unknown fee token" }];
      return [200, { baseFee: String(STAND_IN_FEE), percentageFee: "0", token }];
    }

    if (req.method === "POST" && path === `/transactions/${chain.chain}`) {
      const parameters = (await readBody(req)) as WireParameters;
      const requestId = randomUUID();
      const run = queue.then(() => execute(parameters));
      queue = run.catch(() => undefined);
      // Answered when done, so a rejected request reads as "failed" on the first poll.
      try {
        requests.set(requestId, { requestId, status: "completed", transactionHash: await run });
      } catch (error) {
        const message = reasonOf(error);
        requests.set(requestId, { requestId, status: "failed", error: message });
      }
      return [200, { requestId }];
    }

    if (req.method === "GET" && path.startsWith("/transactions/")) {
      const request = requests.get(path.slice("/transactions/".length));
      return request ? [200, request] : [404, { error: "no such request" }];
    }

    if (req.method === "POST" && path === "/add_key") {
      const { secret_key: secretKey } = await readBody(req);
      discoveryKeys.add(String(secretKey));
      return [200, {}];
    }

    if (req.method === "GET" && path === "/tags") {
      if (!discoveryKeys.has(String(req.headers["x-discovery-key"]))) return [401, { error: "unknown key" }];
      const payloads = (await logs("ResourcePayload")) as unknown as {
        args: { blob: Hex };
        blockNumber: bigint;
        transactionHash: Hex;
      }[];
      const resources = await Promise.all(
        payloads.map(async (log) => ({
          resource_payload: { blob: log.args.blob.slice(2) },
          transaction_hash: log.transactionHash,
          transaction_timestamp: await blockTime(log.blockNumber),
        })),
      );
      return [200, { resources: [{ chain: chain.chainId, resources }] }];
    }

    if (req.method === "POST" && path === "/nullifying-transactions") {
      const { nullifiers } = await readBody(req);
      const wanted = new Set((nullifiers as string[]).map((n) => n.toLowerCase().replace(/^0x/, "")));
      const actions = (await logs("ActionExecuted")) as unknown as {
        args: { nullifiers: Hex[] };
        blockNumber: bigint;
        transactionHash: Hex;
      }[];
      const spent = await Promise.all(
        actions.flatMap((log) =>
          log.args.nullifiers
            .filter((tag) => wanted.has(tag.slice(2).toLowerCase()))
            .map(async (tag) => ({
              tag: tag.slice(2),
              transaction_hash: log.transactionHash,
              timestamp: await blockTime(log.blockNumber),
            })),
        ),
      );
      return [200, [{ chain_id: chain.chainId, contract_address: ADAPTER, nullifiers: spent }]];
    }

    return [404, { error: "not found" }];
  };

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const reply = ([status, body]: [number, unknown]) => {
      res.writeHead(status, { "content-type": "application/json", "x-simulated": "proofs-off" });
      res.end(JSON.stringify(body, bigIntReplacer));
    };
    routes(req).then(reply, (error) => reply([400, { error: String(error?.message ?? error) }]));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  const url = `http://127.0.0.1:${port}`;

  return {
    /** Whether Anoma's circuits check each request here. */
    circuits,
    url,
    endpoints: { backendUrl: url, indexerUrl: url },
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
};
