import ast
import json
import math
import sys
from typing import Any, Dict

import numpy as np
import pandas as pd
import yfinance as yf

if __package__:
    from .execution import turnover_costs
else:
    from execution import turnover_costs


ALLOWED_AST_NODES = (
    ast.Expression,
    ast.BoolOp,
    ast.BinOp,
    ast.UnaryOp,
    ast.Compare,
    ast.Name,
    ast.Load,
    ast.Constant,
    ast.Subscript,
    ast.Slice,
    ast.Tuple,
    ast.List,
    ast.Attribute,
    ast.Call,
    ast.And,
    ast.Or,
    ast.Not,
    ast.Eq,
    ast.NotEq,
    ast.Gt,
    ast.GtE,
    ast.Lt,
    ast.LtE,
    ast.In,
    ast.NotIn,
    ast.Is,
    ast.IsNot,
    ast.Add,
    ast.Sub,
    ast.Mult,
    ast.Div,
    ast.Mod,
    ast.Pow,
    ast.FloorDiv,
    ast.USub,
    ast.UAdd,
    ast.BitAnd,
    ast.BitOr,
    ast.BitXor,
)

ALLOWED_NAMES = {"df", "np", "pd"}


def print_error(message: str, expression: str = "") -> None:
    payload = {"error": message, "generated_expression": expression}
    print(json.dumps(payload))


def assert_safe_expression(expression: str) -> ast.Expression:
    parsed = ast.parse(expression, mode="eval")
    for node in ast.walk(parsed):
        if not isinstance(node, ALLOWED_AST_NODES):
            raise ValueError(f"Unsupported syntax in expression: {type(node).__name__}")
        if isinstance(node, ast.Name) and node.id not in ALLOWED_NAMES:
            raise ValueError(f"Unsupported identifier in expression: {node.id}")
    return parsed


def safe_eval_signal(expression: str, df: pd.DataFrame) -> pd.Series:
    parsed = assert_safe_expression(expression)
    compiled = compile(parsed, "<alpha_expression>", "eval")
    result = eval(compiled, {"__builtins__": {}}, {"df": df, "np": np, "pd": pd})

    if not isinstance(result, pd.Series):
        raise ValueError("Expression must evaluate to a pandas Series.")

    if len(result) != len(df):
        raise ValueError("Signal length does not match dataframe length.")

    signal = result.astype(bool).fillna(False)
    signal.index = df.index
    return signal


def compute_metrics(df: pd.DataFrame, expression: str, cost_bps: float = 0.0) -> Dict[str, Any]:
    df = df.copy()
    df["Signal"] = safe_eval_signal(expression, df)

    df["MarketReturn"] = df["Close"].pct_change().fillna(0.0)
    positions = df["Signal"].shift(1).fillna(False).astype(float)
    costs = turnover_costs(positions, cost_bps)
    df["StrategyReturn"] = positions * df["MarketReturn"] - costs
    benchmark_return = ((1.0 + df["MarketReturn"]).prod() - 1.0) * 100.0

    equity_curve = (1.0 + df["StrategyReturn"]).cumprod()
    rolling_peak = equity_curve.cummax()
    drawdown = (equity_curve / rolling_peak) - 1.0

    ret_std = float(df["StrategyReturn"].std())
    sharpe = 0.0 if ret_std == 0.0 else float((df["StrategyReturn"].mean() / ret_std) * math.sqrt(252))
    max_drawdown_pct = float(drawdown.min() * 100.0)
    total_return_pct = float((equity_curve.iloc[-1] - 1.0) * 100.0)

    curve_points = [
        {"date": idx.strftime("%Y-%m-%d"), "equity": float(value)}
        for idx, value in equity_curve.items()
    ]

    return {
        "generated_expression": expression,
        "metrics": {
            "sharpe_ratio": sharpe,
            "max_drawdown_pct": max_drawdown_pct,
            "total_return_pct": total_return_pct,
            "buy_and_hold_return_pct": float(benchmark_return),
            "cost_bps": cost_bps,
        },
        "equity_curve": curve_points,
    }


def load_data() -> pd.DataFrame:
    df = yf.download("AAPL", period="2y", interval="1d", progress=False, auto_adjust=False)
    if df.empty:
        raise ValueError("No market data returned for AAPL.")

    if isinstance(df.columns, pd.MultiIndex):
        df.columns = [col[0] for col in df.columns]

    required_cols = {"Open", "High", "Low", "Close", "Volume"}
    missing = required_cols.difference(df.columns)
    if missing:
        raise ValueError(f"Missing required columns in market data: {sorted(missing)}")

    return df[["Open", "High", "Low", "Close", "Volume"]].dropna()


def main() -> None:
    if len(sys.argv) < 2:
        print_error("Missing expression argument.")
        sys.exit(1)

    expression = sys.argv[1].strip()
    if not expression:
        print_error("Expression argument cannot be empty.")
        sys.exit(1)

    try:
        cost_bps = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
        df = load_data()
        result = compute_metrics(df, expression, cost_bps)
        print(json.dumps(result))
    except Exception as exc:
        print_error(str(exc), expression)
        sys.exit(1)


if __name__ == "__main__":
    main()
