// Horizon Sentinel — the trading agent.
//
// Strategy (mean reversion against the pool's on-chain TWAP):
//   * Every poll it reads the pool spot price and the TWAP from HorizonPool.
//   * If spot is BELOW the TWAP by more than the threshold, HSK looks cheap
//     vs its recent average -> BUY (expect reversion up).
//   * If spot is ABOVE the TWAP by more than the threshold, HSK looks rich
//     -> SELL (expect reversion down).
//   * Filters: momentum (don't fight a strong move against the trade),
//     volatility guard (skip ticks with an implausible jump), stop-loss vs
//     average entry, daily loss limit, and — decisively — the vault's
//     ON-CHAIN caps (per-trade / daily volume / max position), which the
//     agent reads live and can never exceed even if its own logic is wrong.
// Every decision (trade or skip, with reasons) is logged to
// agent/logs/decisions.jsonl; every executed trade to agent/logs/trades.jsonl;
// the live snapshot the UI reads is agent/state.json.
//
// Runs with the THROWAWAY testnet dev key in .env — never Deny's wallet.
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const baseConfig = require("./config");

const ROOT = path.join(__dirname, "..");
const DEPLOY_PATH = path.join(ROOT, "deployments", "testnet.json");
const STATE_PATH = path.join(__dirname, "state.json");
const CONTROL_PATH = path.join(__dirname, "control.json");
const LOG_DIR = path.join(__dirname, "logs");

const POOL_ABI = [
  "function getSpotPrice() view returns (uint256)",
  "function getTWAP(uint256 secondsAgo) view returns (uint256)",
  "function quote(uint256 amountIn, address tokenIn) view returns (uint256)",
  "function observationCount() view returns (uint256)",
];
const VAULT_ABI = [
  "function buy(uint256 amountUSDCIn, uint256 minHSKOut) returns (uint256)",
  "function sell(uint256 amountHSKIn, uint256 minUSDCOut) returns (uint256)",
  "function valueUSDC() view returns (uint256)",
  "function positionHSK() view returns (uint256)",
  "function positionUSDC() view returns (uint256)",
  "function dailyVolumeUSDC() view returns (uint256)",
  "function maxTradeUSDC() view returns (uint256)",
  "function maxDailyVolumeUSDC() view returns (uint256)",
  "function maxPositionHSK() view returns (uint256)",
  "function dailyLossLimitBps() view returns (uint256)",
  "function totalTrades() view returns (uint256)",
  "function paused() view returns (bool)",
  "function dayOpenValueUSDC() view returns (uint256)",
];
const ERC20_ABI = ["function balanceOf(address) view returns (uint256)"];

const fmt = (x, dp = 4) => Number(ethers.formatEther(x)).toFixed(dp);
const nowIso = () => new Date().toISOString();

function loadControl() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(CONTROL_PATH, "utf8")); } catch { /* defaults */ }
  return { ...baseConfig, ...c };
}

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_PATH, "utf8")); } catch {
    return { priceHistory: [], entryPrice: null, entryAmountHSK: "0", dayOpenValue: null, day: null, lastTradeAt: 0, trades: 0 };
  }
}

function saveState(s) { fs.writeFileSync(STATE_PATH, JSON.stringify(s, null, 2)); }

function logDecision(d) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.appendFileSync(path.join(LOG_DIR, "decisions.jsonl"), JSON.stringify({ ts: nowIso(), ...d }) + "\n");
}
function logTrade(t) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.appendFileSync(path.join(LOG_DIR, "trades.jsonl"), JSON.stringify({ ts: nowIso(), ...t }) + "\n");
}

