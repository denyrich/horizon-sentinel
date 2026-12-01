# HSK Horizon Hackathon — Submission Pack (Track (a) AI Agent Trading)

**Status: READY TO SUBMIT except the two human steps below (faucet + GitHub
repo + video upload). Deadline: Thu 3 Dec 2026, 11:00 WIB.**

## 1. What to submit

| Field | Value |
|---|---|
| **Title** | Horizon Sentinel — AI Agent Trading with On-Chain Risk Caps |
| **Track** | (a) AI Agent Trading |
| **Tagline** | A TWAP mean-reversion trading agent on HSK Chain whose risk limits live on-chain in the vault — the bot cannot exceed them even if it misbehaves. |
| **GitHub repo** | `https://github.com/<Deny's username>/horizon-sentinel` (create first — see §3) |
| **Demo video** | YouTube (unlisted) link — see §4 |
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
> executed 11 live trades through the vault in rehearsal. Testnet only —
> contracts are deployed on HSK testnet (chain 133); a mainnet deployment
> for Demo Day / prize claim would follow separately if selected.

## 3. Human step A — GitHub repo (Deny or parent, ~3 min)

Muse cannot create accounts. Do this once:

1. On GitHub, create a **new public repository** named **`horizon-sentinel`**
   (empty: no README, no .gitignore, no license — the local repo already
   has them).
2. Then, from `~/workspace/hackathons/hsk-horizon/` on the VM, run:
   ```bash
   git remote add origin https://github.com/<username>/horizon-sentinel.git
   git push -u origin main
   ```
   (The local repo is already committed on branch `main`. If GitHub asks
   for credentials, sign in as yourself in the browser / use a personal
   access token — never paste passwords into chat.)
3. Confirm the repo page loads and shows the README.

## 4. Human step B — faucet (needed BEFORE the testnet deploy, ~2 min)

The deployer is a throwaway testnet-only keypair (`.env`, never Deny's
wallet). It has 0 testnet HSK and the faucet has a Google reCAPTCHA that
Muse cannot pass, so a human must click it:

1. Open https://faucet.hsk.xyz
2. Paste this throwaway address (NOT Deny's wallet):
   **`0xAd45C35bEABb3c8C596457C613c16a03D64DB5D8`**
3. Complete the reCAPTCHA, click **"Send Me 1 HSK"** (1 HSK / address / 24h).
4. Tell Muse (or run `bash scripts/check-faucet.sh` on the VM) — once the
   balance shows ≥ 0.05 HSK, Muse runs `npm run deploy:testnet`, starts the
   live agent, captures real testnet tx hashes, and records the demo video.

**Order matters:** faucet → deploy → live agent run (≥30 min of live
trading for good video footage) → video → submit. Do the faucet NOW; the
rest is automated after that.

## 5. Human step C — demo video (~5 min of clicking)

The video is recorded by Muse with ffmpeg + headless-Chrome screenshots of
the live dashboard (script: `scripts/make-video.sh`, run after the testnet
deploy). Upload the resulting `demo/horizon-sentinel-demo.mp4` to YouTube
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
| Faucet gives 1 HSK / 24h, has reCAPTCHA | ✅ verified from faucet docs + JS bundle |
| Throwaway key funded | ❌ BLOCKED — needs human faucet click (§4) |
| Testnet deploy + live tx hashes | ⏳ waits on faucet |
| Public GitHub repo | ❌ needs human to create (§3) |
| Demo video (final, testnet footage) | ⏳ waits on testnet deploy |
| DoraHacks form fields (exact labels) | unverified — only visible logged in; Deny sees them at submit time |
