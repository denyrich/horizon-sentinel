// Testnet E2E helper: move the pool price by swapping as an outsider
// (the deployer/throwaway key) on HSK TESTNET only.
// Usage: node scripts/testnet-move.js <hsk|usdc> <amount>
//   hsk 120  = sell 120 mHSK into the pool (price falls)
//   usdc 250 = buy HSK with 250 mUSDC (price rises)
// Legitimate demo activity on our own pool: it creates the price
// deviation the agent is designed to trade against, so the live run
// shows real buys/sells on camera. Never mainnet, never Deny's wallet.
require("dotenv").config();
const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

async function main() {
  const [token, amount] = process.argv.slice(2);
  if (!token || !amount || !["hsk", "usdc"].includes(token)) {
    console.error("usage: node scripts/testnet-move.js <hsk|usdc> <amount>");
    process.exit(1);
  }
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "testnet.json"), "utf8"));
  const provider = new ethers.JsonRpcProvider(dep.rpc);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const poolAddr = dep.contracts.HorizonPool;
  const tokenAddr = token === "hsk" ? dep.contracts.mHSK : dep.contracts.mUSDC;
  const pool = new ethers.Contract(poolAddr, [
    "function getSpotPrice() view returns (uint256)",
    "function getTWAP(uint256) view returns (uint256)",
    "function swap(uint256,address,uint256) returns (uint256)",
  ], wallet);
  const erc = new ethers.Contract(tokenAddr, ["function approve(address,uint256) returns (bool)"], wallet);
  await (await erc.approve(poolAddr, ethers.parseEther(amount))).wait();
  const tx = await pool.swap(ethers.parseEther(amount), tokenAddr, 0);
  const rc = await tx.wait();
  console.log(`moved: sold ${amount} ${token}; tx ${tx.hash} block ${rc.blockNumber}`);
  console.log(`spot now ${ethers.formatEther(await pool.getSpotPrice())}, TWAP(300s) ${ethers.formatEther(await pool.getTWAP(300))}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
