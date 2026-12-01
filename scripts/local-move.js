// Local E2E helper: move the pool price by swapping as an outsider.
// Usage: node scripts/local-move.js <hsk|usdc> <amount>
//   hsk 300 = sell 300 mHSK into the pool (price falls)
//   usdc 300 = buy HSK with 300 mUSDC (price rises)
const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

async function main() {
  const [token, amount] = process.argv.slice(2);
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "testnet.json"), "utf8"));
  const provider = new ethers.JsonRpcProvider(dep.rpc);
  const wallet = new ethers.Wallet("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", provider);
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
  await tx.wait();
  console.log(`moved: sold ${amount} ${token}; spot now ${ethers.formatEther(await pool.getSpotPrice())}, TWAP(60s) ${ethers.formatEther(await pool.getTWAP(60))}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
