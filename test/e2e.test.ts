/** Needs Foundry and a BSC RPC (read only). Everything written stays on the local fork. */
import "../src/node-wasm.ts";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { parseUnits } from "viem";
import { getResources, totalOf } from "../examples/balance.ts";
import { getChain } from "../examples/client.ts";
import { deposit } from "../examples/deposit.ts";
import { createKeyring, payAddressOf } from "../examples/keys.ts";
import { send } from "../examples/send.ts";
import { withdraw } from "../examples/withdraw.ts";
import { startFork, USDT, type Fork, ADAPTER } from "../src/standin/fork.ts";
import { startStandIn } from "../src/standin/server.ts";

const amount = (value: string) => parseUnits(value, 18);
let fork: Fork;
let standIn: Awaited<ReturnType<typeof startStandIn>>;

before(async () => {
  fork = await startFork();
  standIn = await startStandIn(fork);
});
after(() => {
  standIn?.close();
  fork?.stop();
});

test("deposit, private send and withdraw move made-up tokens through the deployed contracts", async () => {
  const { endpoints } = standIn;
  const chain = await getChain(endpoints, "bsc");
  const token = chain.tokens.find((t) => t.address.toLowerCase() === USDT.toLowerCase())!;
  const alice = await createKeyring(new Uint8Array(32).fill(11));
  const bob = await createKeyring(new Uint8Array(32).fill(12));
  const wallet = await fork.fundedAccount(amount("10"));
  const resources = (who: typeof alice) => getResources(endpoints, chain, who);
  const balance = async (who: typeof alice) => totalOf(await resources(who), USDT);
  const poolBefore = await fork.usdtOf(chain.forwarderAddress);

  await deposit(endpoints, chain, alice, wallet, token.address, amount("10"));
  assert.equal(await balance(alice), amount("10"));
  assert.equal(await fork.usdtOf(wallet.address), 0n);
  assert.equal((await fork.usdtOf(chain.forwarderAddress)) - poolBefore, amount("10"));

  // The circuits the check runs are the ones the deployed adapter and forwarder name.
  const slot = await fork.client.getStorageAt({ address: ADAPTER, slot: "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc" });
  const code = await fork.client.getCode({ address: `0x${slot!.slice(-40)}` });
  assert.ok(code!.includes("5f337810d11c37f60cde3e52a0b0bc3fc4516fa3daf94c7f24a359efefe86cc8"), "compliance circuit");
  assert.equal(chain.transferLogicVerifyingKey, "bcab4a348e091a47923a602d09d79077ff8a31f227355c9acdf628b6900db9f3");

  const beforeSend = await resources(alice);
  await send(endpoints, chain, alice, beforeSend, payAddressOf(bob), token, amount("4"));
  assert.equal(await balance(bob), amount("4"));
  assert.equal(await balance(alice), amount("5.99"));

  // Spending the same note again is refused by the adapter's own nullifier set.
  await assert.rejects(send(endpoints, chain, alice, beforeSend, payAddressOf(bob), token, amount("4")), /PreExistingNullifier/);
  assert.equal(await balance(bob), amount("4"));

  await withdraw(endpoints, chain, bob, await resources(bob), wallet.address, token, amount("3"));
  assert.equal(await fork.usdtOf(wallet.address), amount("3"));
  assert.equal(await balance(bob), amount("0.99"));
});
