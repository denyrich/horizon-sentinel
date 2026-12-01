# HSK Horizon Hackathon — Phase 1 Research Notes
Researcher: HSK worker (subagent). Time: Tue 1 Dec 2026 ~23:55 WIB.
Deadline: Thu 3 Dec 2026 11:00 WIB (13:00 KST) — ~35h left.
Deny status: REGISTERED on DoraHacks himself via Google, 1 Dec ~23:54 WIB. (per MEMORY.md update)

## TRACK CHOICE: (a) AI Agent Trading — LOCKED

### Feasibility reasoning (35h window)
- Trading track is fully self-contained on public infra I verified live:
  testnet RPC works, official faucet exists, docs are live, chain is EVM
  (Foundry/Hardhat-style Solidity + Node.js agent + web P&L UI).
- No third-party API key, approval, or account needed. I can deploy my OWN
  constant-product AMM + TWAP oracle + risk-capped vault on HSK testnet and
  trade against it — fully verifiable on-chain, no dependence on thin/empty
  real HSKSwap testnet pools (a known issue: Flowverse notes "nobody else
  trades the test pools", they had to move prices with their own swaps).
- HSP track (b) is NOT feasible in 35h from this environment:
  * HSP docs https://hsp-hackathon.hashkeymerchant.com/docs — browser fetch FAILED
    (upstream fetch failure, 1 Dec); must not retry per runtime instruction.
  * HSP SDK link from aggregator (github.com/project-hsp/hsp) — 404, dead.
  * HashFans homepage loads but is JS-rendered; no HSP manual link visible in text.
  * No verified public HSP API base URL, auth flow, sandbox access, or
    Gateway endpoint. HSP flow also needs wallet signatures + likely a
    merchant/gateway account — unknown onboarding time.
  * Faking HSP usage without the real API would be caught by judges
    ("Use HSP for the payment track" is an explicit requirement).
- Competition note (trading track): a public competitor repo already exists
  ("Horizon Trader", dev.to + github.com/slowwwkiss/horizon-trader, ~27 Nov)
  doing AMM+TWAP+vault+Node agent on HSK testnet. Our entry must be ORIGINAL
  code — study its approach for feasibility only, do NOT copy. It does prove
  the path works: faucet 0.1 HSK was enough to deploy contracts, seed a pool
  (1000 mHSK / 2000 mUSDC), prime the oracle and fund the vault.
  Other visible trading-track projects: Flowverse/Flow, Avow, AgentSubs,
  VaultChain, Leash, Glassbox. Differentiation: on-chain hard risk caps
  (per-trade/day/hold limits enforced in the vault, not just the bot),
  TWAP-vs-pool mean-reversion signals, stop-loss, conversational P&L UI.

## VERIFIED FACTS (live checks 1 Dec 2026, ~16:50–16:56 UTC)

### Hackathon (official DoraHacks page, crawled 27 Nov 2026)
- Page: https://dorahacks.io/hackathon/hskchainseoul/detail
- Timeline: 20 Nov–5 Dec 2026. Registration + submission deadline:
  3 Dec 2026 13:00 KST (UTC+9) / 12:00 SGT = 11:00 WIB.
- Demo Day: 5 Dec 2026, Seoul (Spaceshare Gangnam Center, Jupiter Hall,
  499 Gangnam-daero — per allhackathons; venue TBA on official page).
  Pitch schedule announced 4 Dec. Winners announced 6 Dec.
- Prizes: 12,000 USDT total; 6,000 USDT per track;
  per track 1st $3,000 / 2nd $2,000 / 3rd $1,000. Paid within 14 working days.
- Submission: demo video + Git link. Entries must be original, built/rebuilt
  during the hackathon. Bonus points for officially recommended products.
- Demo selection prioritises in-person Seoul pitchers; selected overseas
  teams may present online (must attend assigned slot).
- Luma meetup: https://luma.com/oq14bltn (official page) — note a secondary
  source lists https://luma.com/mwn8lt3q; use the official-page one.
- Telegram: https://t.me/+OW7E-cnJGBI4YzNl (secondary sources only, unverified).
- Counts: 15 builds / 86 hackers as of 24 Nov 2026 (Threads screenshot by
  @busanhackerhouse). CURRENT count unverified — DoraHacks counts are
  JS-rendered, not present in fetched page text.

### MAINNET CONFLICT — RESOLVED (official page wins)
- Official page says BOTH:
  (1) "Winning teams must deploy their projects on HSK Chain mainnet to claim a prize."
  (2) "Teams selected for the demo must deploy their smart contracts to HSK Chain Mainnet."
- Secondary sources ("contracts must be deployed on mainnet; no mainnet =
  lose demo eligibility") are CONSISTENT with this, not contradictory.
- Consequence: a testnet-only entry CAN be submitted (video + Git) and judged,
  but CANNOT be selected for Demo Day nor claim a prize without a later
  mainnet deploy. That deploy needs real HSK for gas + Deny's explicit
  exact-cost approval. Per hard rules I will NOT deploy mainnet.
  Deny must be told this plainly before he counts on prize eligibility.

### HSK Chain network (verified live from this VM)
- Testnet: chain ID 133 (0x85) — VERIFIED via curl POST to
  https://testnet.hsk.xyz returning {"result":"0x85"} at 16:55 UTC 1 Dec.
  First attempt returned empty (transient/proxy flakiness) — retry worked.
- Mainnet: chain ID 177, RPC https://mainnet.hsk.xyz (docs/aggregators;
  NOT verified live from this VM — read-only check returned empty).
- Testnet explorer: https://testnet-explorer.hsk.xyz — curl returned 000
  (connection failed from this VM); treat as UNVERIFIED from here, but it is
  the documented explorer (viem config). Alt explorer:
  https://hashkeychain-testnet-explorer.alt.technology (documented, unverified live).
- Alt testnet RPC https://hashkeychain-testnet.alt.technology — returned empty
  from this VM; NOT verified, do not rely on it.
- OLD testnet (chain 230315, "testnet(discard)", RPC testnet.hashkeychain) —
  DO NOT USE; superseded by chain 133.
- Docs: https://docs.hskchain.net/ — HTTP 200 verified.
- Faucet docs: https://docs.hskchain.net/docs/Build-on-HashKey-Chain/Tools/Faucet
  (crawled 1 Dec 16:50 UTC). Official faucet: https://faucet.hsk.xyz
  (curl 301 = alive, redirects). Flow: connect wallet to HSK testnet, enter
  address, complete verification, receive test HSK. Rate limits apply.
  Faucet amount reported by a third party (dev.to): 0.1 HSK per drip — enough
  to deploy + seed + fund per the competitor's report. Thirdweb lists
  0.01 HSK/day — conflicting; actual drip TBD at claim time.
- Token contracts doc: https://docs.hskchain.net/docs/Build-on-HashKey-Chain/Token-Contracts
  (listed, not yet opened).

### HSKSwap (secondary sources — mainnet addresses, testnet TBD)
- Uniswap V3 fork. App: https://app.hskswap.com
- Mainnet (chain 177) addresses, from @hskswap/smart-order-router npm
  package as reported in a third-party repo's research notes (NOT directly
  verified by me — verify on-chain before any mainnet use; irrelevant for
  testnet build):
  Factory 0x972cA9D1662F5e029cD18327D29026532E84c742
  SwapRouter02 0x2c16f75b95Cf1390c328aB70e2CEE7f4b80bD8F3
  QuoterV2 0x603f70466fDdbE3F238220B9a74FFF419a2BbFDD
  NonfungiblePositionManager 0xDF0A9b833Db0E4CeEa103A4408f3B68e7FC0cad5
  WHSK 0xB210D2120d57b758EE163cFfb43e73728c471Cf1
