interface GeminiInteractionResponse {
  output_text?: unknown;
  steps?: Array<{
    type?: unknown;
    content?: Array<{ type?: unknown; text?: unknown }>;
  }>;
  interaction?: {
    output_text?: unknown;
    steps?: GeminiInteractionResponse["steps"];
  };
}

function extractOutputText(response: GeminiInteractionResponse): string | null {
  const interaction = response.interaction ?? response;
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }

  const text = interaction.steps
    ?.filter((step) => step.type === "model_output")
    .flatMap((step) =>
      step.content?.flatMap((content) =>
        content.type === "text" && typeof content.text === "string" ? [content.text] : []
      ) ?? []
    )
    .join("")
    .trim();
  return text || null;
}

export async function generateGeminiText({
  systemInstruction,
  input,
  timeoutMs = 10_000,
}: {
  systemInstruction: string;
  input: string;
  timeoutMs?: number;
}): Promise<string | null> {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) return null;

  const endpoint = (process.env.AI_API_BASE_URL?.trim() ||
    "https://generativelanguage.googleapis.com/v1beta/interactions").replace(/\/+$/, "");
  const model = process.env.AI_MODEL?.trim() || "gemini-4-hydrogen";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        model,
        input,
        system_instruction: systemInstruction,
        store: false,
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const data = await response.json() as GeminiInteractionResponse;
    return extractOutputText(data);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function parseGeminiJson(text: string): unknown {
  const trimmed = text.trim();
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(unfenced) as unknown;
}
