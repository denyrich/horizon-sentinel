// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title HorizonPool — constant-product AMM (mHSK / mUSDC) with a TWAP oracle.
/// @notice Original code written for the HSK Horizon Hackathon (track: AI Agent Trading).
/// A Uniswap-V2-style pool: 0.3% swap fee, LP shares, and a cumulative-price
/// TWAP built from timestamped observations (one observation per minute max).
/// The TWAP is the agent's mean-reversion reference: when the spot price
/// deviates far from the TWAP, the agent expects reversion toward it.
contract HorizonPool {
    IERC20 public immutable token0; // mHSK
    IERC20 public immutable token1; // mUSDC
    uint256 public constant FEE_BPS = 30; // 0.3%

    uint256 public reserve0;
    uint256 public reserve1;
    uint256 public totalShares;
    mapping(address => uint256) public shares;

    // TWAP state: cumulative (USDC per HSK, scaled 1e18) * seconds.
    uint256 public priceCumulativeLast;
    uint256 public blockTimestampLast;
    struct Observation {
        uint256 timestamp;
        uint256 cumulative;
    }
    Observation[] public observations;

    event LiquidityAdded(address indexed provider, uint256 amount0, uint256 amount1, uint256 sharesMinted);
    event LiquidityRemoved(address indexed provider, uint256 amount0, uint256 amount1, uint256 sharesBurned);
    event Swap(address indexed trader, address indexed tokenIn, uint256 amountIn, uint256 amountOut);

    constructor(address _token0, address _token1) {
        token0 = IERC20(_token0);
        token1 = IERC20(_token1);
        blockTimestampLast = block.timestamp;
    }

    /// @notice Spot price of token0 in token1, scaled by 1e18 (USDC per HSK).
    function getSpotPrice() public view returns (uint256) {
        require(reserve0 > 0 && reserve1 > 0, "no liquidity");
        return (reserve1 * 1e18) / reserve0;
    }

    function quote(uint256 amountIn, address tokenIn) public view returns (uint256 amountOut) {
        require(amountIn > 0, "zero in");
        bool in0 = tokenIn == address(token0);
        require(in0 || tokenIn == address(token1), "bad token");
        uint256 reserveIn = in0 ? reserve0 : reserve1;
        uint256 reserveOut = in0 ? reserve1 : reserve0;
        uint256 amountInWithFee = amountIn * (10000 - FEE_BPS);
        uint256 numerator = amountInWithFee * reserveOut;
        uint256 denominator = reserveIn * 10000 + amountInWithFee;
        amountOut = numerator / denominator;
    }

    function addLiquidity(uint256 amount0, uint256 amount1) external returns (uint256 sharesMinted) {
        require(amount0 > 0 && amount1 > 0, "zero amounts");
        _updateTWAP();
        uint256 _totalShares = totalShares;
        if (_totalShares == 0) {
            sharesMinted = _sqrt(amount0 * amount1);
        } else {
            uint256 s0 = (amount0 * _totalShares) / reserve0;
            uint256 s1 = (amount1 * _totalShares) / reserve1;
            sharesMinted = s0 < s1 ? s0 : s1;
        }
        require(sharesMinted > 0, "zero shares");
        require(token0.transferFrom(msg.sender, address(this), amount0), "t0 transfer failed");
        require(token1.transferFrom(msg.sender, address(this), amount1), "t1 transfer failed");
        reserve0 += amount0;
        reserve1 += amount1;
        totalShares += sharesMinted;
        shares[msg.sender] += sharesMinted;
        emit LiquidityAdded(msg.sender, amount0, amount1, sharesMinted);
    }

    function removeLiquidity(uint256 sharesBurned) external returns (uint256 amount0, uint256 amount1) {
        require(sharesBurned > 0 && sharesBurned <= shares[msg.sender], "bad shares");
        _updateTWAP();
        amount0 = (sharesBurned * reserve0) / totalShares;
        amount1 = (sharesBurned * reserve1) / totalShares;
        shares[msg.sender] -= sharesBurned;
        totalShares -= sharesBurned;
        reserve0 -= amount0;
        reserve1 -= amount1;
        require(token0.transfer(msg.sender, amount0), "t0 out failed");
        require(token1.transfer(msg.sender, amount1), "t1 out failed");
        emit LiquidityRemoved(msg.sender, amount0, amount1, sharesBurned);
    }

    function swap(uint256 amountIn, address tokenIn, uint256 minOut) external returns (uint256 amountOut) {
        require(amountIn > 0, "zero in");
        bool in0 = tokenIn == address(token0);
        require(in0 || tokenIn == address(token1), "bad token");
        _updateTWAP();
        amountOut = quote(amountIn, tokenIn);
        require(amountOut >= minOut, "slippage");
        if (in0) {
            require(token0.transferFrom(msg.sender, address(this), amountIn), "t0 in failed");
            reserve0 += amountIn;
            reserve1 -= amountOut;
            require(token1.transfer(msg.sender, amountOut), "t1 out failed");
        } else {
            require(token1.transferFrom(msg.sender, address(this), amountIn), "t1 in failed");
            reserve1 += amountIn;
            reserve0 -= amountOut;
            require(token0.transfer(msg.sender, amountOut), "t0 out failed");
        }
        emit Swap(msg.sender, tokenIn, amountIn, amountOut);
    }

    /// @notice TWAP (USDC per HSK, 1e18) over the last `secondsAgo` seconds.
    /// Falls back to the spot price when there is not enough observation
    /// history yet (e.g. right after deployment) — callers must treat the
    /// first minutes as warm-up, which the agent does.
    function getTWAP(uint256 secondsAgo) public view returns (uint256) {
        require(secondsAgo > 0, "zero window");
        uint256 nowTs = block.timestamp;
        if (observations.length < 2 || nowTs - observations[0].timestamp < secondsAgo) {
            return getSpotPrice();
        }
        uint256 target = nowTs - secondsAgo;
        uint256 cumNow = _cumulativeAt(nowTs);
        uint256 cumThen = _cumulativeAt(target);
        return (cumNow - cumThen) / secondsAgo;
    }

    function observationCount() external view returns (uint256) {
        return observations.length;
    }

    // --- internals ---

    function _updateTWAP() internal {
        uint256 nowTs = block.timestamp;
        if (reserve0 > 0 && reserve1 > 0) {
            uint256 elapsed = nowTs - blockTimestampLast;
            if (elapsed > 0) {
                priceCumulativeLast += getSpotPrice() * elapsed;
            }
        }
        blockTimestampLast = nowTs;
        if (
            observations.length == 0 ||
            nowTs - observations[observations.length - 1].timestamp >= 60
        ) {
            observations.push(Observation({timestamp: nowTs, cumulative: priceCumulativeLast}));
        }
    }

    /// @dev Cumulative price at a past timestamp, linearly interpolated
    /// between the bracketing observations.
    function _cumulativeAt(uint256 target) internal view returns (uint256) {
        uint256 n = observations.length;
        if (target <= observations[0].timestamp) return observations[0].cumulative;
        if (target >= observations[n - 1].timestamp) {
            // Extrapolate at the current spot price from the last observation.
            uint256 elapsed = target - observations[n - 1].timestamp;
            return observations[n - 1].cumulative + getSpotPrice() * elapsed;
        }
        for (uint256 i = 1; i < n; i++) {
            if (observations[i].timestamp >= target) {
                Observation memory prev = observations[i - 1];
                Observation memory curr = observations[i];
                uint256 span = curr.timestamp - prev.timestamp;
                if (span == 0) return curr.cumulative;
                uint256 weight = target - prev.timestamp;
                return prev.cumulative + ((curr.cumulative - prev.cumulative) * weight) / span;
            }
        }
        return observations[n - 1].cumulative;
    }

    function _sqrt(uint256 y) internal pure returns (uint256 z) {
        if (y > 3) {
            z = y;
            uint256 x = y / 2 + 1;
            while (x < z) {
                z = x;
                x = (y / x + x) / 2;
            }
        } else if (y != 0) {
            z = 1;
        }
    }
}
