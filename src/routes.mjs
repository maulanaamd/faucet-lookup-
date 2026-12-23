// The seller's routes, as an Express router: one free route (/health) and one paid route (POST /paid). Kept apart
// from server.mjs so the tests can run them against a stand-in facilitator, without a network.
// server.mjs creates the Express app and mounts this router. Not named app.mjs or index.mjs: hosts such as Vercel
// take app.*, index.* and server.* (also under src/) as the entrypoint, and the entrypoint must import express.
//
// The paid route sells a testnet faucet lookup: the buyer sends { "network": "sepolia" } and gets faucet links, the
// chain ID and short tips from the TESTNETS table below. No outside service is called.
//
// The route answers 400 to a body without `network`, 404 to an unknown network and 410 to a retired one. The payment
// middleware has verified the payment by then, and it does not settle it because the answer is 400 or above. The
// request without `network` is the `reject` case in wasit.config.json, which Wasit's check X402-11 sends to prove
// that a refused request is not charged.
// Note: @x402/express settles every answer below 400, redirects included. Refuse with 4xx or 5xx only.
import express from "express";
import { paymentMiddlewareFromConfig } from "@x402/express";
import { ExactStellarScheme } from "@x402/stellar/exact/server";

export const PRICE = "$0.01"; // keep it low: on mainnet the run pays it with your own funds
export const LIFETIME_SECONDS = 60; // how long a signed payment stays valid (maxTimeoutSeconds); X402-11 needs 30 to 300
export const ROUTE = "/paid";

/** The day the links and rules below were last compared with their sources. Faucets change often: check again. */
export const CHECKED_AT = "2026-12-22";

const alchemy = (slug, amount) => ({
  name: "Alchemy",
  url: `https://www.alchemy.com/faucets/${slug}`,
  gives: `${amount} every 24 hours`,
  needs: "at least 0.001 ETH and past transactions on Ethereum mainnet, at the same address",
});
const quicknode = (path) => ({
  name: "QuickNode",
  url: `https://faucet.quicknode.com/${path}`,
  gives: "one claim every 12 hours",
  needs: "a small mainnet balance",
});
const circle = {
  name: "Circle (test USDC, not gas)",
  url: "https://faucet.circle.com",
  gives: "20 test USDC every 2 hours",
  needs: "only an address",
};
const powFaucet = (host) => ({
  name: "PoW Faucet",
  url: `https://${host}/`,
  gives: "an amount that grows while your browser mines",
  needs: "an open browser tab with JavaScript; no mainnet balance is mentioned",
});

/**
 * What the service sells. The faucet that asks for the least comes first. Chain IDs: github.com/ethereum-lists/chains.
 * Faucets and rules: each network's documentation and the faucets' own pages (listed in README.md).
 */
