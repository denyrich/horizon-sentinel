// Deploys Horizon Sentinel to HSK testnet (chain 133) with the throwaway
// dev key in .env. Seeds the pool, primes the TWAP, funds the vault.
// Writes deployments/testnet.json (public addresses only — no keys).
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const E = (n) => ethers.parseEther(String(n));

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "HSK");

  const Mock = await ethers.getContractFactory("MockToken");
  const hsk = await Mock.deploy("Mock HSK", "mHSK", 18);
  await hsk.waitForDeployment();
  const usdc = await Mock.deploy("Mock USDC", "mUSDC", 18);
  await usdc.waitForDeployment();
  console.log("mHSK:", await hsk.getAddress());
  console.log("mUSDC:", await usdc.getAddress());

  const Pool = await ethers.getContractFactory("HorizonPool");
  const pool = await Pool.deploy(await hsk.getAddress(), await usdc.getAddress());
  await pool.waitForDeployment();
  console.log("HorizonPool:", await pool.getAddress());

  const Vault = await ethers.getContractFactory("HorizonVault");
  // Caps: max trade 50 USDC, max daily volume 200 USDC, max position 500 HSK, daily loss limit 10%
  const vault = await Vault.deploy(
    await hsk.getAddress(), await usdc.getAddress(), await pool.getAddress(),
    deployer.address, E(50), E(200), E(500), 1000
  );
  await vault.waitForDeployment();
  console.log("HorizonVault:", await vault.getAddress());

  // Mint test tokens to the deployer.
  for (const [tok, amt] of [[hsk, 10000], [usdc, 10000]]) {
    const tx = await tok.mint(deployer.address, E(amt));
    await tx.wait();
  }
  console.log("Minted 10,000 mHSK + 10,000 mUSDC to deployer");

  // Seed pool 1000 mHSK / 2000 mUSDC => spot 2.00 USDC/HSK.
  await (await hsk.approve(await pool.getAddress(), E(1000))).wait();
  await (await usdc.approve(await pool.getAddress(), E(2000))).wait();
  const seedTx = await pool.addLiquidity(E(1000), E(2000));
  const seedRc = await seedTx.wait();
  console.log("Pool seeded 1000 mHSK / 2000 mUSDC, tx:", seedTx.hash);

  // Fund the vault with 500 mUSDC (the agent's trading capital).
  await (await usdc.approve(await vault.getAddress(), E(500))).wait();
  const fundTx = await vault.deposit(await usdc.getAddress(), E(500));
  await fundTx.wait();
  console.log("Vault funded with 500 mUSDC, tx:", fundTx.hash);

  // Prime the TWAP: a few small swaps so observations exist.
  await (await usdc.approve(await pool.getAddress(), E(30))).wait();
  for (let i = 0; i < 3; i++) {
    const tx = await pool.swap(E(5), await usdc.getAddress(), 0);
    await tx.wait();
    console.log("TWAP prime swap", i + 1, "tx:", tx.hash);
  }

  const out = {
    network: "hsk-testnet",
    chainId: 133,
    rpc: "https://testnet.hsk.xyz",
    explorer: "https://testnet-explorer.hsk.xyz",
    deployer: deployer.address,
    contracts: {
      mHSK: await hsk.getAddress(),
      mUSDC: await usdc.getAddress(),
      HorizonPool: await pool.getAddress(),
      HorizonVault: await vault.getAddress(),
    },
    seed: { mHSK: "1000", mUSDC: "2000", spotUSDCperHSK: "2.00" },
    vaultFundingUSDC: "500",
    caps: { maxTradeUSDC: "50", maxDailyVolumeUSDC: "200", maxPositionHSK: "500", dailyLossLimitBps: 1000 },
    seedTx: seedRc.hash,
    deployedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.join(__dirname, "..", "deployments"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "..", "deployments", "testnet.json"), JSON.stringify(out, null, 2));
  console.log("\nSaved deployments/testnet.json");
  console.log(JSON.stringify(out.contracts, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
