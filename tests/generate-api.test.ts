import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { before, describe, it } from "node:test";
import { chunkDocuments } from "../src/ingest/chunk.ts";
import { loadDocuments } from "../src/ingest/load.ts";
import { generateAnswer } from "../src/generate/deepseek.ts";
import type { RetrievedChunk } from "../src/retrieve/search.ts";

interface MockRequest {
  authorization: string | undefined;
  payload: {
    model: string;
    messages: Array<{ role: string; content: string }>;
  };
}

let source: RetrievedChunk;

before(async () => {
  const documents = await loadDocuments();
  const chunk = chunkDocuments(documents).find(
    (candidate) =>
      candidate.doc_key === "SOP-EQ-001@v1.2" &&
      candidate.section_ref === "4.3",
  );
  assert.ok(chunk);
  source = {
    chunk,
    score: 0.9,
    sourceId: "SOP-EQ-001@v1.2#4.3",
  };
});

describe("DeepSeek-compatible client", () => {
  it("posts the prompt to an OpenAI-compatible endpoint and returns answer metadata", async () => {
    const requests: MockRequest[] = [];
    const server = createServer(
      async (request: IncomingMessage, response: ServerResponse) => {
        const chunks: Buffer[] = [];
        for await (const part of request) chunks.push(Buffer.from(part));
        const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        requests.push({
          authorization: request.headers.authorization,
          payload,
        });

        response.writeHead(200, { "content-type": "application/json" });
        response.end(
          JSON.stringify({
            id: "mock-completion",
            object: "chat.completion",
            created: Math.floor(Date.now() / 1000),
            model: "mock-deepseek",
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: "模拟回答 [SOP-EQ-001@v1.2#4.3]",
                },
                finish_reason: "stop",
              },
            ],
            usage: {
              prompt_tokens: 123,
              completion_tokens: 12,
              total_tokens: 135,
            },
          }),
        );
      },
    );

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert.ok(address && typeof address !== "string");

    const oldKey = process.env.DEEPSEEK_API_KEY;
    const oldBaseUrl = process.env.DEEPSEEK_BASE_URL;
    const oldModel = process.env.DEEPSEEK_MODEL;

    process.env.DEEPSEEK_API_KEY = "test-key";
    process.env.DEEPSEEK_BASE_URL = `http://127.0.0.1:${address.port}`;
    process.env.DEEPSEEK_MODEL = "mock-model";

    try {
      const result = await generateAnswer("现行扭矩是多少？", [source]);

      assert.equal(result.answer, "模拟回答 [SOP-EQ-001@v1.2#4.3]");
      assert.equal(result.model, "mock-deepseek");
      assert.equal(result.usage?.totalTokens, 135);
      assert.equal(requests.length, 1);
      assert.equal(requests[0].authorization, "Bearer test-key");
      assert.equal(requests[0].payload.model, "mock-model");
      assert.equal(requests[0].payload.messages.length, 2);
      assert.ok(
        requests[0].payload.messages[1].content.includes(
          "[SOURCE: SOP-EQ-001@v1.2#4.3]",
        ),
      );
    } finally {
      process.env.DEEPSEEK_API_KEY = oldKey;
      process.env.DEEPSEEK_BASE_URL = oldBaseUrl;
      process.env.DEEPSEEK_MODEL = oldModel;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
