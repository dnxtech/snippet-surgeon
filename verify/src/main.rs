// SPDX-License-Identifier: GPL-3.0-only
//! Runs Anoma's circuit binaries over one request built by the repaired client.
//!
//! Input (stdin): `{ "forwarder": "0x…", "tokens": ["0x…"], "request": <client's request body> }`.
//! Output (stdout): one JSON object saying what each circuit did.
//!
//! The mapping from the request to the circuits' inputs is ours: Anoma's backend
//! does it in code that is not published. The circuits are Anoma's.

use anoma_rm_risc0::{
    Digest,
    action_tree::ActionTree,
    compliance::{ComplianceInstance, ComplianceWitness, INITIAL_ROOT},
    constants::{COMPLIANCE_PK, COMPLIANCE_VK},
    logic_instance::LogicInstance,
    logic_proof::LogicProver,
    nullifier_key::{NullifierKey, NullifierKeyCommitment},
    resource::{Resource, ResourceWitness, ResourceWitnessConsumed},
    utils::words_to_bytes,
};
use anoma_rm_risc0_gadgets::authority::{AuthoritySignature, AuthorityVerifyingKey};
use anomapay_erc20_library::{ANOMAPAY_ERC20_CIRCUIT_ELF, ANOMAPAY_ERC20_CIRCUIT_ID, TransferLogic};
use anomapay_erc20_witness::{
    EncryptionInfo, ForwarderInfo, LabelInfo, PermitInfo, ValueInfo, calculate_label_ref, call_type::CallType,
};
use base64::{Engine, engine::general_purpose::STANDARD};
use k256::{AffinePoint, PublicKey, elliptic_curve::sec1::ToEncodedPoint};
use risc0_zkvm::{ExecutorEnv, compute_image_id, default_executor};
use serde::Serialize;
use serde_json::{Value, json};
use std::io::Read;

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

fn text<'a>(value: &'a Value, key: &str) -> Result<&'a str> {
    value.get(key).and_then(Value::as_str).ok_or_else(|| format!("missing {key}").into())
}

fn b64(value: &Value, key: &str) -> Result<Vec<u8>> {
    Ok(STANDARD.decode(text(value, key)?)?)
}

fn b64_32(value: &Value, key: &str) -> Result<[u8; 32]> {
    b64(value, key)?.try_into().map_err(|_| format!("{key} is not 32 bytes").into())
}

fn address(value: &str) -> Result<Vec<u8>> {
    let bytes = hex::decode(value.trim_start_matches("0x"))?;
    if bytes.len() != 20 {
        return Err(format!("{value} is not an address").into());
    }
    Ok(bytes)
}

/// The SDK sends a public key as base64 of a quoted hex string.
fn point(value: &Value, key: &str) -> Result<AffinePoint> {
    let quoted = b64(value, key)?;
    let hex_key: String = serde_json::from_slice(&quoted)?;
    Ok(*PublicKey::from_sec1_bytes(&hex::decode(hex_key.trim_start_matches("0x"))?)?.as_affine())
}

fn resource(wire: &Value) -> Result<Resource> {
    Ok(Resource {
        logic_ref: Digest::from(b64_32(wire, "logic_ref")?),
        label_ref: Digest::from(b64_32(wire, "label_ref")?),
        quantity: text(wire, "quantity")?.parse()?,
        value_ref: Digest::from(b64_32(wire, "value_ref")?),
        is_ephemeral: wire.get("is_ephemeral").and_then(Value::as_bool).ok_or("missing is_ephemeral")?,
        nonce: b64_32(wire, "nonce")?,
        nk_commitment: NullifierKeyCommitment::from_bytes(&b64_32(wire, "nk_commitment")?)?,
        rand_seed: b64_32(wire, "rand_seed")?,
    })
}

struct Input {
    consumed: bool,
    resource: Resource,
    nf_key: Option<NullifierKey>,
    witness_data: Value,
}

