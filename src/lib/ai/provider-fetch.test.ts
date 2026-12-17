import assert from "node:assert/strict";
import test from "node:test";
import { generateText, streamText } from "ai";
import { getModel } from "./providers";

// The SDK falls back to these names when a client was created without a key.
process.env.OPENAI_API_KEY ??= "test";
process.env.ANTHROPIC_API_KEY ??= "test";
process.env.GOOGLE_GENERATIVE_AI_API_KEY ??= "test";

/** Runs the real SDK against a fake transport, so these also catch SDK upgrades. */
function mockTransport(t: test.TestContext, response: () => Response) {
  const bodies: Record<string, unknown>[] = [];
  t.mock.method(globalThis, "fetch", async (_: unknown, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return response();
  });
  return bodies;
}

const sse = (...events: object[]) =>
  new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });

test("openai: no temperature, current token parameter, streamed usage", async (t) => {
  const bodies = mockTransport(t, () =>
    sse(
      { id: "1", choices: [{ index: 0, delta: { role: "assistant", content: "Hi" } }] },
      { id: "1", choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
      { id: "1", choices: [], usage: { prompt_tokens: 7, completion_tokens: 3 } }
    )
  );
  const result = streamText({ model: getModel("gpt-6-luna"), prompt: "Hello", maxTokens: 50 });
  await result.consumeStream();
  assert.equal(await result.text, "Hi");
  assert.equal((await result.usage).completionTokens, 3);
  assert.equal("temperature" in bodies[0], false);
  assert.equal("max_tokens" in bodies[0], false);
  assert.equal(bodies[0].max_completion_tokens, 50);
  assert.deepEqual(bodies[0].stream_options, { include_usage: true });
});

test("anthropic: no temperature", async (t) => {
  const bodies = mockTransport(t, () =>
    Response.json({
      type: "message",
      id: "msg_1",
      model: "claude-opus-5-5",
      content: [
        { type: "thinking", thinking: "", signature: "sig" },
        { type: "text", text: "Hi" },
      ],
      stop_reason: "end_turn",
      usage: { input_tokens: 5, output_tokens: 9 },
    })
  );
  const result = await generateText({
    model: getModel("claude-opus-5-5"),
    prompt: "Hello",
    maxTokens: 50,
  });
  assert.equal(result.text, "Hi");
  assert.equal(result.usage.completionTokens, 9);
  assert.equal("temperature" in bodies[0], false);
  assert.equal(bodies[0].max_tokens, 50);
});

test("google: thinking tokens count as output, streamed or not", async (t) => {
  const chunk = {
    candidates: [{ content: { role: "model", parts: [{ text: "Hi" }] }, finishReason: "STOP" }],
    usageMetadata: {
      promptTokenCount: 4,
      candidatesTokenCount: 2,
      thoughtsTokenCount: 40,
      totalTokenCount: 46,
    },
  };
  const bodies = mockTransport(t, () => Response.json(chunk));
  const model = getModel("gemini-4-hydrogen");
  assert.equal((await generateText({ model, prompt: "Hello" })).usage.completionTokens, 42);
  assert.equal("temperature" in (bodies[0].generationConfig as object), false);

  t.mock.restoreAll();
  mockTransport(t, () => sse(chunk));
  const result = streamText({ model, prompt: "Hello" });
  await result.consumeStream();
  assert.equal(await result.text, "Hi");
  assert.equal((await result.usage).completionTokens, 42);
});
