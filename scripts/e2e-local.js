// Local E2E helper: deploys everything to a local Hardhat node
// (http://127.0.0.1:8545) and writes deployments/testnet.json pointing at it,
// so the real agent + server can be exercised end-to-end before testnet.
// NOT used for the testnet deployment (see scripts/deploy.js).
const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

const E = (n) => ethers.parseEther(String(n));

async function main() {
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  const wallet = new ethers.Wallet("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80", provider);
  const load = (name) => {
    const j = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "artifacts", "contracts", name + ".sol", name + ".json"), "utf8"));
    return new ethers.ContractFactory(j.abi, j.bytecode, wallet);
  };
  const hsk = await (await load("MockToken").deploy("Mock HSK", "mHSK", 18)).waitForDeployment();
  const usdc = await (await load("MockToken").deploy("Mock USDC", "mUSDC", 18)).waitForDeployment();
  const pool = await (await load("HorizonPool").deploy(await hsk.getAddress(), await usdc.getAddress())).waitForDeployment();
  const vault = await (await load("HorizonVault").deploy(
    await hsk.getAddress(), await usdc.getAddress(), await pool.getAddress(),
    wallet.address, E(50), E(200), E(500), 1000)).waitForDeployment();
  await (await hsk.mint(wallet.address, E(10000))).wait();
  await (await usdc.mint(wallet.address, E(10000))).wait();
  await (await hsk.approve(await pool.getAddress(), E(1000))).wait();
  await (await usdc.approve(await pool.getAddress(), E(2000))).wait();
  await (await pool.addLiquidity(E(1000), E(2000))).wait();
  await (await usdc.approve(await vault.getAddress(), E(500))).wait();
  await (await vault.deposit(await usdc.getAddress(), E(500))).wait();
  const out = {
    network: "localhost-e2e", chainId: 31337, rpc: "http://127.0.0.1:8545",
    explorer: "https://testnet-explorer.hsk.xyz", deployer: wallet.address,
    contracts: { mHSK: await hsk.getAddress(), mUSDC: await usdc.getAddress(), HorizonPool: await pool.getAddress(), HorizonVault: await vault.getAddress() },
    seed: { mHSK: "1000", mUSDC: "2000", spotUSDCperHSK: "2.00" },
    vaultFundingUSDC: "500",
    caps: { maxTradeUSDC: "50", maxDailyVolumeUSDC: "200", maxPositionHSK: "500", dailyLossLimitBps: 1000 },
    deployedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.join(__dirname, "..", "deployments"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "..", "deployments", "testnet.json"), JSON.stringify(out, null, 2));
  console.log("LOCAL DEPLOY OK", JSON.stringify(out.contracts));
}
main().catch((e) => { console.error(e); process.exit(1); });
