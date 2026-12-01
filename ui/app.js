// Horizon Sentinel dashboard — polls /api/state, draws the price/TWAP chart,
// renders trades, and wires the risk controls + chat panel.
const $ = (id) => document.getElementById(id);
const fmt = (n, dp = 4) => (n === undefined || n === null || n === "" ? "—" : Number(n).toFixed(dp));

let pausedState = false;

async function refresh() {
  try {
    const r = await fetch("/api/state");
    const d = await r.json();
    const t = (d.agent && d.agent.lastTick) || {};
    const c = d.chain || {};
    const badge = $("badge-status");
    if (c.error) { badge.textContent = "chain read error"; badge.className = "badge paused"; }
    else if (t.paused || d.control.paused) { badge.textContent = "⏸ paused"; badge.className = "badge paused"; }
    else { badge.textContent = "● live"; badge.className = "badge live"; }
    pausedState = !!(t.paused || d.control.paused);
    $("pauseBtn").textContent = pausedState ? "Resume trading" : "Pause trading";

    $("spot").textContent = c.spot ? fmt(c.spot) : fmt(t.spot);
    $("twap").textContent = c.twap ? fmt(c.twap) : fmt(t.twap);
    $("deviation").textContent = `deviation ${t.deviationBps ?? "—"} bps · ${c.observations ?? "?"} TWAP observations`;
    $("value").textContent = c.valueUSDC ? fmt(c.valueUSDC, 2) : "—";
    const pnl = $("pnl");
    pnl.textContent = t.pnlUSDC !== undefined ? `${t.pnlUSDC >= 0 ? "+" : ""}${fmt(t.pnlUSDC, 2)}` : "—";
    pnl.className = "big " + (t.pnlUSDC >= 0 ? "pos" : "neg");
    $("dayopen").textContent = `day-open ${fmt(t.dayOpenValue, 2)} mUSDC`;
    $("position").textContent = c.posHSK ? `${fmt(c.posHSK, 2)} mHSK` : "—";
    $("entry").textContent = `entry ${t.entryPrice ? fmt(t.entryPrice) : "—"} · ${c.posUSDC ? fmt(c.posUSDC, 2) + " mUSDC cash" : ""}`;
    $("decision").textContent = t.reason ? `${(t.action || "hold").toUpperCase()} — ${t.reason}` : "Waiting for the first tick…";
    $("decision-ts").textContent = t.ts ? new Date(t.ts).toLocaleTimeString() : "";

    if (d.control.riskAppetite) $("risk").value = d.control.riskAppetite;
    if (d.control.baseTradeUSDC) $("baseTrade").value = d.control.baseTradeUSDC;
    if (d.control.deviationThresholdBps) $("threshold").value = d.control.deviationThresholdBps;
    if (d.control.stopLossBps) $("stopLoss").value = d.control.stopLossBps;

    $("caps").innerHTML = c.maxTradeUSDC ? `
      <li>Max trade: <b>${fmt(c.maxTradeUSDC, 0)} mUSDC</b> (per trade, on-chain)</li>
      <li>Daily volume: <b>${fmt(c.dailyVolumeUSDC, 2)} / ${fmt(c.maxDailyVolumeUSDC, 0)} mUSDC</b> used today</li>
      <li>Max position: <b>${fmt(c.maxPositionHSK, 0)} mHSK</b></li>
      <li>Daily loss limit: <b>10%</b> below day-open value — buys blocked, sells always allowed</li>
      <li>Total on-chain trades: <b>${c.totalTrades ?? 0}</b></li>` : "<li>Chain data unavailable — is the agent deployed?</li>";

    if (d.contracts) {
      const ex = "https://testnet-explorer.hsk.xyz/address/";
      $("contracts").innerHTML = Object.entries(d.contracts)
        .map(([k, v]) => `<li><b>${k}</b>: <a href="${ex}${v}" target="_blank" rel="noopener">${v}</a></li>`).join("");
    }
    drawChart((d.agent && d.agent.priceHistory) || []);
    refreshTrades();
  } catch (e) { $("badge-status").textContent = "dashboard error"; }
}

