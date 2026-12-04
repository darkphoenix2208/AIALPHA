# Daily backtest assumptions

The engine applies yesterday's signal to today's close-to-close return. An optional
second CLI argument sets a proportional trading cost in basis points per unit of
position change. For example, passing 25 charges 0.25% when a position changes
from flat to long and again when it exits. Holding a position incurs no further
turnover cost. The web path retains the existing zero-cost default.

The result also reports gross buy-and-hold return over the same bars. This is a
comparison series, with no fees applied to the benchmark and no forced liquidation
of the strategy on the last bar. The simulation uses daily bars for a single
instrument. A walk-forward, multi-instrument research study requires a fixed
historical dataset and an explicit procedure for choosing each signal.
