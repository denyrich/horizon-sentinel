// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

interface IHorizonPool {
    function getSpotPrice() external view returns (uint256);
    function swap(uint256 amountIn, address tokenIn, uint256 minOut) external returns (uint256);
}

/// @title HorizonVault — the agent's funds, guarded by ON-CHAIN hard caps.
/// @notice This is the entry's differentiator vs a bot that only limits
/// itself off-chain: even a buggy or compromised agent cannot exceed the
/// caps, because the vault reverts. Caps:
///  * maxTradeUSDC — largest single trade (in USDC value)
///  * maxDailyVolumeUSDC — total traded volume per UTC day
///  * maxPositionHSK — largest HSK holding
///  * dailyLossLimitBps — if the vault's USDC value has fallen this far
///    below the day's opening value, new BUYs are blocked (sells still work)
///  * paused — owner emergency brake
/// The agent enforces its own stop-loss / sizing on top; the vault is the
/// last line of defence and it lives on-chain, auditable by anyone.
contract HorizonVault is Ownable {
    IERC20 public immutable hsk;
    IERC20 public immutable usdc;
    IHorizonPool public immutable pool;

    address public agent;
    bool public paused;

    uint256 public maxTradeUSDC;
    uint256 public maxDailyVolumeUSDC;
    uint256 public maxPositionHSK;
    uint256 public dailyLossLimitBps; // e.g. 1000 = 10%

    uint256 public dailyVolumeUSDC;
    uint256 public dayIndex; // block.timestamp / 1 days
    uint256 public dayOpenValueUSDC;
    uint256 public totalTrades;

    event Trade(address indexed agent, bool indexed isBuy, uint256 amountIn, uint256 amountOut, uint256 spotPrice);
    event CapsUpdated(uint256 maxTrade, uint256 maxDailyVolume, uint256 maxPosition, uint256 dailyLossLimitBps);
    event AgentSet(address indexed agent);
    event Paused(address indexed by);
    event Unpaused(address indexed by);
    event Deposited(address indexed from, address indexed token, uint256 amount);
    event Withdrawn(address indexed to, address indexed token, uint256 amount);

    modifier onlyAgent() {
        require(msg.sender == agent, "not agent");
        _;
    }
    modifier whenNotPaused() {
        require(!paused, "paused");
        _;
    }

    constructor(
        address _hsk,
        address _usdc,
        address _pool,
        address _agent,
        uint256 _maxTradeUSDC,
        uint256 _maxDailyVolumeUSDC,
        uint256 _maxPositionHSK,
        uint256 _dailyLossLimitBps
    ) Ownable(msg.sender) {
        hsk = IERC20(_hsk);
        usdc = IERC20(_usdc);
        pool = IHorizonPool(_pool);
        agent = _agent;
        maxTradeUSDC = _maxTradeUSDC;
        maxDailyVolumeUSDC = _maxDailyVolumeUSDC;
        maxPositionHSK = _maxPositionHSK;
        dailyLossLimitBps = _dailyLossLimitBps;
        dayIndex = block.timestamp / 1 days;
    }

    // --- funding / admin ---

    function deposit(address token, uint256 amount) external {
        require(token == address(hsk) || token == address(usdc), "bad token");
        require(IERC20(token).transferFrom(msg.sender, address(this), amount), "deposit failed");
        emit Deposited(msg.sender, token, amount);
    }

    function setAgent(address _agent) external onlyOwner {
        agent = _agent;
        emit AgentSet(_agent);
    }

    function setCaps(uint256 _maxTrade, uint256 _maxDailyVolume, uint256 _maxPosition, uint256 _dailyLossLimitBps)
        external
        onlyOwner
    {
        require(_dailyLossLimitBps <= 5000, "loss limit too high");
        maxTradeUSDC = _maxTrade;
        maxDailyVolumeUSDC = _maxDailyVolume;
        maxPositionHSK = _maxPosition;
        dailyLossLimitBps = _dailyLossLimitBps;
        emit CapsUpdated(_maxTrade, _maxDailyVolume, _maxPosition, _dailyLossLimitBps);
    }

    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    function withdraw(address token, uint256 amount) external onlyOwner {
        require(IERC20(token).transfer(msg.sender, amount), "withdraw failed");
        emit Withdrawn(msg.sender, token, amount);
    }

    // --- valuation ---

    /// @notice Vault value in USDC (18dp): USDC balance + HSK balance at spot.
    function valueUSDC() public view returns (uint256) {
        uint256 hskBal = hsk.balanceOf(address(this));
        if (hskBal == 0) return usdc.balanceOf(address(this));
        uint256 price = pool.getSpotPrice(); // USDC per HSK, 1e18
        return usdc.balanceOf(address(this)) + (hskBal * price) / 1e18;
    }

    function positionHSK() external view returns (uint256) {
        return hsk.balanceOf(address(this));
    }

    function positionUSDC() external view returns (uint256) {
        return usdc.balanceOf(address(this));
    }

    // --- trading (agent only, caps enforced on-chain) ---

    /// @notice Buy HSK with USDC. `minHSKOut` is the agent's slippage guard.
    function buy(uint256 amountUSDCIn, uint256 minHSKOut) external onlyAgent whenNotPaused returns (uint256 hskOut) {
        _rollDayIfNeeded();
        require(amountUSDCIn > 0, "zero amount");
        require(amountUSDCIn <= maxTradeUSDC, "exceeds max trade");
        require(dailyVolumeUSDC + amountUSDCIn <= maxDailyVolumeUSDC, "exceeds daily volume");
        _checkDailyLoss();
        require(usdc.balanceOf(address(this)) >= amountUSDCIn, "insufficient USDC");
        uint256 price = pool.getSpotPrice();
        require(usdc.approve(address(pool), amountUSDCIn), "approve failed");
        hskOut = pool.swap(amountUSDCIn, address(usdc), minHSKOut);
        require(hsk.balanceOf(address(this)) <= maxPositionHSK, "exceeds max position");
        dailyVolumeUSDC += amountUSDCIn;
        totalTrades += 1;
        emit Trade(msg.sender, true, amountUSDCIn, hskOut, price);
    }

    /// @notice Sell HSK for USDC. Sells are always allowed (exit path) even
    /// when the daily-loss brake is tripped — being unable to exit would be
    /// worse than the loss itself.
    function sell(uint256 amountHSKIn, uint256 minUSDCOut) external onlyAgent whenNotPaused returns (uint256 usdcOut) {
        _rollDayIfNeeded();
        require(amountHSKIn > 0, "zero amount");
        uint256 price = pool.getSpotPrice();
        uint256 usdcValue = (amountHSKIn * price) / 1e18;
        require(usdcValue <= maxTradeUSDC, "exceeds max trade");
        require(dailyVolumeUSDC + usdcValue <= maxDailyVolumeUSDC, "exceeds daily volume");
        require(hsk.balanceOf(address(this)) >= amountHSKIn, "insufficient HSK");
        require(hsk.approve(address(pool), amountHSKIn), "approve failed");
        usdcOut = pool.swap(amountHSKIn, address(hsk), minUSDCOut);
        dailyVolumeUSDC += usdcValue;
        totalTrades += 1;
        emit Trade(msg.sender, false, amountHSKIn, usdcOut, price);
    }

    // --- internals ---

    function _rollDayIfNeeded() internal {
        uint256 today = block.timestamp / 1 days;
        if (today != dayIndex) {
            dayIndex = today;
            dailyVolumeUSDC = 0;
            dayOpenValueUSDC = valueUSDC();
        }
        if (dayOpenValueUSDC == 0) {
            dayOpenValueUSDC = valueUSDC();
        }
    }

    function _checkDailyLoss() internal view {
        if (dayOpenValueUSDC == 0 || dailyLossLimitBps == 0) return;
        uint256 floor = (dayOpenValueUSDC * (10000 - dailyLossLimitBps)) / 10000;
        require(valueUSDC() >= floor, "daily loss limit hit");
    }
}
