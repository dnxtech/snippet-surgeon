/**
 * Creating an account. Replaces `serializeUserKeyring` / `deserializeUserKeyring`
 * with `toUserKeyringJson` / `fromUserKeyringJson`.
 */
import {
  createUserKeyringFromIkm,
  fromUserKeyringJson,
  getPayAddressFromKeyring,
  initSdk,
  toUserKeyringJson,
  type UserKeyring,
} from "@anomaorg/anoma-app-sdk";

/**
 * `secret` must be 32 random bytes kept private, for example the PRF output of a
 * passkey. Anyone who has it controls the account.
 */
export const createKeyring = async (secret: Uint8Array<ArrayBuffer>): Promise<UserKeyring> => {
  await initSdk();
  return createUserKeyringFromIkm(secret, "anoma-pay:keyring-seed");
};

export const payAddressOf = (keyring: UserKeyring): string => getPayAddressFromKeyring(keyring);

/** The JSON holds private keys: encrypt it before storing it anywhere. */
export const saveKeyring = (keyring: UserKeyring): string => JSON.stringify(toUserKeyringJson(keyring));
export const loadKeyring = (json: string): UserKeyring => fromUserKeyringJson(JSON.parse(json));
