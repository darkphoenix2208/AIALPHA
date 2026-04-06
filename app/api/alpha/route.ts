import Groq from "groq-sdk";
import { exec } from "child_process";
import { promisify } from "util";
import { NextResponse } from "next/server";

const execAsync = promisify(exec);

const SYSTEM_PROMPT =
  "You are a Quant Dev. Translate the user's idea into a single-line Pandas expression that evaluates to 1 for Long, -1 for Short, and 0 for Flat. You can use np.where(). Assume the dataframe is named df with columns Open, High, Low, Close, Volume. Output ONLY the raw Python string.";

function normalizeExpression(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:python)?/i, "")
    .replace(/```$/i, "")
    .trim()
    .split("\n")[0]
    .trim();
}

function escapeForExec(input: string): string {
  return input.replace(/(["\\`$])/g, "\\$1");
}

export async function POST(req: Request) {
  try {
    const { idea, ticker, startDate, endDate } = (await req.json()) as {
      idea?: string;
      ticker?: string;
      startDate?: string;
      endDate?: string;
    };

    if (!idea || !idea.trim()) {
      return NextResponse.json(
        { error: "Trading idea is required." },
        { status: 400 },
      );
    }

    const normalizedTicker = (ticker || "").trim().toUpperCase();
    if (!normalizedTicker || !/^[A-Z0-9.\-]{1,12}$/.test(normalizedTicker)) {
      return NextResponse.json(
        { error: "Ticker is required (letters/numbers/dot/dash)." },
        { status: 400 },
      );
    }

    const normalizedStart = (startDate || "").trim();
    const normalizedEnd = (endDate || "").trim();
    const isoDate = /^\d{4}-\d{2}-\d{2}$/;
    if (!isoDate.test(normalizedStart) || !isoDate.test(normalizedEnd)) {
      return NextResponse.json(
        { error: "Start Date and End Date must be in YYYY-MM-DD format." },
        { status: 400 },
      );
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing LLM API key. Set GROQ_API_KEY in .env.local." },
        { status: 500 },
      );
    }

    const client = new Groq({ apiKey });
    const completion = await client.chat.completions.create({
      model: process.env.GROQ_MODEL || "llama-3.1-8b-instant",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: idea },
      ],
      temperature: 0,
    });

    const generatedExpression = normalizeExpression(
      completion.choices?.[0]?.message?.content || "",
    );

    if (!generatedExpression) {
      return NextResponse.json(
        { error: "LLM returned an empty expression." },
        { status: 502 },
      );
    }

    const escapedExpression = escapeForExec(generatedExpression);
    const escapedTicker = escapeForExec(normalizedTicker);
    const escapedStart = escapeForExec(normalizedStart);
    const escapedEnd = escapeForExec(normalizedEnd);
    const command = `python engine/backtest.py "${escapedExpression}" "${escapedTicker}" "${escapedStart}" "${escapedEnd}"`;

    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: process.cwd(),
        timeout: 120000,
        maxBuffer: 1024 * 1024 * 10,
      });

      if (stderr && stderr.trim()) {
        return NextResponse.json(
          {
            error: "Backtest execution emitted stderr output.",
            generated_expression: generatedExpression,
            details: stderr.trim(),
          },
          { status: 500 },
        );
      }

      const parsed = JSON.parse(stdout);
      return NextResponse.json(parsed);
    } catch (execError: any) {
      const stdout = typeof execError?.stdout === "string" ? execError.stdout : "";
      const stderr = typeof execError?.stderr === "string" ? execError.stderr : "";
      const timedOut = Boolean(execError?.killed) || /timed out/i.test(execError?.message || "");

      if (stdout) {
        try {
          const parsedStdout = JSON.parse(stdout);
          return NextResponse.json(parsedStdout, { status: 500 });
        } catch {
          // Fall through to generic execution error response.
        }
      }

      return NextResponse.json(
        {
          error: timedOut
            ? "Backtest process timed out."
            : "Failed to execute backtest process.",
          generated_expression: generatedExpression,
          details: stderr || execError?.message || "Unknown execution error.",
        },
        { status: timedOut ? 504 : 500 },
      );
    }
  } catch (error: any) {
    return NextResponse.json(
      {
        error: "Failed to process request.",
        details: error?.message || "Unknown API error.",
      },
      { status: 500 },
    );
  }
}
