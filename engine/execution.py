"""Turnover accounting for simulated daily strategy positions."""
import math


def turnover_costs(positions, cost_bps):
    if not math.isfinite(cost_bps) or not 0 <= cost_bps <= 10_000:
        raise ValueError("Transaction cost must be between 0 and 10,000 basis points")
    previous = 0.0
    costs = []
    for position in positions:
        costs.append(abs(position - previous) * (cost_bps / 10_000))
        previous = position
    return costs
