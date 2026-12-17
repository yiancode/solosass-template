/**
 * `fetch` wrappers that adapt what AI SDK v4 sends and reads to current provider APIs.
 * They can be dropped when upgrading to a newer major version of the SDK.
 */

type JsonBody = Record<string, unknown>;

/** Rewrite the JSON request body before it is sent. */
export function transformBody(transform: (body: JsonBody) => JsonBody): typeof fetch {
  return (input, init) => {
    if (typeof init?.body !== "string") return fetch(input, init);
    return fetch(input, { ...init, body: JSON.stringify(transform(JSON.parse(init.body))) });
  };
}

/** The SDK always sends `temperature: 0`, which current reasoning models reject. */
export function dropTemperature(body: JsonBody): JsonBody {
  const { temperature: _, ...rest } = body;
  return rest;
}

/** The SDK does not know GPT-6 and sends the parameter name of older chat models. */
export function adaptOpenAiChat(body: JsonBody): JsonBody {
  const { max_tokens, ...rest } = dropTemperature(body);
  return max_tokens === undefined ? rest : { ...rest, max_completion_tokens: max_tokens };
}

/** GPT Image models always return base64 and reject this DALL-E era parameter. */
export function adaptOpenAiImage(body: JsonBody): JsonBody {
  const { response_format: _, ...rest } = body;
  return rest;
}

function dropGeminiTemperature(body: JsonBody): JsonBody {
  return { ...body, generationConfig: dropTemperature((body.generationConfig ?? {}) as JsonBody) };
}

interface GeminiChunk {
  usageMetadata?: { candidatesTokenCount?: number; thoughtsTokenCount?: number };
}

/** Gemini bills thinking tokens as output but reports them separately, where the SDK ignores them. */
function includeThoughts(chunk: GeminiChunk): GeminiChunk {
  const usage = chunk.usageMetadata;
  if (!usage?.thoughtsTokenCount) return chunk;
  const candidatesTokenCount = (usage.candidatesTokenCount ?? 0) + usage.thoughtsTokenCount;
  return { ...chunk, usageMetadata: { ...usage, candidatesTokenCount } };
}

function rewriteSseLine(line: string): string {
  if (!line.startsWith("data:") || !line.includes("thoughtsTokenCount")) return line;
  try {
    return `data: ${JSON.stringify(includeThoughts(JSON.parse(line.slice(5))))}`;
  } catch {
    return line;
  }
}

export const geminiFetch: typeof fetch = async (input, init) => {
  const response = await transformBody(dropGeminiTemperature)(input, init);
  if (!response.ok || !response.body) return response;

  const headers = new Headers(response.headers);
  // The body is decoded and its length changes.
  headers.delete("content-length");
  headers.delete("content-encoding");
  const meta = { status: response.status, statusText: response.statusText, headers };

  if (!headers.get("content-type")?.includes("text/event-stream")) {
    return new Response(JSON.stringify(includeThoughts(await response.json())), meta);
  }

  let buffer = "";
  const rewrite = new TransformStream<string, string>({
    transform(chunk, controller) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) controller.enqueue(`${rewriteSseLine(line)}\n`);
    },
    flush(controller) {
      if (buffer) controller.enqueue(rewriteSseLine(buffer));
    },
  });
  const body = response.body
    .pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>)
    .pipeThrough(rewrite)
    .pipeThrough(new TextEncoderStream());
  return new Response(body, meta);
};
