# AI Alpha Generation Engine

A full-stack algorithmic trading backtest engine that dynamically translates plain-English trading hypotheses into robust pandas-based Python signal logic. The system instantly downloads historical market data and backtests the strategy, providing institutional-grade performance metrics and equity curves—right in your browser.

## Features

- **Natural Language to Signal**: Write ideas like "Go long when close is above a 20-day moving average and volume is above the 10-day average." and watch it turn into Python code.
- **Instant Backtesting Engine**: Under the hood, Python securely evaluates and simulates the logic using historical data from Yahoo Finance (`yfinance`).
- **Institutional Metrics**: Discover Sharpe ratios, Max Drawdowns, Total Returns, Trade Counts, Win Rates, and Benchmark Comparisons.
- **Beautiful & Interactive UI**: A dark-themed, sleek user interface with real-time Recharts-based equity curve visualizations.

## Tech Stack

- **Frontend / Framework**: Next.js (App Router), React, Tailwind CSS, Lucide React, Recharts
- **Backend Edge**: Next.js API Routes interacting with the execution engine
- **Quantitative Engine**: Python, pandas, numpy, yfinance, abstract syntax tree (AST) for secure signal execution

## Getting Started

1. **Install Node Utilities**:
   ```bash
   npm install
   ```

2. **Install Python Dependencies**:
   Navigate to the `engine` directory or install globally/in a venv:
   ```bash
   pip install pandas numpy yfinance
   ```

3. **Run the Development Server**:
   ```bash
   npm run dev
   ```

4. **Navigate**: Open [http://localhost:3000](http://localhost:3000) with your browser to explore the engine.
