import ast
import json
import math
import sys
from datetime import datetime
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd
import yfinance as yf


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


def _parse_iso_date(value: str) -> datetime:
    try:
        return datetime.strptime(value, "%Y-%m-%d")
    except ValueError as exc:
        raise ValueError(f"Invalid date '{value}'. Expected format YYYY-MM-DD.") from exc


def _compute_trade_pnls(strategy_return: pd.Series, signal: pd.Series) -> List[float]:
    """
    Computes per-trade PnL using the already cost-adjusted strategy_return series.
    A trade is opened when signal flips False->True and closed when it flips True->False.
    """
    signal_bool = signal.astype(bool).fillna(False)
    changes = signal_bool.astype(int).diff().fillna(0)
    entry_idx = set(strategy_return.index[changes == 1])
    exit_idx = set(strategy_return.index[changes == -1])

    trade_pnls: List[float] = []
    in_trade = False
    gross = 1.0

    for idx, r in strategy_return.items():
        if idx in entry_idx and not in_trade:
            in_trade = True
            gross = 1.0

        if in_trade:
            gross *= float(1.0 + r)

        if idx in exit_idx and in_trade:
            trade_pnls.append(gross - 1.0)
            in_trade = False

    if in_trade:
        trade_pnls.append(gross - 1.0)

    return trade_pnls


def compute_metrics(df: pd.DataFrame, expression: str, transaction_cost: float = 0.001) -> Dict[str, Any]:
    df = df.copy()
    df["Signal"] = safe_eval_signal(expression, df)

    df["MarketReturn"] = df["Close"].pct_change().fillna(0.0)
    df["Trades"] = df["Signal"].astype(int).diff().abs().fillna(0.0)

    df["StrategyReturn"] = df["Signal"].shift(1).fillna(False).astype(float) * df["MarketReturn"]
    df["StrategyReturn"] = df["StrategyReturn"] - (transaction_cost * df["Trades"])

    equity_curve = (1.0 + df["StrategyReturn"]).cumprod()
    rolling_peak = equity_curve.cummax()
    drawdown = (equity_curve / rolling_peak) - 1.0

    ret_std = float(df["StrategyReturn"].std())
    sharpe = 0.0 if ret_std == 0.0 else float((df["StrategyReturn"].mean() / ret_std) * math.sqrt(252))
    max_drawdown_pct = float(drawdown.min() * 100.0)
    total_return_pct = float((equity_curve.iloc[-1] - 1.0) * 100.0)

    trade_count = int(df["Trades"].sum())
    trade_pnls = _compute_trade_pnls(df["StrategyReturn"], df["Signal"])
    win_rate = 0.0
    if trade_pnls:
        wins = sum(1 for pnl in trade_pnls if pnl > 0.0)
        win_rate = float((wins / len(trade_pnls)) * 100.0)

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
            "trade_count": trade_count,
            "win_rate": win_rate,
        },
        "equity_curve": curve_points,
    }


def load_data(ticker: str, start_date: str, end_date: str) -> pd.DataFrame:
    start_dt = _parse_iso_date(start_date)
    end_dt = _parse_iso_date(end_date)
    if start_dt > end_dt:
        raise ValueError("Start date must be <= end date.")

    df = yf.download(
        ticker,
        start=start_date,
        end=end_date,
        interval="1d",
        progress=False,
        auto_adjust=False,
    )
    if df.empty:
        raise ValueError(f"No market data returned for {ticker} in the provided date range.")

    if isinstance(df.columns, pd.MultiIndex):
        df.columns = [col[0] for col in df.columns]

    required_cols = {"Open", "High", "Low", "Close", "Volume"}
    missing = required_cols.difference(df.columns)
    if missing:
        raise ValueError(f"Missing required columns in market data: {sorted(missing)}")

    return df[["Open", "High", "Low", "Close", "Volume"]].dropna()


def main() -> None:
    if len(sys.argv) < 5:
        print_error("Missing arguments. Expected: <expression> <ticker> <start_date> <end_date>.")
        sys.exit(1)

    expression = sys.argv[1].strip()
    if not expression:
        print_error("Expression argument cannot be empty.")
        sys.exit(1)

    ticker = sys.argv[2].strip().upper()
    start_date = sys.argv[3].strip()
    end_date = sys.argv[4].strip()

    try:
        df = load_data(ticker, start_date, end_date)
        result = compute_metrics(df, expression)
        print(json.dumps(result))
    except Exception as exc:
        print_error(str(exc), expression)
        sys.exit(1)


if __name__ == "__main__":
    main()
