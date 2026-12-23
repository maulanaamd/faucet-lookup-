# Testnet faucet lookup

Instructions for every coding agent that works in this project.

A paid x402 API on Stellar, made from the `wasit-labs/wasit-starter` template for the Wasit Labs workshop.
`POST /paid` with `{"network":"sepolia"}` costs $0.01 in test USDC and returns faucet links, the chain ID and tips.
It uses no LLM and no smart contract.

Progress and next steps are in `CLAUDE.local.md`, if present. Read it first.

## Files

- `src/routes.mjs`: the paid route and its data (`TESTNETS`, `ALIASES`, `RETIRED`, `CHECKED_AT`).
- `wasit.config.json`: the receiving addresses (`payTo`), the valid request, and the request that must be refused.
- `test/routes.test.mjs`: offline tests of the route.
- Leave `server.mjs`, `src/settings.mjs`, `package.json` and `.github/workflows/wasit.yml` alone.
  Do not move or rename files: Wasit and the CI depend on the layout.

## Commands

- `npm ci`, then `npm test`
- `npx -y @wasit-dev/cli@0.8.0 run --read-only --start`: the 5 free checks. Nothing is paid.
- `npx -y @wasit-dev/cli@0.8.0 run --start`: all 11 checks. Needs the payer key, so the owner runs it.
- `npm run test:template` tests the unmodified template. It is expected to fail here.

## Code rules

- Refuse a request with 4xx or 5xx only. The payment middleware charges the buyer for any answer below 400.
- Update `CHECKED_AT`, and the date in `README.md`, when the faucet data is checked against its sources again.

## Safety rules

In Claude Code, `.claude/settings.json` blocks some of these actions. Other agents have only this file, so follow every rule here yourself.

- Never ask for, read, print or commit a secret key. The owner types keys in a separate terminal.
- The owner runs every Wasit command that pays.
- Ask before merging, before submitting the workshop report, and before anything on mainnet.
- Do not run `npm audit fix --force`: it downgrades the Stellar SDK.
- Do not run `git add .`: Wasit's run outputs are not all ignored. Add files by name.