export const TESTNETS = {
  sepolia: {
    name: "Ethereum Sepolia",
    chainId: 11155111,
    gasToken: "ETH",
    explorer: "https://sepolia.etherscan.io",
    faucets: [
      powFaucet("sepolia-faucet.pk910.de"),
      {
        name: "Google Cloud Web3",
        url: "https://cloud.google.com/application/web3/faucet/ethereum/sepolia",
        gives: "test ETH (the page does not state the amount before sign-in)",
        needs: "a Google account",
      },
      alchemy("ethereum-sepolia", "0.1 ETH"),
      quicknode("ethereum/sepolia"),
      circle,
    ],
    tips: ["This is the default testnet for testing apps and contracts.", "No mainnet ETH? Start with the PoW Faucet."],
  },
  hoodi: {
    name: "Ethereum Hoodi",
    chainId: 560048,
    gasToken: "ETH",
    explorer: "https://hoodi.etherscan.io",
    faucets: [powFaucet("hoodi-faucet.pk910.de")],
    tips: ["Hoodi is for validators and staking. To test an app or a contract, use sepolia."],
  },
  "base-sepolia": {
    name: "Base Sepolia",
    chainId: 84532,
    gasToken: "ETH",
    explorer: "https://sepolia.basescan.org",
    faucets: [
      {
        name: "Coinbase Developer Platform",
        url: "https://portal.cdp.coinbase.com/onchain-tools/faucet",
        gives: "0.0001 ETH a claim, up to 1,000 claims every 24 hours",
        needs: "a Coinbase Developer Platform sign-in may be asked for",
      },
      alchemy("base-sepolia", "0.1 ETH"),
      quicknode("base/sepolia"),
      circle,
    ],
    tips: ["ETH on Ethereum Sepolia does not show up here by itself: use a Base Sepolia faucet or a bridge."],
  },
  "arbitrum-sepolia": {
    name: "Arbitrum Sepolia",
    chainId: 421614,
    gasToken: "ETH",
    explorer: "https://sepolia.arbiscan.io",
    faucets: [
      {
        name: "Chainlink",
        url: "https://faucets.chain.link/arbitrum-sepolia",
        gives: "0.5 ETH and 25 LINK",
        needs: "a connected wallet, such as MetaMask",
      },
      alchemy("arbitrum-sepolia", "0.1 ETH"),
      circle,
    ],
    tips: ["ETH on Ethereum Sepolia can be moved here with https://bridge.arbitrum.io."],
  },
  "op-sepolia": {
    name: "OP Sepolia",
    chainId: 11155420,
    gasToken: "ETH",
    explorer: "https://sepolia-optimism.etherscan.io",
    faucets: [
      {
        name: "Optimism",
        url: "https://console.optimism.io/faucet",
        gives: "test ETH on several OP Stack testnets",
        needs: "see the page: its documentation does not state the rules",
      },
      alchemy("optimism-sepolia", "0.1 ETH"),
      circle,
    ],
    tips: ["The Optimism faucet also covers Base Sepolia and other OP Stack testnets."],
  },
  "polygon-amoy": {
    name: "Polygon Amoy",
    chainId: 80002,
    gasToken: "POL",
    explorer: "https://amoy.polygonscan.com",
    faucets: [alchemy("polygon-amoy", "0.1 POL"), quicknode("polygon/amoy"), circle],
    tips: ["Gas is paid in POL, not ETH.", "Amoy replaced Mumbai: ignore guides that use chain ID 80001."],
  },
  "stellar-testnet": {
    name: "Stellar Testnet",
    chainId: null, // Stellar has no EVM chain ID; the passphrase plays that part
    networkPassphrase: "Test SDF Network ; September 2015",
    gasToken: "XLM",
    explorer: "https://stellar.expert/explorer/testnet",
    faucets: [
      {
        name: "Friendbot",
        url: "https://friendbot.stellar.org",
        gives: "10,000 test XLM",
        needs: "only an address: add ?addr=YOUR_G_ADDRESS to the link",
      },
      circle,
    ],
    tips: [
      "An account must hold XLM before it exists: use Friendbot first.",
      "To receive test USDC, the account needs a USDC trustline first.",
      "The testnet is reset a few times a year, and accounts are erased then.",
    ],
  },
};

const ALIASES = {
  "ethereum-sepolia": "sepolia",
  "eth-sepolia": "sepolia",
  "ethereum-hoodi": "hoodi",
  "arb-sepolia": "arbitrum-sepolia",
  "optimism-sepolia": "op-sepolia",
  amoy: "polygon-amoy",
  stellar: "stellar-testnet",
};

/** Testnets that old guides still name, and what to use instead. Holesky: sepolia for apps, hoodi for validators. */
const RETIRED = { goerli: ["sepolia"], holesky: ["sepolia", "hoodi"], mumbai: ["polygon-amoy"] };

/** "Base Sepolia", "base_sepolia" and "base-sepolia" are the same request. */
const toId = (text) => text.trim().toLowerCase().replace(/[\s_]+/g, "-");
const lookUp = (table, id) => (Object.hasOwn(table, id) ? table[id] : undefined);

export function createRoutes({ facilitatorClient, network, payTo }) {
  const router = express.Router();

  // Free: Wasit waits for this address before a run (service.ready in wasit.config.json).
  router.get("/health", (_req, res) => res.json({ ok: true, network }));

  router.use(
    paymentMiddlewareFromConfig(
      {
        [`POST ${ROUTE}`]: {
          accepts: { scheme: "exact", price: PRICE, network, payTo, maxTimeoutSeconds: LIFETIME_SECONDS },
        },
      },
      facilitatorClient,
      [{ network, server: new ExactStellarScheme() }],
    ),
  );

  // Paid: the faucet lookup. Every refusal is a 4xx, so the buyer is not charged for it.
  router.post(ROUTE, express.json({ limit: "16kb" }), (req, res) => {
    const asked = req.body?.network;
    if (typeof asked !== "string" || asked.trim() === "" || asked.length > 50) {
      return res.status(400).json({ error: "network is required (a string of 1 to 50 characters)", supported: Object.keys(TESTNETS) });
    }
    const id = lookUp(ALIASES, toId(asked)) ?? toId(asked);
    const replacement = lookUp(RETIRED, id);
    if (replacement !== undefined) {
      return res.status(410).json({ error: `${id} is retired or deprecated`, useInstead: replacement });
    }
    const testnet = lookUp(TESTNETS, id);
    if (testnet === undefined) {
      return res.status(404).json({ error: "unknown network", supported: Object.keys(TESTNETS) });
    }
    return res.json({ network: id, ...testnet, checkedAt: CHECKED_AT });
  });

  // A body that is not JSON, or too large, gets a short JSON error (no stack trace). An error answer is never settled.
  router.use((error, _req, res, _next) => {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
    res.status(status).json({ error: status === 500 ? "internal error" : "bad request" });
  });

  return router;
}
