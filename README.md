# Testnet faucet lookup

A small paid API that answers one question: **where do I get free test tokens for this testnet?**

Send a network name, such as `sepolia`. You get its chain ID, faucet links, what each faucet asks for, and short tips.
Each answer costs $0.01 in USDC, paid with [x402](https://www.x402.org) on Stellar. There is no account and no API key
for the buyer, so an AI agent can pay for one answer when it needs it.

Built for the Wasit Labs "Build a Mini Agent" workshop from
[wasit-starter](https://github.com/wasit-labs/wasit-starter). It is set up for the checks of
[Wasit](https://github.com/wasit-labs/wasit).

## Why

Many faucets refuse wallets that hold no mainnet ETH, and old guides still point to retired testnets such as Goerli.
This service says what each faucet needs before you waste time on it.

## Request and answer

`POST /paid` with a JSON body:

```json
{ "network": "sepolia" }
```

The answer (shortened):

```json
{
  "network": "sepolia",
  "name": "Ethereum Sepolia",
  "chainId": 11155111,
  "gasToken": "ETH",
  "explorer": "https://sepolia.etherscan.io",
  "faucets": [
    {
      "name": "PoW Faucet",
      "url": "https://sepolia-faucet.pk910.de/",
      "gives": "an amount that grows while your browser mines",
      "needs": "an open browser tab with JavaScript; no mainnet balance is mentioned"
    }
  ],
  "tips": ["This is the default testnet for testing apps and contracts."],
  "checkedAt": "2026-12-22"
}
```

Networks: `sepolia`, `hoodi`, `base-sepolia`, `arbitrum-sepolia`, `op-sepolia`, `polygon-amoy`, `stellar-testnet`.
Capital letters and spaces are accepted: `Base Sepolia` works.

| Request | Answer | Charged? |
| --- | --- | --- |
| A valid request without a payment | 402, with the price and how to pay | No |
| A supported network, paid | 200, with the data | Yes, $0.01 |
| `network` is missing or empty | 400 | No |
| An unknown network | 404, with the supported names | No |
| A retired network (`goerli`, `holesky`, `mumbai`) | 410, with what to use instead | No |

`GET /health` is free.

## Run it

You need Node 22 or later, and a Stellar testnet address with a trustline to test USDC.

1. Install and test:

   ```sh
   npm ci
   npm test
   ```

2. In `wasit.config.json`, put your receiving address in `environments.testnet.pinned.payTo`.
   The seller does not start until you do.
3. Start it:

   ```sh
   npm start
   ```

4. In another terminal, ask without paying. The answer must be **402**:

   ```sh
   curl -i -X POST -H 'content-type: application/json' -d '{"network":"sepolia"}' http://127.0.0.1:4413/paid
   ```

## Check it with Wasit

Free checks (X402-01 to X402-05), no payment:

```sh
npx -y @wasit-dev/cli@0.8.0 run --read-only --start
```

For the paid testnet checks, the mainnet checks, the CI secrets and the PowerShell commands, follow Steps 3 to 6 of the
[starter's README](https://github.com/wasit-labs/wasit-starter#readme). Never put a secret key in a file, an issue or a chat.

## Where the data comes from

The data is a table in `src/routes.mjs`, last checked on 2026-12-22. The service calls no outside API. Faucets change
their rules often, so every answer carries `checkedAt`.

- Chain IDs: [ethereum-lists/chains](https://github.com/ethereum-lists/chains)
- Sepolia, Hoodi and the end of Holesky: [ethereum.org](https://ethereum.org/developers/docs/networks/)
- Base Sepolia: [Base docs](https://docs.base.org/base-chain/network-information/network-faucets)
- Arbitrum Sepolia: [Arbitrum docs](https://docs.arbitrum.io/for-devs/dev-tools-and-resources/chain-info), [Chainlink](https://faucets.chain.link/arbitrum-sepolia)
- OP Sepolia: [Optimism docs](https://docs.optimism.io/app-developers/tools-sdks/faucets)
- Polygon Amoy: [Polygon docs](https://docs.polygon.technology/tools/gas/matic-faucet)
- Stellar testnet: [Stellar docs](https://developers.stellar.org/docs/networks)
- Rules and amounts: [Alchemy](https://www.alchemy.com/docs/faucets), [QuickNode](https://faucet.quicknode.com/ethereum/sepolia), [Circle](https://faucet.circle.com)

The links and rules were read from these pages. No faucet was claimed from as a test.

## License

MIT, as the starter. See [LICENSE](LICENSE).
