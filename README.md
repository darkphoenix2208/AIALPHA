# AI-to-Alpha: Trading Strategy Generator & Backtester

**AI-to-Alpha** is a web-based application that allows you to translate plain-English trading ideas into executable Python code and instantly backtest them against historical market data. 

Powered by Google's Gemini LLM, Next.js, and a Python Pandas engine, it simplifies quantitative research by removing the need to manually write boilerplate backtesting code.

## 🚀 Features

- **Natural Language to Code:** Type your trading hypothesis in plain English (e.g., *"Go long when close is above a 20-day moving average and volume is above the 10-day average."*).
- **Gemini AI Integration:** Translates your text into a concise, single-line Pandas mathematical expression.
- **Secure Sandbox Execution:** Safely parses and evaluates the AI-generated code against an AST whitelist to prevent malicious arbitrary code execution.
- **Instant Backtesting:** Automatically fetches 2 years of historical AAPL data using `yfinance` to evaluate your signals.
- **Performance Metrics:** Calculates and displays key strategy metrics including:
  - Sharpe Ratio
  - Total Return
  - Maximum Drawdown
- **Interactive Visualizations:** Plots your strategy's compounding equity curve using Recharts.

## 🛠️ Tech Stack

- **Frontend:** Next.js, React, Tailwind CSS, Recharts, Lucide React
- **Backend API:** Node.js, Google Generative AI SDK (`@google/generative-ai`)
- **Backtesting Engine:** Python, Pandas, NumPy, yfinance

## ⚙️ Getting Started

### Prerequisites

- Node.js (v18+)
- Python (v3.9+)
- A Google Gemini API Key

### Installation

1. **Clone the repository** or navigate to the project folder.

2. **Install Node dependencies:**
   ```bash
   npm install
   ```

3. **Install Python dependencies:**
   ```bash
   pip install -r engine/requirements.txt
   ```
   *(Ensure you have `pandas`, `numpy`, and `yfinance` installed)*

4. **Set up Environment Variables:**
   Create a `.env.local` file in the root directory and add your Google API Key:
   ```env
   GOOGLE_API_KEY="your_api_key_here"
   # Optionally specify the model:
   GEMINI_MODEL="gemini-1.5-flash"
   ```

5. **Run the Development Server:**
   ```bash
   npm run dev
   ```

6. **Open the App:**
   Navigate to [http://localhost:3000](http://localhost:3000) in your browser.

## 🧠 How it Works

1. **Input:** You submit a trading idea via the web UI.
2. **Translation:** The Next.js API sends the text to Gemini with a strict system prompt instructing it to output a single Pandas expression.
3. **Execution:** The Node backend spawns a Python child process (`engine/backtest.py`), passing the generated expression.
4. **Validation:** The Python engine validates the expression against an AST whitelist for safety.
5. **Backtest:** The validated expression is run against a historical DataFrame of Apple (`AAPL`) stock data to generate boolean trade signals.
6. **Result:** Strategy returns, drawdown, and equity curves are calculated and returned to the UI.

## ⚠️ Disclaimer

This project is for educational and research purposes only. The backtesting results are hypothetical and do not represent real-world trading performance. Do not use this tool to make actual financial decisions.