async function refreshTrades() {
  try {
    const trades = await (await fetch("/api/trades")).json();
    const tb = document.querySelector("#trades tbody");
    if (!trades.length) { tb.innerHTML = '<tr><td colspan="5">No trades yet — the agent trades only when the signal clears every risk check.</td></tr>'; return; }
    tb.innerHTML = trades.map((tr) => {
      const ex = "https://testnet-explorer.hsk.xyz/tx/";
      const size = tr.action.includes("sell") ? `${fmt(tr.sizeHSK, 2)} mHSK` : `${fmt(tr.sizeUSDC, 2)} mUSDC`;
      return `<tr><td>${new Date(tr.ts).toLocaleTimeString()}</td><td>${tr.action}</td><td>${size}</td><td>${fmt(tr.spot)}</td><td>${tr.txHash ? `<a href="${ex}${tr.txHash}" target="_blank" rel="noopener">${tr.txHash.slice(0, 10)}…</a>` : "—"}</td></tr>`;
    }).join("");
  } catch { /* ignore */ }
}

function drawChart(hist) {
  const cv = $("chart"), ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (hist.length < 2) { ctx.fillStyle = "#9fb0cc"; ctx.font = "14px system-ui"; ctx.fillText("Waiting for price history…", 16, 30); return; }
  const spots = hist.map((h) => h.spot), twaps = hist.map((h) => h.twap);
  const all = spots.concat(twaps);
  const min = Math.min(...all), max = Math.max(...all);
  const pad = (max - min) * 0.2 + 1e-9;
  const y = (v) => cv.height - 20 - ((v - min + pad) / (max - min + 2 * pad)) * (cv.height - 40);
  const x = (i) => 10 + (i / (hist.length - 1)) * (cv.width - 20);
  const line = (vals, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
    vals.forEach((v, i) => (i === 0 ? ctx.moveTo(x(i), y(v)) : ctx.lineTo(x(i), y(v))));
    ctx.stroke();
  };
  line(twaps, "#f59e0b"); line(spots, "#4ade80");
  ctx.fillStyle = "#4ade80"; ctx.fillText("— spot", 14, 18);
  ctx.fillStyle = "#f59e0b"; ctx.fillText("— TWAP", 70, 18);
  ctx.fillStyle = "#9fb0cc"; ctx.fillText(`${fmt(min)} – ${fmt(max)} USDC/HSK`, 150, 18);
}

async function postControl(body) {
  const r = await fetch("/api/control", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json();
  $("controlMsg").textContent = d.ok ? "Settings saved — the agent picks them up on its next poll." : ("Error: " + (d.error || "failed"));
  refresh();
}

$("apply").onclick = () => postControl({
  riskAppetite: $("risk").value,
  baseTradeUSDC: Number($("baseTrade").value),
  deviationThresholdBps: Number($("threshold").value),
  stopLossBps: Number($("stopLoss").value),
});
$("pauseBtn").onclick = () => postControl({ paused: !pausedState });

async function sendChat() {
  const input = $("chatText"), text = input.value.trim();
  if (!text) return;
  const log = $("chatLog");
  log.innerHTML += `<div class="u">You: ${text.replace(/</g, "&lt;")}</div>`;
  input.value = "";
  const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: text }) });
  const d = await r.json();
  log.innerHTML += `<div class="a"><b>Sentinel:</b> ${d.answer.replace(/</g, "&lt;")}</div>`;
  log.scrollTop = log.scrollHeight;
}
$("chatSend").onclick = sendChat;
$("chatText").addEventListener("keydown", (e) => { if (e.key === "Enter") sendChat(); });

$("chatLog").innerHTML = `<div class="a"><b>Sentinel:</b> Hi! I'm Horizon Sentinel. Ask me 'show P&L', 'what is my position?', 'why did you last trade?', 'pause trading', 'set max trade 20', or 'set risk conservative'.</div>`;
refresh();
setInterval(refresh, 10000);
