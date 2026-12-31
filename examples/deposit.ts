/**
 * Deposit an ERC-20 token into the shielded pool.
 * Replaces the docs' `getPermit2Data`, `signPermit` and `toDeadline`, which the SDK
 * no longer exports: the Permit2 message is signed with viem directly.
 *
 * The wallet must already have approved Permit2 for the token.
 */
import { randomBytes, TransferBuilder, type SupportedChainConfig, type UserKeyring } from "@anomaorg/anoma-app-sdk";
import { toBase64 } from "@anomaorg/anoma-app-sdk/primitives";
import { hexToBytes, toHex, type Address, type LocalAccount } from "viem";
import { submit, type Endpoints } from "./client.js";

export const PERMIT2_ADDRESS: Address = "0x000000000022D473030F116dDEE9F6B43aC78BA3";

export const deposit = async (
  endpoints: Endpoints,
  chain: SupportedChainConfig,
  keyring: UserKeyring,
  /** A viem account. With a browser wallet, use `walletClient.signTypedData` instead. */
  wallet: LocalAccount,
  token: Address,
  quantity: bigint,
) => {
  const builder = await TransferBuilder.init(chain.transferLogicVerifyingKey);
  const mint = builder.client.createMintResources({
    userAddress: wallet.address,
    forwarderAddress: chain.forwarderAddress,
    token,
    quantity,
    keyring,
  });

  const nonce = randomBytes();
  const deadline = Math.floor(Date.now() / 1000) + 30 * 60;
  const signature = await wallet.signTypedData({
    domain: { name: "Permit2", chainId: chain.chainId, verifyingContract: PERMIT2_ADDRESS },
    types: {
      PermitWitnessTransferFrom: [
        { name: "permitted", type: "TokenPermissions" },
        { name: "spender", type: "address" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
        { name: "witness", type: "Witness" },
      ],
      TokenPermissions: [
        { name: "token", type: "address" },
        { name: "amount", type: "uint256" },
      ],
      Witness: [{ name: "actionTreeRoot", type: "bytes32" }],
    },
    primaryType: "PermitWitnessTransferFrom",
    message: {
      permitted: { token, amount: quantity },
      spender: chain.forwarderAddress,
      nonce: BigInt(toHex(nonce)),
      deadline: BigInt(deadline),
      witness: { actionTreeRoot: `0x${mint.actionTree.root().toHex()}` },
    },
  });

  const parameters = builder.buildMintParameters(
    mint,
    // The same encoding the SDK uses itself: nonce and signature in base64.
    { deadline, nonce: toBase64(nonce), signature: toBase64(hexToBytes(signature)) },
    wallet.address,
    token,
    keyring,
  );
  return submit(endpoints, chain.network, parameters);
};
