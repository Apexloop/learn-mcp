import { describe, expect, it } from "vitest";
import worker from "../src/index.js";

interface ToolCallResponse {
  jsonrpc: string;
  id: string | number | null;
  result?: {
    content?: Array<{ type: string; text?: string }>;
    isError?: boolean;
  };
  error?: { code: number; message: string };
}

async function callTool(
  id: number,
  name: string,
  args: Record<string, string>,
): Promise<ToolCallResponse> {
  const request = new Request("http://localhost/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Host: "localhost",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });

  const response = await worker.fetch(
    request,
    {} as Env,
    {} as ExecutionContext,
  );
  const responseText = await response.text();
  const dataLine = responseText
    .split(/\r?\n/)
    .find((line) => line.startsWith("data: "));
  const responseBody = dataLine
    ? dataLine.slice("data: ".length)
    : responseText;

  return JSON.parse(responseBody) as ToolCallResponse;
}

describe("stateless MCP tools", () => {
  it("keeps 20 concurrent greet responses matched to their callers", async () => {
    const names = Array.from({ length: 20 }, (_, index) => `user-${index}`);
    const responses = await Promise.all(
      names.map((name, index) => callTool(index + 1, "greet", { name })),
    );

    const greetings = responses.map((response) => {
      expect(response.error).toBeUndefined();
      expect(response.result?.isError).not.toBe(true);
      return response.result?.content?.[0]?.text;
    });

    expect(greetings).toEqual(
      names.map((name) => `Hello, ${name}! Welcome to Stockroom.`),
    );
    expect(new Set(greetings).size).toBe(20);
  });

  it("uses UTC by default and returns a clean error for an invalid time zone", async () => {
    const defaultTime = await callTool(21, "get_time", {});
    expect(defaultTime.error).toBeUndefined();
    expect(defaultTime.result?.isError).not.toBe(true);
    expect(defaultTime.result?.content?.[0]?.text).toMatch(
      /The current time in UTC is /,
    );

    const invalidTimeZone = "Not/A-Timezone";
    const invalidTime = await callTool(22, "get_time", {
      timezone: invalidTimeZone,
    });
    expect(invalidTime.error).toBeUndefined();
    expect(invalidTime.result?.isError).toBe(true);
    expect(invalidTime.result?.content?.[0]?.text).toBe(
      `Invalid IANA time zone: ${invalidTimeZone}.`,
    );
  });
});
