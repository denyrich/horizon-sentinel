const { expect } = require("chai");
const { ethers } = require("hardhat");

const E = (n) => ethers.parseEther(String(n));

describe("Horizon Sentinel — contracts", function () {
  let hsk, usdc, pool, vault, owner, agent;
  const DAY = 86400;

  async function deploy() {
    [owner, agent] = await ethers.getSigners();
    const Mock = await ethers.getContractFactory("MockToken");
    hsk = await Mock.deploy("Mock HSK", "mHSK", 18);
    usdc = await Mock.deploy("Mock USDC", "mUSDC", 18);
    const Pool = await ethers.getContractFactory("HorizonPool");
    pool = await Pool.deploy(await hsk.getAddress(), await usdc.getAddress());
    const Vault = await ethers.getContractFactory("HorizonVault");
    // caps: max trade 50 USDC, max daily volume 200 USDC, max position 500 HSK, loss limit 10%
    vault = await Vault.deploy(
      await hsk.getAddress(), await usdc.getAddress(), await pool.getAddress(),
      agent.address, E(50), E(200), E(500), 1000
    );
    // Seed pool 1000 mHSK / 2000 mUSDC => spot 2.00 USDC/HSK
    await hsk.mint(owner.address, E(10000));
    await usdc.mint(owner.address, E(10000));
    await hsk.approve(await pool.getAddress(), E(10000));
    await usdc.approve(await pool.getAddress(), E(10000));
    await pool.addLiquidity(E(1000), E(2000));
    // Fund vault with 500 mUSDC
    await usdc.approve(await vault.getAddress(), E(500));
    await vault.deposit(await usdc.getAddress(), E(500));
  }

  beforeEach(deploy);

  it("seeds at spot 2.00 USDC/HSK and TWAP falls back to spot while warming up", async function () {
    expect(await pool.getSpotPrice()).to.equal(E(2));
    expect(await pool.getTWAP(300)).to.equal(E(2));
  });

  it("vault buy moves HSK in and respects the per-trade cap on-chain", async function () {
    await expect(vault.connect(agent).buy(E(60), 0))
      .to.be.revertedWith("exceeds max trade");
    await vault.connect(agent).buy(E(10), 0);
    const bal = await hsk.balanceOf(await vault.getAddress());
    expect(bal).to.be.gt(0);
    expect(await vault.totalTrades()).to.equal(1);
    expect(await vault.dailyVolumeUSDC()).to.equal(E(10));
  });

  it("vault enforces the daily volume cap across multiple trades", async function () {
    // 4 x 50 = 200 (the cap). The 5th must revert.
    for (let i = 0; i < 4; i++) await vault.connect(agent).buy(E(50), 0);
    await expect(vault.connect(agent).buy(E(1), 0))
      .to.be.revertedWith("exceeds daily volume");
  });

  it("only the agent can trade; owner cannot bypass the vault", async function () {
    await expect(vault.connect(owner).buy(E(10), 0)).to.be.revertedWith("not agent");
  });

  it("pause blocks trading and unpause restores it", async function () {
    await vault.pause();
    await expect(vault.connect(agent).buy(E(10), 0)).to.be.revertedWith("paused");
    await vault.unpause();
    await vault.connect(agent).buy(E(10), 0);
    expect(await vault.totalTrades()).to.equal(1);
  });

  it("buy then sell round-trips and the vault value stays near its start (fees only)", async function () {
    const before = await vault.valueUSDC();
    await vault.connect(agent).buy(E(20), 0);
    const hskBal = await hsk.balanceOf(await vault.getAddress());
    await vault.connect(agent).sell(hskBal, 0);
    const after = await vault.valueUSDC();
    // Only AMM fees (0.3% x2) + price impact should be lost on a round trip.
    expect(after).to.be.gt((before * 98n) / 100n);
    expect(after).to.be.lt(before);
  });

  it("a big external swap moves spot away from TWAP (mean-reversion signal exists)", async function () {
    // Warm the TWAP up: push one observation, advance time, swap again.
    await ethers.provider.send("evm_increaseTime", [120]);
    await ethers.provider.send("evm_mine");
    // Large buy of HSK pushes the price up.
    await hsk.approve(await pool.getAddress(), E(500));
    await usdc.approve(await pool.getAddress(), E(500));
    await pool.swap(E(200), await usdc.getAddress(), 0);
    const spot = await pool.getSpotPrice();
    const twap = await pool.getTWAP(60);
    expect(spot).to.be.gt(twap); // spot ran ahead of the 60s TWAP
    expect(spot).to.be.gt(E(2));
  });

  it("max position cap blocks a buy that would over-hold HSK", async function () {
    await vault.setCaps(E(500), E(10000), E(10), 1000);
    await expect(vault.connect(agent).buy(E(100), 0))
      .to.be.revertedWith("exceeds max position");
  });

  it("vault value tracks the pool price", async function () {
    await vault.connect(agent).buy(E(20), 0);
    const v1 = await vault.valueUSDC();
    // Push price up with an external swap; vault value must rise.
    await pool.swap(E(100), await usdc.getAddress(), 0);
    const v2 = await vault.valueUSDC();
    expect(v2).to.be.gt(v1);
  });
});
