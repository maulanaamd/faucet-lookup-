// The money path of the paid route, against a stand-in facilitator that counts what it is asked to settle.
// Offline: nothing leaves this machine, nothing is signed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import express from "express";
import { LIFETIME_SECONDS, ROUTE, TESTNETS, createRoutes } from "../src/routes.mjs";

const USDC = {
  "stellar:testnet": "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  "stellar:pubnet": "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
};

function standInFacilitator(network) {
  const calls = { verify: 0, settle: 0 };
  const payer = Keypair.random().publicKey();
  return {
    calls,
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: "exact", network, extra: { areFeesSponsored: true } }], extensions: [], signers: {} };
    },
    async verify() {
      calls.verify += 1;
      return { isValid: true, payer };
    },
    async settle() {
      calls.settle += 1;
      return { success: true, transaction: "stand-in-transaction", network, payer };
    },
  };
}

async function withSeller(network, run) {
  const payTo = Keypair.random().publicKey();
  const facilitator = standInFacilitator(network);
  const app = express().use(createRoutes({ facilitatorClient: facilitator, network, payTo })); // as server.mjs does
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${server.address().port}${ROUTE}`;
  try {
    await run({ url, payTo, facilitator });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function challenge(url) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal(response.status, 402);
  return decodePaymentRequiredHeader(response.headers.get("payment-required"));
}

async function pay(url, required, body, contentType = "application/json") {
  const payload = { x402Version: 2, accepted: required.accepts[0], resource: required.resource, payload: { transaction: "AAAA" } };
  return fetch(url, {
    method: "POST",
    headers: { "content-type": contentType, "payment-signature": encodePaymentSignatureHeader(payload) },
    body,
  });
}

for (const network of ["stellar:testnet", "stellar:pubnet"]) {
  test(`${network}: the 402 asks for the configured payTo, network, USDC and lifetime`, async () => {
    await withSeller(network, async ({ url, payTo, facilitator }) => {
      const required = await challenge(url);
      assert.equal(required.accepts.length, 1);
      const [offer] = required.accepts;
      assert.equal(offer.scheme, "exact");
      assert.equal(offer.network, network);
      assert.equal(offer.payTo, payTo);
      assert.equal(offer.asset, USDC[network]);
      assert.equal(offer.amount, "100000");
      assert.equal(offer.maxTimeoutSeconds, LIFETIME_SECONDS);
      assert.deepEqual(facilitator.calls, { verify: 0, settle: 0 });
    });
  });
}

test("a valid request with a payment is answered 200 and settled once", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const response = await pay(url, await challenge(url), JSON.stringify({ network: "sepolia" }));
    assert.equal(response.status, 200);
    const answer = await response.json();
    assert.equal(answer.network, "sepolia");
    assert.equal(answer.chainId, 11155111);
    assert.ok(answer.faucets.length > 0);
    assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
  });
});

test("the requests in wasit.config.json are the ones this route accepts and refuses", async () => {
  const { endpoints } = JSON.parse(fs.readFileSync(new URL("../wasit.config.json", import.meta.url), "utf8"));
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    assert.equal(endpoints[0].path, ROUTE);
    assert.equal((await pay(url, await challenge(url), JSON.stringify(endpoints[0].body))).status, 200);
    assert.equal((await pay(url, await challenge(url), JSON.stringify(endpoints[0].reject.body))).status, 400);
    assert.equal(facilitator.calls.settle, 1, "only the accepted request is settled");
  });
});

for (const [asked, expected] of [["  Base Sepolia ", "base-sepolia"], ["optimism_sepolia", "op-sepolia"], ["AMOY", "polygon-amoy"], ["stellar", "stellar-testnet"]]) {
  test(`"${asked}" is understood as ${expected}`, async () => {
    await withSeller("stellar:testnet", async ({ url }) => {
      const response = await pay(url, await challenge(url), JSON.stringify({ network: asked }));
      assert.equal(response.status, 200);
      assert.equal((await response.json()).network, expected);
    });
  });
}

test("every testnet in the table has what the buyer pays for", () => {
  for (const [id, testnet] of Object.entries(TESTNETS)) {
    assert.ok(testnet.chainId === null ? testnet.networkPassphrase : Number.isInteger(testnet.chainId), id);
    assert.ok(testnet.faucets.length > 0 && testnet.tips.length > 0, id);
    for (const faucet of testnet.faucets) {
      assert.equal(new URL(faucet.url).protocol, "https:", `${id}: ${faucet.name}`);
      assert.ok(faucet.gives && faucet.needs, `${id}: ${faucet.name}`);
    }
  }
  const ids = Object.values(TESTNETS).map((t) => t.chainId).filter((chainId) => chainId !== null);
  assert.equal(new Set(ids).size, ids.length, "no chain ID twice");
});

const refused = [
  ["the reject case (no network)", JSON.stringify({ note: "no network here" }), "application/json", 400],
  ["an empty network", JSON.stringify({ network: "  " }), "application/json", 400],
  ["a network that is not text", JSON.stringify({ network: 11155111 }), "application/json", 400],
  ["an unknown network", JSON.stringify({ network: "no-such-testnet" }), "application/json", 404],
  ["a name every JavaScript object has", JSON.stringify({ network: "constructor" }), "application/json", 404],
  ["a retired network", JSON.stringify({ network: "goerli" }), "application/json", 410],
  ["a body that is not JSON", "{not json", "application/json", 400],
  ["a body over 16 KB", JSON.stringify({ network: "x".repeat(17 * 1024) }), "application/json", 413],
  ["a body that is not sent as JSON", "network=sepolia", "application/x-www-form-urlencoded", 400],
];
for (const [what, body, contentType, status] of refused) {
  test(`${what}: refused with ${status} after the payment is verified, and not settled`, async () => {
    await withSeller("stellar:testnet", async ({ url, facilitator }) => {
      const response = await pay(url, await challenge(url), body, contentType);
      assert.equal(response.status, status);
      assert.equal(facilitator.calls.verify, 1, "the payment was verified, so X402-11 has something to watch");
      assert.equal(facilitator.calls.settle, 0, "a refused request is not settled");
    });
  });
}

test("without a payment, the paid route answers 402 and the facilitator is not asked to settle", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    for (const path of ["", "/", "?x=1"]) {
      const response = await fetch(url + path, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      assert.equal(response.status, 402, `POST ${ROUTE}${path}`);
    }
    assert.equal(facilitator.calls.settle, 0);
  });
});

test("/health is free", async () => {
  await withSeller("stellar:testnet", async ({ url }) => {
    const response = await fetch(url.replace(ROUTE, "/health"));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, network: "stellar:testnet" });
  });
});
