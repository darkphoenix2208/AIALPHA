"use client";

import { FormEvent, useMemo, useState } from "react";
import { Loader2, TerminalSquare } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type EquityPoint = {
  date: string;
  strategy_equity: number;
  benchmark_equity: number;
};

type ApiResponse = {
  generated_expression?: string;
  metrics?: {
    sharpe_ratio: number;
    max_drawdown_pct: number;
    total_return_pct: number;
    benchmark_return: number;
    alpha: number;
    trade_count: number;
    win_rate: number;
  };
  equity_curve?: EquityPoint[];
  error?: string;
  details?: string;
};

function formatPct(value: number): string {
  return `${value.toFixed(2)}%`;
}

function formatNumber(value: number): string {
  return value.toFixed(2);
}

export default function Home() {
  const defaultEndDate = new Date().toISOString().slice(0, 10);
  const defaultStartDate = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 2);
    return d.toISOString().slice(0, 10);
  })();

  const [ticker, setTicker] = useState("AAPL");
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [endDate, setEndDate] = useState(defaultEndDate);
  const [idea, setIdea] = useState(
    "Go long when close is above a 20-day moving average and volume is above the 10-day average.",
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ApiResponse | null>(null);

  const chartData = useMemo(() => result?.equity_curve ?? [], [result]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/alpha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea, ticker, startDate, endDate }),
      });

      const payload = (await response.json()) as ApiResponse;

      if (!response.ok || payload.error) {
        const message = payload.error ?? "Unknown API error";
        const details = payload.details ? ` ${payload.details}` : "";
        throw new Error(`${message}${details}`);
      }

      setResult(payload);
    } catch (submitError: any) {
      setResult(null);
      setError(submitError?.message || "Failed to generate alpha.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#06080d] text-zinc-100">
      <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <header className="rounded-2xl border border-cyan-500/30 bg-[#0b1020]/80 p-6 shadow-[0_0_50px_-20px_rgba(34,211,238,0.6)]">
          <div className="flex items-center gap-3">
            <TerminalSquare className="h-7 w-7 text-cyan-400" />
            <h1 className="text-2xl font-semibold tracking-tight text-cyan-300">
              AI Alpha Generation Engine
            </h1>
          </div>
          <p className="mt-2 text-sm text-zinc-400">
            Convert plain-English trade concepts into executable long/short signal logic and backtest on {ticker}.
          </p>
        </header>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-6">
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="ticker" className="block text-sm font-medium text-zinc-300">
                  Ticker Symbol
                </label>
                <input
                  id="ticker"
                  className="mt-2 w-full rounded-xl border border-zinc-700 bg-[#0a0d14] px-4 py-3 text-sm text-zinc-100 outline-none ring-cyan-500/30 transition focus:ring-2"
                  value={ticker}
                  onChange={(event) => setTicker(event.target.value.toUpperCase())}
                  placeholder="AAPL"
                  required
                />
              </div>
              <div>
                <label htmlFor="startDate" className="block text-sm font-medium text-zinc-300">
                  Start Date
                </label>
                <input
                  id="startDate"
                  type="date"
                  className="mt-2 w-full rounded-xl border border-zinc-700 bg-[#0a0d14] px-4 py-3 text-sm text-zinc-100 outline-none ring-cyan-500/30 transition focus:ring-2"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="endDate" className="block text-sm font-medium text-zinc-300">
                  End Date
                </label>
                <input
                  id="endDate"
                  type="date"
                  className="mt-2 w-full rounded-xl border border-zinc-700 bg-[#0a0d14] px-4 py-3 text-sm text-zinc-100 outline-none ring-cyan-500/30 transition focus:ring-2"
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  required
                />
              </div>
            </div>
            <label htmlFor="idea" className="block text-sm font-medium text-zinc-300">
              Trading idea
            </label>
            <textarea
              id="idea"
              className="h-36 w-full resize-none rounded-xl border border-zinc-700 bg-[#0a0d14] px-4 py-3 text-sm text-zinc-100 outline-none ring-cyan-500/30 transition focus:ring-2"
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              placeholder="Describe your alpha hypothesis..."
              required
            />
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isLoading ? "Running..." : "Generate & Backtest"}
            </button>
          </form>
        </section>

        {error && (
          <section className="rounded-2xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-300">
            {error}
          </section>
        )}

        {result?.generated_expression && result.metrics && (
          <section className="space-y-6 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-6">
            <div>
              <h2 className="mb-2 text-sm font-medium uppercase tracking-wider text-zinc-400">
                Generated Python Signal
              </h2>
              <pre className="overflow-x-auto rounded-xl border border-zinc-700 bg-[#0a0d14] p-4 text-sm text-cyan-300">
                {result.generated_expression}
              </pre>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
              <div className="rounded-xl border border-zinc-800 bg-[#0a0d14] p-4">
                <p className="text-xs uppercase tracking-widest text-zinc-500">Sharpe Ratio</p>
                <p className="mt-1 text-2xl font-semibold text-cyan-300">
                  {formatNumber(result.metrics.sharpe_ratio)}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-[#0a0d14] p-4">
                <p className="text-xs uppercase tracking-widest text-zinc-500">Total Return</p>
                <p className="mt-1 text-2xl font-semibold text-emerald-300">
                  {formatPct(result.metrics.total_return_pct)}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-[#0a0d14] p-4">
                <p className="text-xs uppercase tracking-widest text-zinc-500">Buy & Hold (Benchmark)</p>
                <p className="mt-1 text-2xl font-semibold text-zinc-300">
                  {formatPct(result.metrics.benchmark_return)}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-[#0a0d14] p-4">
                <p className="text-xs uppercase tracking-widest text-zinc-500">Alpha</p>
                <p
                  className={`mt-1 text-2xl font-semibold ${
                    result.metrics.alpha >= 0 ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {formatPct(result.metrics.alpha)}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-[#0a0d14] p-4">
                <p className="text-xs uppercase tracking-widest text-zinc-500">Max Drawdown</p>
                <p className="mt-1 text-2xl font-semibold text-rose-300">
                  {formatPct(result.metrics.max_drawdown_pct)}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-[#0a0d14] p-4">
                <p className="text-xs uppercase tracking-widest text-zinc-500">Win Rate</p>
                <p className="mt-1 text-2xl font-semibold text-amber-300">
                  {formatPct(result.metrics.win_rate)}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-[#0a0d14] p-4">
                <p className="text-xs uppercase tracking-widest text-zinc-500">Total Trades</p>
                <p className="mt-1 text-2xl font-semibold text-violet-300">
                  {result.metrics.trade_count}
                </p>
              </div>
            </div>

            <div className="h-[320px] w-full rounded-xl border border-zinc-800 bg-[#0a0d14] p-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                  <XAxis dataKey="date" stroke="#94a3b8" tick={{ fontSize: 12 }} minTickGap={30} />
                  <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} domain={["auto", "auto"]} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0b1220", border: "1px solid #334155" }}
                    labelStyle={{ color: "#cbd5e1" }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="strategy_equity"
                    name="Strategy"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="benchmark_equity"
                    name="Benchmark"
                    stroke="#e5e7eb"
                    strokeOpacity={0.65}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