- Subgraphs: mainnet https://graphnode.hashkeychain.net/subgraphs/name/hskswap
  testnet https://graphnode-testnet.hashkeychain.net/subgraphs/name/uniswap-v3/hsk-test
  (reported, not verified live).
- TESTNET HSKSwap contract addresses: NOT yet verified. Phase 2 step: extract
  from the npm package (@hskswap/smart-order-router) or query the testnet
  subgraph. If unavailable/illiquid, the own-AMM plan covers us.
- Supra push oracle on HSK testnet: 0x6Cd59830AAD978446e6cc7f6cc173aF7656Fb917
  (Supra docs; 6h frequency, 0.5% deviation — too slow for live trading, but
  usable as a reference price; our TWAP is the primary signal).

### HSP (track b) — UNVERIFIED / BLOCKED
- Docs URL (from HackathonRadar India page): https://hsp-hackathon.hashkeymerchant.com/docs
  — fetch FAILED (upstream), do not retry per runtime instruction.
- SDK (same source): https://github.com/project-hsp/hsp — 404 (dead link).
- HashFans: https://hashfans.io/ loads (JS-rendered; no HSP manual link in text).
  Official page says "The HSP user manual is in the top menu at HashFans".
- What HSP is (secondary): x402-compatible on-chain settlement for AI agents;
  Payment Mandates = spend authorisation; on-chain hashes become auditable
  credentials; HTTP-embeddable, multi-chain.
