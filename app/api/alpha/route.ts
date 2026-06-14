import { GoogleGenerativeAI } from "@google/generative-ai";
import { exec } from "child_process";
import { promisify } from "util";
import { NextResponse } from "next/server";

const execAsync = promisify(exec);

const SYSTEM_PROMPT =
  "You are a Quant Dev. Translate the user's trading idea into a concise, single-line Pandas mathematical expression that evaluates to a boolean Series. Assume the dataframe is named df with columns Open, High, Low, Close, Volume. Output ONLY the raw Python string, nothing else.";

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
    const { idea } = (await req.json()) as { idea?: string };

    if (!idea || !idea.trim()) {
      return NextResponse.json(
        { error: "Trading idea is required." },
        { status: 400 },
      );
    }

    const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing LLM API key. Set GOOGLE_API_KEY in .env.local." },
        { status: 500 },
      );
    }

    const client = new GoogleGenerativeAI(apiKey);
    const model = client.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-1.5-flash",
      systemInstruction: SYSTEM_PROMPT,
    });

    const llmResponse = await model.generateContent(idea);
    const generatedExpression = normalizeExpression(llmResponse.response.text() || "");

    if (!generatedExpression) {
      return NextResponse.json(
        { error: "LLM returned an empty expression." },
        { status: 502 },
      );
    }

    const escapedExpression = escapeForExec(generatedExpression);
    const command = `python engine/backtest.py "${escapedExpression}"`;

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
