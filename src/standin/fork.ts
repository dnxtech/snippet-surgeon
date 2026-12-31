/**
 * A local fork of BNB Smart Chain with the proof check switched off. Everything here
 * happens on this machine: nothing is sent to a real network.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  createPublicClient,
  createTestClient,
  createWalletClient,
  encodeAbiParameters,
  http,
  keccak256,
  parseAbi,
  parseEther,
  type Address,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { bsc } from "viem/chains";
import { adapterAbi } from "./transaction.ts";

export const ADAPTER: Address = "0x96F77C57a9fD3C3bD9fa249dEd3D81335BFD053b";
export const PERMIT2: Address = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
/** BSC-USD keeps its balances in a mapping at storage slot 1. */
export const USDT: Address = "0x55d398326f99059fF775485246999027B3197955";

export const erc20Abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function approve(address, uint256) returns (bool)",
]);

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });

const anvilPath = () => {
  const local = join(homedir(), ".foundry", "bin", "anvil");
  return process.env.ANVIL ?? (existsSync(local) ? local : "anvil");
};

export const startFork = async (forkUrl = process.env.FORK_URL ?? "https://bsc-rpc.publicnode.com") => {
  const port = await freePort();
  const child = spawn(anvilPath(), ["--fork-url", forkUrl, "--port", String(port), "--host", "127.0.0.1", "--silent"], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  let errors = "";
  child.stderr.on("data", (chunk) => (errors = (errors + chunk).slice(-2000)));
  let failed: Error | undefined;
  child.on("error", (error) => (failed = error));
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
  const stop = () => {
    child.kill();
    process.off("exit", stop);
    for (const signal of signals) process.off(signal, onSignal);
  };
  // `exit` handlers do not run when a signal ends the process: stop anvil, then die as asked.
  const onSignal = (signal: NodeJS.Signals) => {
    stop();
    process.kill(process.pid, signal);
  };
  process.once("exit", stop);
  for (const signal of signals) process.once(signal, onSignal);

  const rpcUrl = `http://127.0.0.1:${port}`;
  const transport = http(rpcUrl, { timeout: 60_000 });
  const client = createPublicClient({ chain: bsc, transport, pollingInterval: 100 });
  const test = createTestClient({ chain: bsc, mode: "anvil", transport });

  for (let attempt = 0; ; attempt += 1) {
    if (failed) throw new Error(`Could not run anvil (install Foundry): ${failed.message}`);
    if (child.exitCode !== null) throw new Error(`anvil stopped: ${errors}`);
    try {
      await client.getBlockNumber({ cacheTime: 0 });
      break;
    } catch (error) {
      if (attempt > 300) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  const forkBlock = await client.getBlockNumber({ cacheTime: 0 });
  const [router, verifierSelector] = await Promise.all([
    client.readContract({ address: ADAPTER, abi: adapterAbi, functionName: "RISC_ZERO_VERIFIER_ROUTER" }),
    client.readContract({ address: ADAPTER, abi: adapterAbi, functionName: "RISC_ZERO_VERIFIER_SELECTOR" }),
  ]);
  // The one change to the chain: every proof is now accepted. 0x00 is the STOP opcode.
  await test.setCode({ address: router, bytecode: "0x00" });

  /** A fresh local account holding made-up BNB and USDT, with Permit2 approved. */
  const fundedAccount = async (usdt = 0n) => {
    const account = privateKeyToAccount(generatePrivateKey());
    await test.setBalance({ address: account.address, value: parseEther("1") });
    if (usdt > 0n) {
      const slot = keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [account.address, 1n]));
      await test.setStorageAt({ address: USDT, index: slot, value: `0x${usdt.toString(16).padStart(64, "0")}` });
      const wallet = createWalletClient({ account, chain: bsc, transport });
      const hash = await wallet.writeContract({ address: USDT, abi: erc20Abi, functionName: "approve", args: [PERMIT2, usdt] });
      await client.waitForTransactionReceipt({ hash });
    }
    return account;
  };

  const usdtOf = (owner: Address) =>
    client.readContract({ address: USDT, abi: erc20Abi, functionName: "balanceOf", args: [owner] });

  return { rpcUrl, forkBlock, verifierSelector, client, transport, fundedAccount, usdtOf, stop };
};

export type Fork = Awaited<ReturnType<typeof startFork>>;
