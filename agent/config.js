// Horizon Sentinel agent — configuration (defaults; the UI can override
// the mutable fields at runtime via agent/control.json).
module.exports = {
  rpc: process.env.HSK_TESTNET_RPC || "https://testnet.hsk.xyz",
  chainId: 133,
  pollSeconds: 20,
  twapWindowSeconds: 300, // 5-minute TWAP reference
  deviationThresholdBps: 150, // trade only if |spot-TWAP|/TWAP > 1.5%
  baseTradeUSDC: 10, // base size per trade (before risk multiplier)
  riskAppetite: "balanced", // conservative 0.5x | balanced 1.0x | aggressive 1.5x
  riskMultipliers: { conservative: 0.5, balanced: 1.0, aggressive: 1.5 },
  stopLossBps: 500, // 5% below average entry => sell all
  dailyLossLimitBps: 1000, // 10% below day-open value => stop for the day
  maxSpotJumpBps: 500, // volatility guard: skip a tick if spot moved >5% in one poll
  momentumGuardBps: 200, // don't buy into a >2% down-move, don't sell into a >2% up-move
  slippageBps: 50, // 0.5% slippage tolerance on minOut
  minSecondsBetweenTrades: 60,
};
