# HSK Horizon Hackathon — Submission Pack (Track (a) AI Agent Trading)

**Status: READY TO SUBMIT except the two human steps below (GitHub
repo + video upload). Deployed + live-traded on testnet 1 Dec 2026.
Deadline: Thu 3 Dec 2026, 11:00 WIB.**

## 1. What to submit

| Field | Value |
|---|---|
| **Title** | Horizon Sentinel — AI Agent Trading with On-Chain Risk Caps |
| **Track** | (a) AI Agent Trading |
| **Tagline** | A TWAP mean-reversion trading agent on HSK Chain whose risk limits live on-chain in the vault — the bot cannot exceed them even if it misbehaves. |
| **GitHub repo** | `https://github.com/denyrich/horizon-sentinel` (create first — see §3) |
| **Demo video** | YouTube (unlisted): https://youtu.be/AZoXbmq1OLc (uploaded 3 Dec 2026) |
| **Team** | Deny Pratama Putra (registered on DoraHacks via Google, 1 Dec 2026) |

## 2. Description (paste into the DoraHacks description field)

> Horizon Sentinel is an autonomous AI trading agent on HSK Chain testnet.
> It trades HSK/USDC against its own constant-product AMM, reading the
> pool's on-chain TWAP (time-weighted average price) as a mean-reversion
> signal: it buys when the spot price falls more than 1.5% below the TWAP
> and sells when it rises more than 1.5% above it, with momentum and
> volatility filters, a 5% stop-loss and a 10% daily loss limit.
>
> The key idea: the risk limits are enforced **on-chain in the HorizonVault
> contract** (max 50 mUSDC per trade, max 200 mUSDC daily volume, max 500
> mHSK position, 10% daily loss brake, owner pause) — not just in the bot's
> code. Even a buggy or compromised agent cannot exceed them, because the
> vault reverts.
>
> A live dashboard shows spot vs TWAP, vault value, P&L, positions and
> trade history with explorer links, plus risk controls (risk appetite,
> trade size, threshold, stop-loss, pause) and a conversational panel
> ("show P&L", "why did you last trade?", "pause trading").
>
> Built during the hackathon with original code (Solidity + Hardhat,
> Node.js + ethers). Verified end-to-end: 9/9 unit tests pass and the agent
> executed **14 live trades on HSK testnet through the vault** (7 buys,
> 7 sells, two full mean-reversion round-trips), ending +14.72 mUSDC
> (+2.94%) on a 500 mUSDC vault with the deviation back inside the ±1.5%
> threshold. Live contracts (chain 133): mHSK
> `0x41425d6dF7D296677a301B76B3bEF2Cd953E4436`, mUSDC
> `0x8B70b8381a0B4dcfd4C9509aE181d693f2E2529D`, HorizonPool
> `0xE689D0D7d09710Da13503436d56dAF8059DC524b`, HorizonVault
> `0xC46304EfF02F64FE309F8948a72E970EdE85aA66` — every trade tx hash is
> in the repo (`agent/logs/trades.jsonl`). Testnet only —
> contracts are deployed on HSK testnet (chain 133); a mainnet deployment
> for Demo Day / prize claim would follow separately if selected.

## 3. Human step A — GitHub repo (Deny or parent, ~3 min)

Muse cannot create accounts. Do this once:

1. On GitHub, create a **new public repository** named **`horizon-sentinel`**
   (empty: no README, no .gitignore, no license — the local repo already
   has them).
2. Then, from `~/workspace/hackathons/hsk-horizon/` on the VM, run:
   ```bash
   git remote add origin https://github.com/denyrich/horizon-sentinel.git
   git push -u origin main
   ```
   (The local repo is already committed on branch `main`. If GitHub asks
   for credentials, sign in as yourself in the browser / use a personal
   access token — never paste passwords into chat.)
3. Confirm the repo page loads and shows the README.

## 4. Human step B — faucet ✅ DONE 1 Dec 2026 (~17:30 UTC)