fn inputs(request: &Value) -> Result<Vec<Input>> {
    let items = request.get("resources").and_then(Value::as_array).ok_or("no resources")?;
    items
        .iter()
        .map(|item| {
            let (consumed, body) = match (item.get("consumed"), item.get("created")) {
                (Some(body), None) => (true, body),
                (None, Some(body)) => (false, body),
                _ => return Err("a resource must be consumed or created".into()),
            };
            Ok(Input {
                consumed,
                resource: resource(body.get("resource").ok_or("missing resource")?)?,
                nf_key: if consumed { Some(NullifierKey::from_bytes(b64_32(body, "nullifierKey")?)) } else { None },
                witness_data: body.get("witnessData").ok_or("missing witnessData")?.clone(),
            })
        })
        .collect()
}

/// Turns one resource of the request into the transfer circuit's input.
fn logic(input: &Input, action_tree_root: Digest, forwarder: &[u8], tokens: &[Vec<u8>]) -> Result<TransferLogic> {
    let token = tokens
        .iter()
        .find(|token| calculate_label_ref(forwarder, token) == input.resource.label_ref)
        .ok_or("no configured token matches this resource")?;
    let label = Some(LabelInfo { forwarder_addr: forwarder.to_vec(), erc20_token_addr: token.clone() });

    let (mut auth_sig, mut encryption, mut call, mut value) = (None, None, None, None);
    let data = &input.witness_data;
    if let Some(wrap) = data.get("TokenTransferEphemeralWrap") {
        let permit = wrap.get("permit2Data").ok_or("missing permit2Data")?;
        let mut deadline = [0u8; 32];
        deadline[24..].copy_from_slice(&permit.get("deadline").and_then(Value::as_u64).ok_or("missing deadline")?.to_be_bytes());
        call = Some(ForwarderInfo {
            call_type: CallType::Wrap,
            ethereum_account_addr: address(text(wrap, "senderWalletAddress")?)?,
            permit_info: Some(PermitInfo {
                permit_nonce: b64(permit, "nonce")?,
                permit_deadline: deadline.to_vec(),
                permit_sig: b64(permit, "signature")?,
            }),
        });
    } else if let Some(unwrap) = data.get("TokenTransferEphemeralUnwrap") {
        call = Some(ForwarderInfo {
            call_type: CallType::Unwrap,
            ethereum_account_addr: address(text(unwrap, "receiverWalletAddress")?)?,
            permit_info: None,
        });
    } else if let Some(persistent) = data.get("TokenTransferPersistent") {
        if input.consumed {
            let signature = b64(persistent, "senderAuthorizationSignature")?;
            if signature.len() != 64 {
                return Err(format!("authorization signature is {} bytes, not 64", signature.len()).into());
            }
            auth_sig = Some(AuthoritySignature::from_bytes(&signature)?);
            value = Some(ValueInfo {
                auth_pk: AuthorityVerifyingKey::from_affine(point(persistent, "senderAuthorizationVerifyingKey")?),
                encryption_pk: point(persistent, "senderEncryptionPublicKey")?,
            });
        } else {
            value = Some(ValueInfo {
                auth_pk: AuthorityVerifyingKey::from_affine(point(persistent, "receiverAuthorizationVerifyingKey")?),
                encryption_pk: point(persistent, "receiverEncryptionPublicKey")?,
            });
            encryption = Some(EncryptionInfo::new(&point(persistent, "receiverDiscoveryPublicKey")?));
        }
    } else {
        return Err("unknown witness data".into());
    }

    Ok(TransferLogic::new(
        input.resource,
        input.consumed,
        action_tree_root,
        input.nf_key.clone(),
        auth_sig,
        encryption,
        call,
        label,
        value,
    ))
}

/// Runs a circuit binary without proving: it succeeds only if every constraint holds.
fn execute<T: Serialize, O: serde::de::DeserializeOwned>(elf: &[u8], witness: &T) -> Result<O> {
    let env = ExecutorEnv::builder().write(witness)?.build()?;
    Ok(default_executor().execute(env, elf)?.journal.decode()?)
}

