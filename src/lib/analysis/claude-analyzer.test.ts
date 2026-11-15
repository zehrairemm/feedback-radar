import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { ClaudeAnalyzer } from "./claude-analyzer";

/** Ağa çıkmadan, yalnızca `beta.messages.parse` çağrısını taklit eden sahte istemci. */
function fakeClient(response: Record<string, unknown>) {
  const parse = vi.fn().mockResolvedValue({
    stop_reason: "end_turn",
    usage: { input_tokens: 120, output_tokens: 40 },
    ...response,
  });
  return { client: { beta: { messages: { parse } } } as unknown as Anthropic, parse };
}

const product = { name: "Odakla", description: "Ders planlayıcı" };

describe("ClaudeAnalyzer", () => {
  it("sends structured-output request with fallbacks and returns parsed items", async () => {
    const items = [{ ref: "1", sentiment: "NEGATIVE", category: "BUG", summary: "Çöküyor", theme_hint: "çökme" }];
    const { client, parse } = fakeClient({ parsed_output: { items } });
    const analyzer = new ClaudeAnalyzer({ client, model: "claude-opus-5-5" });

    const { results, usage } = await analyzer.classify([{ ref: "1", text: "Sürekli çöküyor", rating: 1 }], product);

    expect(results).toEqual(items);
    expect(usage).toEqual({ inputTokens: 120, outputTokens: 40 });
    const request = parse.mock.calls[0][0];
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.fallbacks).toBe("default");
    expect(request.output_config.effort).toBe("low");
    expect(request.output_config.format).toBeDefined();
    expect(request.messages[0].content).toContain("Sürekli çöküyor");
    expect(request.messages[0].content).toContain("Ürün: Odakla");
  });

  it("throws on refusal", async () => {
    const { client } = fakeClient({ stop_reason: "refusal", parsed_output: null });
    const analyzer = new ClaudeAnalyzer({ client });
    await expect(analyzer.classify([{ ref: "1", text: "x", rating: null }], product)).rejects.toThrow("reddetti");
  });

  it("throws when output does not match the schema", async () => {
    const { client } = fakeClient({ parsed_output: null });
    const analyzer = new ClaudeAnalyzer({ client });
    await expect(analyzer.consolidate([], product)).rejects.toThrow("şemasına uymadı");
  });
});
