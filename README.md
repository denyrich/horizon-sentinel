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
| mHSK (Mock HSK) | `0x41425d6dF7D296677a301B76B3bEF2Cd953E4436` |
| mUSDC (Mock USDC) | `0x8B70b8381a0B4dcfd4C9509aE181d693f2E2529D` |
| HorizonPool (AMM + TWAP) | `0xE689D0D7d09710Da13503436d56dAF8059DC524b` |
| HorizonVault (funds + caps) | `0xC46304EfF02F64FE309F8948a72E970EdE85aA66` |

Deployed 1 Dec 2026 ~17:38 UTC by `0xAd45C35bEABb3c8C596457C613c16a03D64DB5D8`
(throwaway testnet key; deploy cost ~0.008 HSK of a 0.1 HSK faucet drip).
Pool seeded 1,000 mHSK / 2,000 mUSDC (spot 2.00 USDC/HSK); vault funded
with 500 mUSDC. Seed tx `0x4ab6b6660a4992f80a4094df0a9217231c6c71260b8c40490b1e58baf9cbe8b4`,
vault fund tx `0x5ecfc565255b76e70a40343db48cfb6da19fd39ea18720ecd83b63676023a6e9`.
Explorer: https://testnet-explorer.hsk.xyz (note: the explorer had DNS
issues on 1 Dec — verify via the testnet RPC https://testnet.hsk.xyz,
chain 133, if the explorer is unreachable).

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

## Verified LIVE on HSK testnet (1 Dec 2026, ~17:39–18:23 UTC)

The agent ran live against the deployed contracts for 30+ minutes and
executed **14 real on-chain trades through the vault** (7 buys × 10 mUSDC,
7 sells), all within the on-chain caps (daily volume 151.07 / 200 mUSDC).
Two full mean-reversion round-trips, driven by external price moves on
our own pool (a dump, then a pump, then a second dump/pump — the agent
itself only trades on its TWAP signal):

| Cycle | What happened | Agent response |
|---|---|---|
| 1 — dump | Spot 2.03 → 1.62 (−20%, tx `0xb48c9cf2…1f6424`) | 4 buys @ ~1.62–1.67 (txs `0x5c267f62…`, `0x63f31ffe…`, `0xc00dfc92…`, `0x5f90e269…`) |
| 1 — pump | Spot 1.69 → 2.18 (+29%, tx `0x9751f342…41fd0e`) | 3 sells, halving the position each time (`0xdaf97b15…`, `0x44eef8b4…`, `0x264f14c6…`) + 1 sell after restart (`0x9f071b3d…`) |
| 2 — dump | Spot 2.08 → 1.85 (−11%, tx `0xdc2d78ec…478289`) | 3 buys @ ~1.85–1.89 (`0xbfe2d73e…`, `0x3966d38c…`, `0x7f369235…`) |
| 2 — pump | Spot 1.89 → 2.15 (+14%, tx `0x044a4b0f…48520a3`) | 3 sells (`0xcce0e7c2…`, `0xc745f3f7…`, `0x6f77eb24…`) |

Final verified state (read on-chain, 1 Dec ~18:02 UTC): vault value
**514.72 mUSDC** vs 500 day-open (**+14.72 mUSDC, +2.94%**), holding
2.18 mHSK + 510.18 mUSDC, spot 2.08 vs TWAP 2.09 (deviation back inside
the ±1.5% threshold — the market mean-reverted as designed). Full trade
log: `agent/logs/trades.jsonl` (14 trades, every tx hash + block).
Demo video: `demo/horizon-sentinel-demo.mp4` (rendered from the live
testnet run, not the rehearsal draft).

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
