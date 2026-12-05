import { describe, expect, it } from "vitest";
import { costMicros, MODEL_PRICES } from "./llm-pricing";

const t = (input: number, output: number, cacheRead = 0, cacheWrite = 0) => ({
  inputTokens: input,
  outputTokens: output,
  cacheReadTokens: cacheRead,
  cacheWriteTokens: cacheWrite,
});

describe("costMicros", () => {
  it("prices each model from its list price", () => {
    const u = t(1_000_000, 1_000_000, 1_000_000, 1_000_000);
    expect(costMicros("claude-opus-5-5", u)).toBe(29_200_000);
    expect(costMicros("claude-sonnet-5-5", u)).toBe(14_600_000);
    expect(costMicros("not-a-model", u)).toBe(costMicros("claude-opus-5-5", u));
  });

  // Haiku 5.5 has two rate cards split at a 100K-token prompt (input + cache read + cache write):
  // $0.10 / $0.50 per MTok up to it, $0.50 / $2.50 above. Before 2026-12-05 every call was priced
  // on the short card, so a long-prompt call metered at a fifth of what it costs.
  it("bills a Haiku 5.5 prompt over 100K tokens on the 5x long-prompt card", () => {
    expect(costMicros("claude-haiku-5-5", t(60_000, 10_000, 20_000, 20_000))).toBe(13_700);
    expect(costMicros("claude-haiku-5-5", t(60_000, 10_000, 20_000, 20_001))).toBe(68_501);
    expect(costMicros("claude-haiku-5-5", t(1_000_000, 1_000_000, 1_000_000, 1_000_000))).toBe(
      3_675_000,
    );
  });

  it("keeps every rate card's 5-minute cache write at 1.25x its input price", () => {
    for (const [model, { longPrompt, ...card }] of Object.entries(MODEL_PRICES)) {
      for (const p of longPrompt ? [card, longPrompt.rates] : [card]) {
        expect(p.cacheWritePerMTok, model).toBeCloseTo(1.25 * p.inputPerMTok, 9);
      }
    }
  });
});