- No verified API base URL, auth, sandbox, or Gateway endpoint. BLOCKED.

## TOOLING AVAILABLE ON THIS VM (verified)
- node v24.22.1, npm 10.9.4, python3 3.12.3, git 2.43.0.
- forge NOT installed (Foundry). Phase 2: install foundryup OR use
  Hardhat via npm (no install needed beyond npm). Prefer Hardhat + ethers
  to avoid toolchain install risk; or install Foundry if time allows.
- Video tooling: NOT yet checked (ffmpeg / screen capture). Phase 2 check.

## BLOCKERS / DECISIONS NEEDED (for parent / Deny)
1. MAINNET GATE (strategic): testnet-only submission cannot reach Demo Day
   or claim a prize without a later mainnet deploy (real HSK gas, Deny's
   exact-cost approval). Deny must know this before submission. No action
   now; decision needed only if selected / before claiming.
2. TESTNET SIGNING: a "live testnet demo" needs testnet txs signed with SOME
   key. Hard rules say "NO signing" — read as no signing with Deny's wallet.
   Proposal: generate a fresh THROWAWAY dev keypair locally (testnet only,
   mode 600, never shared, funded only from the public faucet, zero real
   value). Needs parent's explicit OK; without it, the build can still be
   complete + runnable locally but with NO live on-chain deployment or video
   of live trades. FLAG: awaiting parent confirmation.
3. FAUCET CLAIM: needs a wallet address pasted into faucet.hsk.xyz + a
   verification step (likely captcha). If the throwaway keypair is approved,
   I can do the claim only if the faucet has no captcha / wallet-connect
   gate I can't pass — else Deny pastes the throwaway address himself (no
   wallet connection of his own needed, just the address). TBD at claim time.
4. GITHUB REPO: submission needs a public Git link. I must NOT create
   accounts for Deny. Deny (or parent) must create an empty public GitHub
   repo; I will prepare a ready-to-push local git repo + exact push commands.
5. DEMO VIDEO: tooling TBD in Phase 2 (ffmpeg/screen record). If recording
   is impossible from this VM, I will say exactly what is missing rather
   than fake it. Likely plan: scripted capture of the live UI + terminal
   trades, narrated.
6. DoraHacks SUBMISSION FORM fields (exact per-field requirements) are only
   visible logged-in; Deny will see them. I will prepare title, description,
   track, Git URL, video URL, contract addresses + a click-by-click guide.

## SUBMISSION CHECKLIST (for Deny, at submission time — details in Phase 2)
- [ ] Deny registered on DoraHacks (DONE 1 Dec ~23:54 WIB, Google account)
- [ ] Public GitHub repo with our code + README (Deny creates repo; push cmds provided)
- [ ] Demo video uploaded (YouTube unlisted link or DoraHacks upload — confirm in form)
- [ ] DoraHacks project page: title, description, track = AI Agent Trading,
      Git URL, video URL, contract addresses (testnet), team = Deny
- [ ] Submit before Thu 3 Dec 11:00 WIB (system auto-closes; late = rejected)
- [ ] NOTE: mainnet deploy NOT done (testnet only) — Demo Day / prize claim
      would need a later Deny-approved mainnet deploy.

## PHASE 2 BUILD PLAN (AI Agent Trading, ~35h budget)
1. Contracts (Solidity, Hardhat): MockHSK + MockUSDC (mintable test tokens),
   constant-product AMM pool (HSK/USDC) with TWAP oracle, Vault holding funds
   with on-chain hard caps (max per-trade, max per-day, max hold, stop-loss
   level) + emergency pause. Unit tests (ethers/hardhat test).
2. Agent (Node.js + ethers): polls pool price + TWAP, multi-factor signal
   (pool-vs-TWAP deviation = mean reversion; momentum filter; volatility
   guard), sizes trades within vault caps, executes swaps via vault,
   enforces stop-loss + daily loss limit, logs every decision + P&L.
3. UI (static web page + small API server): live positions, P&L chart,
   trade history, risk controls (position size, frequency, risk appetite,
   target assets — per track spec), conversational panel (rule-based
   commands: "show P&L", "pause trading", "set max trade X").
4. Deploy to HSK testnet (throwaway dev key, faucet HSK), seed pool,
   prime TWAP, fund vault, run agent live, capture real tx hashes.
5. Demo video (2–4 min): problem → architecture → live UI + on-chain
   txs on explorer → risk controls demo → how to run.
6. README + submission pack (title/description/submission text + Deny's
   click guide) in ~/workspace/hackathons/hsk-horizon/.