The deployer is a throwaway testnet-only keypair (`.env`, never Deny's
wallet). **Funded: the faucet dispensed 0.1 HSK, not the 1 HSK its page
claims** (verified on-chain: `0x16345785d8a0000` = 0.1 HSK at
`0xAd45C35bEABb3c8C596457C613c16a03D64DB5D8`). That was plenty — the
whole deploy + seeding + demo moves cost ~0.011 HSK; 0.0888 HSK remains.
No further faucet action is needed. (If a future re-deploy is ever
needed: https://faucet.hsk.xyz, paste the throwaway address, complete
the reCAPTCHA, click "Send Me 1 HSK" — expect 0.1 HSK per claim.)

## 5. Human step C — demo video (~5 min of clicking)

The video is recorded by Muse with ffmpeg + headless-Chrome screenshots of
the live dashboard (script: `scripts/make-video.py`, run after the testnet
deploy). **DONE 1 Dec 2026 18:24 UTC:** the FINAL video
`demo/horizon-sentinel-demo.mp4` was rendered from the live testnet run
(14 real trades, live dashboard screenshots — NOT the rehearsal draft).
Upload the resulting `demo/horizon-sentinel-demo.mp4` to YouTube
as **Unlisted**, copy its URL into the DoraHacks video field. If YouTube
upload is blocked, use the DoraHacks video-upload option in the form
instead (check what the form offers when you open it).

## 6. Deny's click-by-click submission (DoraHacks)

1. Open https://dorahacks.io/hackathon/hskchainseoul/detail and sign in
   with the same Google account used to register (1 Dec).
2. Find the hackathon and click **Submit / Submit project** (or open your
   existing project draft).
3. Fill in: title (§1), description (§2), track = **AI Agent Trading**.
4. Paste the GitHub URL (`https://github.com/<username>/horizon-sentinel`)
   and the YouTube demo-video URL.
5. Add the testnet contract addresses from `deployments/testnet.json`
   (mHSK, mUSDC, HorizonPool, HorizonVault) in the description or the
   links field, so judges can verify on the explorer.
6. Submit **before Thu 3 Dec 2026, 11:00 WIB**. The system auto-closes;
   late submissions are rejected.

## 7. ⚠️ Mainnet — read this before counting on a prize

The official rules say winning teams must deploy on HSK mainnet to claim
a prize, and demo-selected teams must deploy contracts to mainnet. **This
entry is testnet-only and can be submitted and judged, but cannot be
demo-selected or claim a prize without a later mainnet deploy.** That deploy
needs real HSK for gas and Deny's explicit exact-cost approval — it is NOT
part of this submission. If the team is selected / wins, that is the next
decision, not a surprise.

## 8. What is verified vs assumed

| Item | Status |
|---|---|
| Contracts compile + 9/9 tests pass | ✅ verified 1 Dec (local Hardhat) |
| Full agent loop (buy/sell/stop/pause/caps) | ✅ verified in local rehearsal, 11 on-chain trades |
| Dashboard renders + chat + controls | ✅ verified via headless-Chrome screenshot |
| HSK testnet RPC live (chain 133, ~1 gwei) | ✅ verified live 1 Dec |
| Faucet gives 0.1 HSK per claim (page claims 1 HSK — only 0.1 landed), has reCAPTCHA | ✅ verified live 1 Dec — human faucet click DONE, 0.1 HSK received |
| Throwaway key funded | ✅ 0.1 HSK at deploy; 0.0888 HSK left after deploy + demo moves |
| Testnet deploy + live tx hashes | ✅ deployed 1 Dec 17:38 UTC — mHSK `0x41425d…4436`, mUSDC `0x8B70b8…2529D`, Pool `0xE689D0…524b`, Vault `0xC46304…aA66`; 14 live trades, all tx hashes in `agent/logs/trades.jsonl` |
| Live agent run ≥30 min on testnet | ✅ 1 Dec ~17:39–18:23 UTC (restart ~17:52 after a VM/process kill; state preserved, run resumed) — 14 trades, vault +14.72 mUSDC (+2.94%) |
| Public GitHub repo | ❌ needs human to create (§3) |
| Demo video (final, testnet footage) | ✅ `demo/horizon-sentinel-demo.mp4` rendered 1 Dec ~18:25 UTC from live testnet footage — needs YouTube Unlisted upload (§5) |
| DoraHacks form fields (exact labels) | unverified — only visible logged in; Deny sees them at submit time |
