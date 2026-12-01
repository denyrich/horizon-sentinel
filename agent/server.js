// Horizon Sentinel — dashboard server (read-only on-chain reads + control).
// Serves ui/ and a small JSON API the dashboard polls. Control writes only
// agent/control.json (risk settings / pause) — it never signs anything and
// never touches a wallet key.
const fs = require("fs");
const path = require("path");
const express = require("express");
const { ethers } = require("ethers");

const ROOT = path.join(__dirname, "..");
const app = express();
app.use(express.json());
app.use(express.static(path.join(ROOT, "ui")));

const STATE_PATH = path.join(__dirname, "state.json");
const CONTROL_PATH = path.join(__dirname, "control.json");
const LOG_DIR = path.join(__dirname, "logs");
const DEPLOY_PATH = path.join(ROOT, "deployments", "testnet.json");

const POOL_ABI = [
  "function getSpotPrice() view returns (uint256)",
  "function getTWAP(uint256 secondsAgo) view returns (uint256)",
  "function observationCount() view returns (uint256)",
];
const VAULT_ABI = [
  "function valueUSDC() view returns (uint256)",
  "function positionHSK() view returns (uint256)",
  "function positionUSDC() view returns (uint256)",
  "function dailyVolumeUSDC() view returns (uint256)",
  "function maxTradeUSDC() view returns (uint256)",
  "function maxDailyVolumeUSDC() view returns (uint256)",
  "function maxPositionHSK() view returns (uint256)",
  "function totalTrades() view returns (uint256)",
  "function paused() view returns (bool)",
];

function readJson(p, fallback) { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fallback; } }
function tailLines(p, n) {
  try {
    const lines = fs.readFileSync(p, "utf8").trim().split("\n").filter(Boolean);
    return lines.slice(-n).map((l) => JSON.parse(l)).reverse();
  } catch { return []; }
}

app.get("/api/state", async (req, res) => {
  const state = readJson(STATE_PATH, { priceHistory: [], lastTick: null });
  const control = readJson(CONTROL_PATH, {});
  const dep = readJson(DEPLOY_PATH, null);
  let chain = null;
  if (dep) {
    try {
      const provider = new ethers.JsonRpcProvider(dep.rpc);
      const pool = new ethers.Contract(dep.contracts.HorizonPool, POOL_ABI, provider);
      const vault = new ethers.Contract(dep.contracts.HorizonVault, VAULT_ABI, provider);
      const [spot, twap, obs, value, posHSK, posUSDC, dailyVol, maxTrade, maxDaily, maxPos, totalTrades, paused] =
        await Promise.all([pool.getSpotPrice(), pool.getTWAP(300), pool.observationCount(),
          vault.valueUSDC(), vault.positionHSK(), vault.positionUSDC(), vault.dailyVolumeUSDC(),
          vault.maxTradeUSDC(), vault.maxDailyVolumeUSDC(), vault.maxPositionHSK(),
          vault.totalTrades(), vault.paused()]);
      chain = {
        spot: ethers.formatEther(spot), twap: ethers.formatEther(twap), observations: Number(obs),
        valueUSDC: ethers.formatEther(value), posHSK: ethers.formatEther(posHSK),
        posUSDC: ethers.formatEther(posUSDC), dailyVolumeUSDC: ethers.formatEther(dailyVol),
        maxTradeUSDC: ethers.formatEther(maxTrade), maxDailyVolumeUSDC: ethers.formatEther(maxDaily),
        maxPositionHSK: ethers.formatEther(maxPos), totalTrades: Number(totalTrades), paused,
      };
    } catch (e) { chain = { error: e.shortMessage || e.message }; }
  }
  res.json({ agent: state, control, chain, contracts: dep ? dep.contracts : null, deployed: dep || null });
});

app.get("/api/trades", (req, res) => res.json(tailLines(path.join(LOG_DIR, "trades.jsonl"), 50)));
app.get("/api/decisions", (req, res) => res.json(tailLines(path.join(LOG_DIR, "decisions.jsonl"), 50)));

app.post("/api/control", (req, res) => {
  const allowed = ["paused", "riskAppetite", "baseTradeUSDC", "deviationThresholdBps", "pollSeconds", "stopLossBps"];
  const cur = readJson(CONTROL_PATH, {});
  for (const k of allowed) if (req.body[k] !== undefined) cur[k] = req.body[k];
  if (cur.riskAppetite && !["conservative", "balanced", "aggressive"].includes(cur.riskAppetite)) {
    return res.status(400).json({ error: "riskAppetite must be conservative | balanced | aggressive" });
  }
  if (cur.baseTradeUSDC !== undefined && (Number(cur.baseTradeUSDC) <= 0 || Number(cur.baseTradeUSDC) > 50)) {
    return res.status(400).json({ error: "baseTradeUSDC must be 0–50 (vault max trade is 50)" });
  }
  fs.writeFileSync(CONTROL_PATH, JSON.stringify(cur, null, 2));
  res.json({ ok: true, control: cur });
});