async function main() {
  if (!fs.existsSync(DEPLOY_PATH)) {
    console.error("No deployments/testnet.json — deploy first: npm run deploy:testnet");
    process.exit(1);
  }
  if (!process.env.PRIVATE_KEY) {
    console.error("No PRIVATE_KEY in .env (throwaway testnet dev key).");
    process.exit(1);
  }
  const dep = JSON.parse(fs.readFileSync(DEPLOY_PATH, "utf8"));
  const provider = new ethers.JsonRpcProvider(dep.rpc || baseConfig.rpc);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const pool = new ethers.Contract(dep.contracts.HorizonPool, POOL_ABI, provider);
  const vault = new ethers.Contract(dep.contracts.HorizonVault, VAULT_ABI, wallet);
  const vaultRead = new ethers.Contract(dep.contracts.HorizonVault, VAULT_ABI, provider);
  const mHSK = dep.contracts.mHSK;
  const mUSDC = dep.contracts.mUSDC;

  console.log(`Horizon Sentinel agent live — wallet ${wallet.address}`);
  console.log(`Pool ${dep.contracts.HorizonPool} | Vault ${dep.contracts.HorizonVault}`);

  const state = loadState();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const cfg = loadControl();
    const tick = { ts: nowIso() };
    try {
      const [spot, twap, obsCount, value, posHSK, posUSDC, dailyVol, maxTrade, maxDailyVol, maxPos, lossLimitBps, totalTrades, paused] =
        await Promise.all([
          pool.getSpotPrice(), pool.getTWAP(cfg.twapWindowSeconds), pool.observationCount(),
          vaultRead.valueUSDC(), vaultRead.positionHSK(), vaultRead.positionUSDC(),
          vaultRead.dailyVolumeUSDC(), vaultRead.maxTradeUSDC(), vaultRead.maxDailyVolumeUSDC(),
          vaultRead.maxPositionHSK(), vaultRead.dailyLossLimitBps(), vaultRead.totalTrades(), vaultRead.paused(),
        ]);
      const spotN = Number(ethers.formatEther(spot));
      const twapN = Number(ethers.formatEther(twap));
      const deviationBps = Math.round(((spotN - twapN) / twapN) * 10000);
      const valueN = Number(ethers.formatEther(value));

      // Day rollover for the agent-side daily-loss tracker.
      const today = new Date().toISOString().slice(0, 10);
      if (state.day !== today) { state.day = today; state.dayOpenValue = valueN; state.dailyLossTripped = false; }

      // Price history (keep last 200 ticks) for momentum / volatility / chart.
      state.priceHistory.push({ ts: tick.ts, spot: spotN, twap: twapN });
      if (state.priceHistory.length > 200) state.priceHistory.shift();
      const hist = state.priceHistory;
      const prev = hist.length > 1 ? hist[hist.length - 2].spot : null;
      const momentumBps = prev ? Math.round(((spotN - prev) / prev) * 10000) : 0;

      Object.assign(tick, {
        spot: spotN, twap: twapN, deviationBps, momentumBps, obsCount: Number(obsCount),
        valueUSDC: valueN, posHSK: fmt(posHSK), posUSDC: fmt(posUSDC),
        dailyVolumeUSDC: fmt(dailyVol), maxTradeUSDC: fmt(maxTrade),
        maxDailyVolumeUSDC: fmt(maxDailyVol), maxPositionHSK: fmt(maxPos),
        totalTrades: Number(totalTrades), paused, riskAppetite: cfg.riskAppetite,
      });

      let action = "hold";
      let reason = "";
      const decide = (a, r) => { action = a; reason = r; };

      if (cfg.paused || paused) {
        decide("hold", cfg.paused ? "paused by operator (control.json)" : "vault paused on-chain");
      } else if (Number(obsCount) < 2) {
        decide("hold", "TWAP warming up — not enough observations yet");
      } else if (state.dailyLossTripped) {
        decide("hold", "daily loss limit tripped — stopped for today");
      } else if (Math.abs(momentumBps) > cfg.maxSpotJumpBps) {
        decide("hold", `volatility guard: spot jumped ${momentumBps} bps in one poll`);
      } else if (state.dayOpenValue && valueN < state.dayOpenValue * (1 - Number(lossLimitBps) / 10000)) {
        state.dailyLossTripped = true;
        decide("hold", "daily loss limit hit — stopping for today");
      } else if (state.entryPrice && posHSK > 0n && spotN < state.entryPrice * (1 - cfg.stopLossBps / 10000)) {
        decide("sell-all", `stop-loss: spot ${spotN.toFixed(4)} < entry ${state.entryPrice.toFixed(4)} x ${1 - cfg.stopLossBps / 10000}`);
      } else if (deviationBps <= -cfg.deviationThresholdBps) {
        if (momentumBps < -cfg.momentumGuardBps) {
          decide("hold", `buy signal but momentum guard: price still falling ${momentumBps} bps`);
        } else {
          decide("buy", `spot ${deviationBps} bps below TWAP — HSK cheap vs recent average`);
        }
      } else if (deviationBps >= cfg.deviationThresholdBps) {
        if (posHSK === 0n) {
          decide("hold", `sell signal but no HSK position to sell (deviation +${deviationBps} bps)`);
        } else if (momentumBps > cfg.momentumGuardBps) {
          decide("hold", `sell signal but momentum guard: price still rising ${momentumBps} bps`);
        } else {
          decide("sell", `spot +${deviationBps} bps above TWAP — HSK rich vs recent average`);
        }
      } else {
        decide("hold", `deviation ${deviationBps} bps inside ±${cfg.deviationThresholdBps} bps threshold`);
      }

      tick.action = action; tick.reason = reason;

      // --- sizing (within vault caps, read live) ---
      const riskMult = cfg.riskMultipliers[cfg.riskAppetite] || 1;
      const remainingDaily = Number(ethers.formatEther(maxDailyVol)) - Number(ethers.formatEther(dailyVol));
      let sizeUSDC = Math.min(cfg.baseTradeUSDC * riskMult, Number(ethers.formatEther(maxTrade)), remainingDaily);

      if ((action === "buy" || action === "sell" || action === "sell-all") && Date.now() - (state.lastTradeAt || 0) < cfg.minSecondsBetweenTrades * 1000) {
        tick.action = "hold"; tick.reason = `cooling down — last trade < ${cfg.minSecondsBetweenTrades}s ago`;
      } else if (action === "buy") {
        if (sizeUSDC <= 0.5) { tick.action = "hold"; tick.reason = "no daily volume headroom left under the vault cap"; }
        else {
          const amountIn = ethers.parseEther(sizeUSDC.toFixed(6));
          const quoteOut = await pool.quote(amountIn, mUSDC);
          const minOut = (quoteOut * BigInt(10000 - cfg.slippageBps)) / 10000n;
          console.log(`[${tick.ts}] BUY ${sizeUSDC.toFixed(2)} mUSDC -> ~${fmt(quoteOut)} mHSK | ${reason}`);
          try {
            const tx = await vault.buy(amountIn, minOut);
            const rc = await tx.wait();
            const hskOut = quoteOut; // actual out is in the Trade event; quote is a close estimate
            state.lastTradeAt = Date.now();
            state.trades += 1;
            // Update average entry price.
            const prevHSK = Number(state.entryAmountHSK || "0");
            const newHSK = Number(fmt(posHSK)) + Number(fmt(hskOut));
            state.entryPrice = prevHSK > 0 && state.entryPrice
              ? (state.entryPrice * prevHSK + spotN * Number(fmt(hskOut))) / newHSK
              : spotN;
            state.entryAmountHSK = String(newHSK);
            tick.txHash = tx.hash; tick.executed = "buy"; tick.sizeUSDC = sizeUSDC;
            logTrade({ action: "buy", sizeUSDC, spot: spotN, twap: twapN, txHash: tx.hash, block: rc.blockNumber, reason });
          } catch (e) {
            tick.action = "hold"; tick.error = `buy reverted: ${e.shortMessage || e.message}`;
            console.log(`[${tick.ts}] BUY FAILED: ${tick.error}`);
          }
        }
      } else if (action === "sell" || action === "sell-all") {
        const sellAll = action === "sell-all";
        // Sell half the position on a signal, all of it on stop-loss.
        const amountHSK = sellAll ? posHSK : posHSK / 2n;
        if (amountHSK === 0n) { tick.action = "hold"; tick.reason = "nothing to sell"; }
        else {
          const usdcValue = (amountHSK * spot) / ethers.parseEther("1");
          const quoteOut = await pool.quote(amountHSK, mHSK);
          const minOut = (quoteOut * BigInt(10000 - cfg.slippageBps)) / 10000n;
          console.log(`[${tick.ts}] SELL ${fmt(amountHSK)} mHSK -> ~${fmt(quoteOut)} mUSDC | ${reason}`);
          try {
            const tx = await vault.sell(amountHSK, minOut);
            const rc = await tx.wait();
            state.lastTradeAt = Date.now();
            state.trades += 1;
            if (sellAll) { state.entryPrice = null; state.entryAmountHSK = "0"; }
            else state.entryAmountHSK = String(Number(state.entryAmountHSK || "0") - Number(fmt(amountHSK)));
            tick.txHash = tx.hash; tick.executed = "sell"; tick.sizeHSK = fmt(amountHSK);
            logTrade({ action: sellAll ? "sell-all (stop-loss)" : "sell", sizeHSK: fmt(amountHSK), usdcValue: fmt(usdcValue), spot: spotN, twap: twapN, txHash: tx.hash, block: rc.blockNumber, reason });
          } catch (e) {
            tick.action = "hold"; tick.error = `sell reverted: ${e.shortMessage || e.message}`;
            console.log(`[${tick.ts}] SELL FAILED: ${tick.error}`);
          }
        }
      }

      tick.pnlUSDC = state.dayOpenValue != null ? +(valueN - state.dayOpenValue).toFixed(4) : 0;
      tick.entryPrice = state.entryPrice;
      tick.dayOpenValue = state.dayOpenValue;
      state.lastTick = tick;
      saveState(state);
      logDecision(tick);
      console.log(`[${tick.ts}] spot ${spotN.toFixed(4)} | TWAP ${twapN.toFixed(4)} | dev ${deviationBps} bps | ${tick.action} — ${reason}`);
    } catch (e) {
      console.error(`[${tick.ts}] tick error:`, e.shortMessage || e.message);
      logDecision({ ...tick, action: "error", reason: e.shortMessage || e.message });
    }
    await sleep(loadControl().pollSeconds * 1000);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
