/** Runs the three repaired flows end to end on the local fork and narrates them. */
import "./node-wasm.ts";
import { randomBytes } from "node:crypto";
import { formatUnits, parseUnits } from "viem";
import { getResources, totalOf } from "../examples/balance.ts";
import { getChain } from "../examples/client.ts";
import { deposit } from "../examples/deposit.ts";
import { createKeyring, payAddressOf } from "../examples/keys.ts";
import { send } from "../examples/send.ts";
import { withdraw } from "../examples/withdraw.ts";
import { startFork, USDT } from "./standin/fork.ts";
import { startStandIn } from "./standin/server.ts";

export const BANNER = "SIMULATED: local fork of BNB Chain, proof checking off, made-up tokens. Nothing is real.";

export const runDemo = async (say: (line: string) => void = console.log) => {
  say(BANNER);
  const fork = await startFork();
  try {
    const standIn = await startStandIn(fork);
    try {
      const { endpoints } = standIn;
      const chain = await getChain(endpoints, "bsc");
      const token = chain.tokens.find((t) => t.address.toLowerCase() === USDT.toLowerCase())!;
      const units = (value: bigint) => `${formatUnits(value, token.decimals)} ${token.symbol}`;
      const amount = (value: string) => parseUnits(value, token.decimals);

      const alice = await createKeyring(new Uint8Array(randomBytes(32)));
      const bob = await createKeyring(new Uint8Array(randomBytes(32)));
      const wallet = await fork.fundedAccount(amount("10"));
      const balance = async (who: typeof alice) => totalOf(await getResources(endpoints, chain, who), USDT);

      say(
        standIn.circuits
          ? "each request is checked by Anoma's own circuit binaries (executed, not proved)"
          : "Anoma's circuits are not built here, so only the stand-in's own checks apply (see verify/)",
      );
      say(`fork of block ${fork.forkBlock}; Alice's wallet holds ${units(await fork.usdtOf(wallet.address))}`);

      const depositHash = await deposit(endpoints, chain, alice, wallet, token.address, amount("10"));
      say(`deposit       ${depositHash}  Alice's private balance: ${units(await balance(alice))}`);

      const sendHash = await send(
        endpoints,
        chain,
        alice,
        await getResources(endpoints, chain, alice),
        payAddressOf(bob),
        token,
        amount("4"),
      );
      say(`private send  ${sendHash}  Bob's private balance: ${units(await balance(bob))}`);

      const withdrawHash = await withdraw(
        endpoints,
        chain,
        bob,
        await getResources(endpoints, chain, bob),
        wallet.address,
        token,
        amount("3"),
      );
      say(`withdraw      ${withdrawHash}  Alice's wallet: ${units(await fork.usdtOf(wallet.address))}`);

      return {
        alice: await balance(alice),
        bob: await balance(bob),
        wallet: await fork.usdtOf(wallet.address),
        decimals: token.decimals,
      };
    } finally {
      standIn.close();
    }
  } finally {
    fork.stop();
  }
};