// Rule-based conversational panel: answers from live state, no LLM needed.
app.post("/api/chat", async (req, res) => {
  const q = String(req.body.message || "").toLowerCase();
  const state = readJson(STATE_PATH, { lastTick: null });
  const t = state.lastTick || {};
  const fmt = (n, dp = 2) => (n === undefined || n === null ? "—" : Number(n).toFixed(dp));
  let answer;
  if (/p[&a]nl|profit|loss|untung|rugi/.test(q)) {
    answer = `P&L today: ${fmt(t.pnlUSDC)} mUSDC vs day-open value ${fmt(t.dayOpenValue)} mUSDC. Vault value now ${fmt(t.valueUSDC)} mUSDC. ${t.pnlUSDC >= 0 ? "In profit." : "In loss — the daily loss limit will stop trading if it hits -10%."}`;
  } else if (/pause|stop|berhenti|jeda/.test(q)) {
    const cur = readJson(CONTROL_PATH, {}); cur.paused = true;
    fs.writeFileSync(CONTROL_PATH, JSON.stringify(cur, null, 2));
    answer = "Trading paused. The agent will keep polling prices but won't trade until you say resume. (The vault can also be paused on-chain by the owner as an emergency brake.)";
  } else if (/resume|lanjut|start|mulai/.test(q)) {
    const cur = readJson(CONTROL_PATH, {}); cur.paused = false;
    fs.writeFileSync(CONTROL_PATH, JSON.stringify(cur, null, 2));
    answer = "Trading resumed. The agent will trade on the next poll if the signal and all risk checks pass.";
  } else if (/position|posisi|hold/.test(q)) {
    answer = `Position: ${fmt(t.posHSK, 4)} mHSK + ${fmt(t.posUSDC, 2)} mUSDC in the vault. Average entry ${t.entryPrice ? fmt(t.entryPrice, 4) + " USDC/HSK" : "— (no open position)"}. Stop-loss at 5% below entry.`;
  } else if (/price|harga|spot|twap/.test(q)) {
    answer = `Spot ${fmt(t.spot, 4)} USDC/HSK, 5-min TWAP ${fmt(t.twap, 4)} USDC/HSK, deviation ${t.deviationBps ?? "—"} bps. The agent buys when spot is >1.5% below TWAP and sells when >1.5% above.`;
  } else if (/why|kenapa|last trade|terakhir/.test(q)) {
    answer = t.reason ? `Last decision (${t.action}): ${t.reason}. ${t.txHash ? "Tx: " + t.txHash : "No trade was executed on that tick."}` : "No decisions logged yet — the agent may still be warming up its TWAP.";
  } else if (/risk|risiko|limit|cap/.test(q)) {
    answer = `On-chain vault caps (hard limits, enforced by the contract): max trade ${fmt(t.maxTradeUSDC, 0)} mUSDC, max daily volume ${fmt(t.maxDailyVolumeUSDC, 0)} mUSDC (used ${fmt(t.dailyVolumeUSDC, 2)}), max position ${fmt(t.maxPositionHSK, 0)} mHSK, daily loss limit 10%. Current risk appetite: ${t.riskAppetite || "balanced"}.`;
  } else if (/set max trade|max trade (\d+)/.test(q)) {
    const m = q.match(/(\d+(?:\.\d+)?)/);
    if (m) {
      const v = Math.min(50, Math.max(1, Number(m[1])));
      const cur = readJson(CONTROL_PATH, {}); cur.baseTradeUSDC = v;
      fs.writeFileSync(CONTROL_PATH, JSON.stringify(cur, null, 2));
      answer = `Base trade size set to ${v} mUSDC (capped by the vault's on-chain max trade of 50 mUSDC).`;
    } else answer = "Tell me the size, e.g. 'set max trade 20'. Max is 50 mUSDC (the vault's on-chain cap).";
  } else if (/set risk|risk (conservative|balanced|aggressive)/.test(q)) {
    const m = q.match(/(conservative|balanced|aggressive)/);
    const cur = readJson(CONTROL_PATH, {}); cur.riskAppetite = m[1];
    fs.writeFileSync(CONTROL_PATH, JSON.stringify(cur, null, 2));
    answer = `Risk appetite set to ${m[1]} (${{ conservative: "0.5x size", balanced: "1.0x size", aggressive: "1.5x size" }[m[1]]}). On-chain vault caps still apply.`;
  } else if (/hello|hi|halo|hai/.test(q)) {
    answer = "Hi! I'm Horizon Sentinel. Ask me 'show P&L', 'what is my position?', 'why did you last trade?', 'pause trading', 'set max trade 20', or 'set risk conservative'.";
  } else {
    answer = "I can answer: P&L, position, current price vs TWAP, why I last traded, risk limits — and I can pause/resume trading or set trade size and risk appetite. Try 'show P&L'.";
  }
  res.json({ answer });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Horizon Sentinel dashboard at http://localhost:${PORT}`));
