# Horizon Sentinel — AI Agent Trading on HSK Chain

**HSK Horizon Hackathon (Seoul) — Track (a) AI Agent Trading.**
An autonomous trading agent that trades HSK against USDC on HSK Chain testnet,
using an on-chain TWAP as its mean-reversion signal — with the risk limits
enforced **on-chain in the vault**, not just in the bot.

> **Testnet only.** This entry deploys to HSK testnet (chain 133) with mock
> tokens (mHSK / mUSDC) that have no real value. No mainnet deployment is
> included: per the hackathon rules, winning teams must deploy on HSK mainnet
> to claim a prize and demo-selected teams must deploy contracts to mainnet.
> That mainnet step is a separate, later decision needing the team lead's
> explicit approval (real HSK gas) — it is **not** done here and this entry
> must not be presented as mainnet-deployed.

## How it works

```
┌────────────────┐   spot + TWAP    ┌──────────────────┐
│  HorizonPool   │ ◄──────────────── │  Sentinel agent  │
│  AMM + TWAP    │   (read-only)    │  Node.js + ethers│
│  mHSK / mUSDC  │                  │  mean-reversion  │
└───────▲────────┘                  └────────┬─────────┘
        │ swap (via vault only)              │ buy / sell
┌───────┴────────┐                  ┌────────▼─────────┐
│  HorizonVault  │ ◄──────────────── │  Dashboard (UI)  │
│  funds + HARD  │   caps enforced  │  P&L, positions, │
│  on-chain caps │   on-chain       │  risk controls,  │
└────────────────┘                  │  chat panel      │
                                    └──────────────────┘
```

### Strategy — TWAP mean reversion
1. Every poll the agent reads the pool **spot price** and the **TWAP**
   (time-weighted average price, computed on-chain from timestamped
   observations) from `HorizonPool`.
2. **Buy** when spot is >1.5% **below** the TWAP (HSK cheap vs its recent
   average); **sell** when spot is >1.5% **above** it (HSK rich).
3. Filters before any trade: momentum (don't buy into a falling knife),
   volatility guard (skip ticks with an implausible >5% jump), stop-loss
   (5% below average entry → sell all), daily loss limit (10% below the
   day-open vault value → stop for the day).

### The differentiator — risk caps live on-chain
Most trading bots limit themselves in code. If the bot is buggy or its key
leaks, the limits are gone. `HorizonVault` enforces the limits in the
contract, so **no transaction can exceed them, whatever the agent does**:

| Cap | Value | Enforced by |
|---|---|---|
| Max single trade | 50 mUSDC | `buy`/`sell` revert above it |
| Max daily volume | 200 mUSDC | per UTC day, reverts above it |
| Max position | 500 mHSK | buy reverts if the holding would exceed it |
| Daily loss limit | 10% below day-open value | new buys blocked (sells always allowed — the exit must never be blocked) |
| Emergency pause | owner-only | `pause()` blocks all trading |

The agent reads these caps live and sizes inside them; the vault is the
last line of defence.

## Contracts (HSK testnet, chain 133)

| Contract | Address |
|---|---|
| mHSK (Mock HSK) | _see `deployments/testnet.json`_ |
| mUSDC (Mock USDC) | _see `deployments/testnet.json`_ |
| HorizonPool (AMM + TWAP) | _see `deployments/testnet.json`_ |
| HorizonVault (funds + caps) | _see `deployments/testnet.json`_ |

Pool seeded 1,000 mHSK / 2,000 mUSDC (spot 2.00 USDC/HSK); vault funded
with 500 mUSDC. Explorer: https://testnet-explorer.hsk.xyz

## Run it yourself

```bash
npm install
npm test                          # 9 unit tests (caps, TWAP, round-trip, pause)
# 1. Fund the throwaway dev key with testnet HSK (see below)
npm run deploy:testnet            # deploys + seeds + funds, writes deployments/testnet.json
npm run agent                     # the trading agent (terminal)
npm run server                    # dashboard at http://localhost:3000 (separate terminal)
```

### Testnet HSK (faucet) — a human step
The deployer is a **throwaway dev keypair** generated locally for testnet
only (`.env`, mode 600, never shared, zero real value). It starts with 0
testnet HSK. Get 1 testnet HSK from the official faucet — this needs a
human, because the faucet has a Google reCAPTCHA:

1. Open https://faucet.hsk.xyz
2. Paste the throwaway address from `.env` (`AGENT_ADDRESS=…`) into the
   address field — **do not connect any real wallet**.
3. Complete the reCAPTCHA, click **"Send Me 1 HSK"** (1 HSK per address
   per 24h — plenty: the whole deploy + seeding costs ~0.01 HSK at ~1 gwei).
4. Check it arrived: `bash scripts/check-faucet.sh`

## Dashboard

- **Live cards:** spot, TWAP + deviation, vault value, P&L today, position,
  last decision with its reason.
- **Price vs TWAP chart** (canvas, from the agent's poll history).
- **Risk controls:** risk appetite (conservative 0.5× / balanced 1× /
  aggressive 1.5× trade size), base trade size, deviation threshold,
  stop-loss, pause/resume — all applied live, all still bounded by the
  vault's on-chain caps.
- **Trade history** with links to the testnet explorer.
- **Ask Sentinel 💬** — a rule-based conversational panel: `show P&L`,
  `what is my position?`, `why did you last trade?`, `pause trading`,
  `set max trade 20`, `set risk conservative`.

## Verified end-to-end (local rehearsal, 1 Dec 2026)

Contracts: **9/9 unit tests pass**. The full loop was rehearsed on a local
Hardhat node with the real agent, server, and UI: after an external dump
pushed spot 38.5% below the TWAP the agent bought 5× 10 mUSDC, then sold
half its position when spot crossed above the TWAP, and kept selling down
as the price stayed rich — 11 on-chain trades, all through the vault, all
within caps, ending with the deviation back inside the ±1.5% threshold.
Dashboard screenshots in `docs/` (from the rehearsal).

## Project layout

```
contracts/        MockToken.sol, HorizonPool.sol (AMM + TWAP), HorizonVault.sol (caps)
test/             horizon.test.js — 9 tests
scripts/          deploy.js (testnet), check-faucet.sh, make-video.sh
agent/            agent.js (strategy), server.js (dashboard API), config.js, control.json
ui/               index.html, app.js, style.css — the dashboard
deployments/      testnet.json — live addresses + tx hashes (written by deploy)
```

## Hackathon

- Event: HSK Horizon Hackathon, Seoul — 20 Nov–5 Dec 2026
- Submission deadline: **Thu 3 Dec 2026, 11:00 WIB** (13:00 KST)
- Track: (a) AI Agent Trading · Prizes per track: 1st $3,000 / 2nd $2,000 / 3rd $1,000
- Demo Day 5 Dec (Seoul); winners announced 6 Dec
- Submission: demo video + this Git repo, via DoraHacks
- **Mainnet note (again, so nobody misses it):** this entry is testnet-only
  by design. Demo selection and prize claims require a later mainnet deploy
  with real HSK gas and the team lead's explicit approval.

## License

MIT — see `LICENSE`.
