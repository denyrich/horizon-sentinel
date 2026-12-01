# HSK Phase 2 — Build Status (worker log)

**Updated:** Tue 1 Dec 2026 ~18:30 UTC (Wed 2 Dec ~01:30 WIB). Deadline Thu 3 Dec 11:00 WIB.

## DONE ✅ — DEPLOYED + LIVE-TRADED ON TESTNET
- **Balance re-verified live before deploy:** 0.1 HSK at
  `0xAd45C35bEABb3c8C596457C613c16a03D64DB5D8` (`0x16345785d8a0000`).
  Faucet page claims 1 HSK but only **0.1 HSK landed** (0.1 per claim).
  Deploy + all demo moves cost ~0.0112 HSK; **0.0888 HSK remains**.
- **Deploy 1 Dec 17:38 UTC** (`npm run deploy:testnet`, exit 0):
  mHSK `0x41425d6dF7D296677a301B76B3bEF2Cd953E4436`,
  mUSDC `0x8B70b8381a0B4dcfd4C9509aE181d693f2E2529D`,
  HorizonPool `0xE689D0D7d09710Da13503436d56dAF8059DC524b`,
  HorizonVault `0xC46304EfF02F64FE309F8948a72E970EdE85aA66`.
  Pool seeded 1000/2000 (seed tx `0x4ab6b666…be8b4`), vault funded 500 mUSDC
  (fund tx `0x5ecfc565…e6e9`). `deployments/testnet.json` written (addresses only).
- **Live agent run 1 Dec ~17:39–18:24 UTC (~45 min wall-clock, 14 trades):**
  first run 17:39:41–17:52:02, then agent+server were killed ~17:52 by an
  external process kill (VM/process reaping suspected — both node processes
  died together; no error in either log). Restarted 17:52:50 via
  `scripts/run-live.sh` (state.json preserved: 7 trades, position intact),
  ran a further 30 min continuous to 18:22:59, video rendered 18:24.
  Two full mean-reversion round-trips on our own pool (dump/pump/dump/pump
  via new `scripts/testnet-move.js` — local-move.js used a hardcoded
  Hardhat key and cannot run on testnet):
  7 buys × 10 mUSDC + 7 sells, all through the vault, daily volume
  151.07 / 200 mUSDC. Full log: `agent/logs/trades.jsonl` (14 tx hashes),
  123 decision ticks in `agent/logs/decisions.jsonl`.
- **Final verified on-chain state:** vault value **514.72 mUSDC** (day-open
  500 → **+14.72, +2.94%**), holding 2.1801 mHSK + 510.1842 mUSDC, spot
  2.0812 vs TWAP 2.0812 (dev 0 bps — mean-reverted as designed).
- **Final video:** `demo/horizon-sentinel-demo.mp4` (128s scenes / 136s file,
  11 scenes, 1.1 MB), rendered 1 Dec 18:24 UTC from LIVE testnet footage
  (dashboard screenshots show spot 2.0812, vault 514.72, P&L +14.72,
  14 trades; trades card lists the live tx hashes). Frame-checked.
  The old `demo/horizon-sentinel-demo-DRAFT.mp4` (local rehearsal) is NOT
  the submission video. Video is git-ignored (demo/*.mp4) — file on disk
  is the deliverable for the YouTube Unlisted upload.
- **README + SUBMISSION.md updated** with deployed addresses, live trade
  evidence, video path; mainnet-gate statement KEPT in both (§7 in
  SUBMISSION.md, README header + hackathon section): testnet entry can be
  submitted/judged but cannot be demo-selected or claim a prize without a
  later mainnet deploy (real HSK gas, Deny's exact-cost approval first).
- Agent + dashboard STOPPED cleanly after the run (18:24–18:26 UTC).
  Throwaway `.env` key never printed/committed (git-ignored, mode 600).

## STILL BLOCKED — needs a human (in priority order)
1. **GitHub repo:** create empty PUBLIC repo `horizon-sentinel`, then
   `git remote add origin … && git push -u origin main` (see SUBMISSION.md §3).
   Local repo has the deploy commit ready; NOT pushed (repo doesn't exist).
2. **Demo video upload:** upload `demo/horizon-sentinel-demo.mp4` to YouTube
   as Unlisted, paste URL in the DoraHacks form (SUBMISSION.md §5).
3. **DoraHacks submit** (Deny's account) before Thu 3 Dec 11:00 WIB —
   click-by-click guide in SUBMISSION.md §6.

## KEY FACTS (verified live)
- Testnet RPC https://testnet.hsk.xyz: chain 133, gas ~1 gwei.
  Explorer testnet-explorer.hsk.xyz had DNS issues on 1 Dec — verify via RPC.
- TWAP warm-up: observations are added max 1/min and only on pool txs, so
  the TWAP is spot (=dev 0) for ~5 min after deploy; a tiny warm-up swap
  is needed to get observationCount ≥ 2 (agent holds until then).
- Agent log quirk (cosmetic): on cooldown-hold ticks the console line prints
  the signal reason while decisions.jsonl records the true "cooling down"
  reason — the on-chain behaviour is correct.
- No mainnet deploy (per task rules). No Deny wallets touched.
