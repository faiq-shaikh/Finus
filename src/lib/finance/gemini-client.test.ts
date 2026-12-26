import { afterEach, describe, expect, it, vi } from "vitest";
import { generateGeminiText, parseGeminiJson } from "@/lib/finance/gemini-client";

describe("Gemini Interactions API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends the Gemini key in its header and extracts model output text", async () => {
    vi.stubEnv("AI_API_KEY", "test-gemini-key-placeholder");
    vi.stubEnv("AI_API_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/interactions");
    vi.stubEnv("AI_MODEL", "gemini-4-hydrogen");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      steps:[{ type:"model_output", content:[{ type:"text", text:" grounded answer " }] }],
    }), { status:200, headers:{ "Content-Type":"application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateGeminiText({ systemInstruction:"Be concise.", input:"Hello" })).resolves.toBe("grounded answer");
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(new Headers(options.headers).get("x-goog-api-key")).toBe("test-gemini-key-placeholder");
    expect(new Headers(options.headers).has("Authorization")).toBe(false);
    expect(JSON.parse(String(options.body))).toMatchObject({
      model:"gemini-4-hydrogen",
      input:"Hello",
      system_instruction:"Be concise.",
      store:false,
    });
  });

  it("parses JSON responses returned inside a code fence", () => {
    expect(parseGeminiJson('```json\n{"meals": []}\n```')).toEqual({ meals:[] });
  });
});