fn blobs(payload: &[anoma_rm_risc0::logic_instance::ExpirableBlob]) -> Vec<String> {
    payload.iter().map(|blob| hex::encode(words_to_bytes(&blob.blob))).collect()
}

fn check(input: &Value) -> Result<Value> {
    let forwarder = address(text(input, "forwarder")?)?;
    let tokens = input
        .get("tokens")
        .and_then(Value::as_array)
        .ok_or("no tokens")?
        .iter()
        .map(|t| address(t.as_str().ok_or("token is not text")?))
        .collect::<Result<Vec<_>>>()?;
    let resources = inputs(input.get("request").ok_or("no request")?)?;

    // Compliance circuit: nullifiers, commitments, output nonces and the balance commitment.
    let witnesses: Vec<ResourceWitness> = resources
        .iter()
        .map(|r| match &r.nf_key {
            Some(key) => ResourceWitness::Consumed(ResourceWitnessConsumed::from_resource(r.resource, key.clone())),
            None => ResourceWitness::Created(r.resource),
        })
        .collect();
    // With a commitment randomness of 1, balanced amounts leave exactly the curve's generator.
    let mut rcv = [0u8; 32];
    rcv[31] = 1;
    let none = vec![None; witnesses.len()];
    let compliance = ComplianceWitness::from_parts(witnesses, INITIAL_ROOT, &rcv, none);
    let instance: ComplianceInstance = match execute(COMPLIANCE_PK, &compliance) {
        Ok(instance) => instance,
        Err(error) => return Ok(json!({ "compliance": { "ok": false, "error": error.to_string() }, "resources": [] })),
    };
    let generator = AffinePoint::GENERATOR.to_encoded_point(false);
    let delta: Vec<u8> = [instance.delta_x, instance.delta_y].iter().flat_map(|half| words_to_bytes(half).to_vec()).collect();
    let balanced = delta == generator.as_bytes()[1..];
    let tags: Vec<Digest> = instance.tags().collect();
    let action_tree_root = ActionTree::new(tags.clone()).root()?;

    let mut results = Vec::new();
    for (input, tag) in resources.iter().zip(&tags) {
        let mut result = json!({ "consumed": input.consumed, "tag": hex::encode(tag.as_bytes()) });
        // On chain the adapter only takes a proof from the circuit the resource names.
        let checked = if input.resource.logic_ref == *ANOMAPAY_ERC20_CIRCUIT_ID {
            logic(input, action_tree_root, &forwarder, &tokens)
                .and_then(|transfer| execute::<_, LogicInstance>(ANOMAPAY_ERC20_CIRCUIT_ELF, transfer.witness()))
        } else {
            Err("the resource names another logic than the transfer circuit".into())
        };
        match checked {
            Ok(out) => {
                result["ok"] = json!(true);
                result["tagMatches"] = json!(out.tag == *tag);
                result["externalPayload"] = json!(blobs(&out.app_data.external_payload));
                result["resourcePayload"] = json!(blobs(&out.app_data.resource_payload));
                result["discoveryPayload"] = json!(blobs(&out.app_data.discovery_payload));
            }
            Err(error) => {
                result["ok"] = json!(false);
                result["error"] = json!(error.to_string());
            }
        }
        results.push(result);
    }

    Ok(json!({
        "transferCircuit": hex::encode(ANOMAPAY_ERC20_CIRCUIT_ID.as_bytes()),
        "transferBinary": hex::encode(compute_image_id(ANOMAPAY_ERC20_CIRCUIT_ELF)?.as_bytes()),
        "complianceCircuit": hex::encode(COMPLIANCE_VK.as_bytes()),
        "complianceBinary": hex::encode(compute_image_id(COMPLIANCE_PK)?.as_bytes()),
        "actionTreeRoot": hex::encode(action_tree_root.as_bytes()),
        "compliance": { "ok": true, "balanced": balanced },
        "resources": results,
    }))
}

fn main() -> Result<()> {
    let mut body = String::new();
    std::io::stdin().read_to_string(&mut body)?;
    println!("{}", check(&serde_json::from_str(&body)?)?);
    Ok(())
}
