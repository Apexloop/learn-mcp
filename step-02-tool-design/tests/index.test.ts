import { describe, expect, it } from "vitest";
import worker from "../src/index.js";

interface StoredKey {
  name: string;
}

interface FakeKvListResult {
  keys: StoredKey[];
  list_complete: boolean;
  cursor?: string;
}

class FakeKV {
  private readonly values = new Map<string, string>();

  async get<T>(key: string, type: "json"): Promise<T | null>;
  async get(key: string, type?: "text"): Promise<string | null>;
  async get<T>(key: string, type?: "json" | "text"): Promise<T | string | null> {
    const value = this.values.get(key);
    if (value === undefined) return null;
    return type === "json" ? JSON.parse(value) as T : value;
  }

  async put(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.values.delete(key);
  }

  async list(options: {
    prefix?: string;
    limit?: number;
    cursor?: string;
  }): Promise<FakeKvListResult> {
    const matchingKeys = [...this.values.keys()]
      .filter((key) => key.startsWith(options.prefix ?? ""))
      .sort();
    const start = options.cursor ? Number(options.cursor) : 0;
    const limit = options.limit ?? 1000;
    const keys = matchingKeys.slice(start, start + limit).map((name) => ({ name }));
    const next = start + keys.length;
    const listComplete = next >= matchingKeys.length;
    return {
      keys,
      list_complete: listComplete,
      ...(listComplete ? {} : { cursor: String(next) }),
    };
  }
}

interface ToolCallResponse {
  error?: { code: number; message: string };
  result?: {
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
  };
}

interface ToolListResponse {
  result?: {
    tools?: Array<{
      name: string;
      outputSchema?: Record<string, unknown>;
      annotations?: {
        title?: string;
        readOnlyHint?: boolean;
        destructiveHint?: boolean;
        idempotentHint?: boolean;
      };
    }>;
  };
}

async function listTools(): Promise<ToolListResponse> {
  const response = await worker.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Host: "localhost",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 100, method: "tools/list", params: {} }),
    }),
    { NOTES: new FakeKV() } as unknown as Env,
    {} as ExecutionContext,
  );
  const responseText = await response.text();
  const dataLine = responseText.split(/\r?\n/).find((line) => line.startsWith("data: "));
  return JSON.parse(dataLine ? dataLine.slice("data: ".length) : responseText) as ToolListResponse;
}

async function callTool(
  id: number,
  name: string,
  args: Record<string, unknown>,
  notes = new FakeKV(),
): Promise<{ response: ToolCallResponse; notes: FakeKV }> {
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
    { NOTES: notes } as unknown as Env,
    {} as ExecutionContext,
  );
  const responseText = await response.text();
  const dataLine = responseText
    .split(/\r?\n/)
    .find((line) => line.startsWith("data: "));
  const responseBody = dataLine
    ? dataLine.slice("data: ".length)
    : responseText;

  return { response: JSON.parse(responseBody) as ToolCallResponse, notes };
}

describe("Stockroom notes tools", () => {
  it("advertises an output schema and title/safety hints for every tool", async () => {
    const tools = (await listTools()).result?.tools;
    expect(tools).toHaveLength(4);
    for (const tool of tools ?? []) {
      expect(tool.outputSchema).toBeDefined();
      expect(tool.annotations?.title).toBeTruthy();
    }

    expect(tools?.find((tool) => tool.name === "list_notes")?.annotations?.readOnlyHint).toBe(true);
    expect(tools?.find((tool) => tool.name === "get_note")?.annotations?.readOnlyHint).toBe(true);
    expect(tools?.find((tool) => tool.name === "create_note")?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    });
    expect(tools?.find((tool) => tool.name === "delete_note")?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
    });
  });

  it("creates a note, lists it, and retrieves structured data", async () => {
    const created = await callTool(1, "create_note", {
      title: "Karachi Foods price list",
      body: "Ali asked for a price list on Friday.",
      category: "follow_up",
    });
    expect(created.response.error).toBeUndefined();
    expect(created.response.result?.isError).not.toBe(true);
    expect(created.response.result?.content?.[0]?.text).toContain("Saved note");
    expect(created.response.result?.structuredContent).toBeDefined();

    const note = created.response.result?.structuredContent?.note as {
      id: string;
      title: string;
      body: string;
      category: string;
      createdAt: string;
    };
    expect(note.title).toBe("Karachi Foods price list");
    expect(note.category).toBe("follow_up");
    expect(note.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(Number.isNaN(Date.parse(note.createdAt))).toBe(false);

    const listed = await callTool(2, "list_notes", {}, created.notes);
    expect(listed.response.result?.structuredContent?.notes).toEqual([note]);
    expect(listed.response.result?.structuredContent?.nextCursor).toBeNull();
    expect(listed.response.result?.content?.[0]?.text).toMatch(/Found 1 note/);

    const retrieved = await callTool(3, "get_note", { id: note.id }, created.notes);
    expect(retrieved.response.result?.structuredContent?.note).toEqual(note);
    expect(retrieved.response.result?.content?.[0]?.text).toContain("Retrieved note");
  });

  it("paginates notes and deletes only the selected note", async () => {
    const first = await callTool(4, "create_note", {
      title: "First",
      body: "First note",
      category: "call",
    });
    const notes = first.notes;
    const firstNote = first.response.result?.structuredContent?.note as { id: string };
    await callTool(5, "create_note", {
      title: "Second",
      body: "Second note",
      category: "general",
    }, notes);

    const pageOne = await callTool(6, "list_notes", { limit: 1 }, notes);
    expect(pageOne.response.result?.structuredContent?.nextCursor).toBeTruthy();
    const pageTwo = await callTool(7, "list_notes", {
      limit: 1,
      cursor: pageOne.response.result?.structuredContent?.nextCursor,
    }, notes);
    expect((pageTwo.response.result?.structuredContent?.notes as unknown[]).length).toBe(1);

    const deleted = await callTool(8, "delete_note", { id: firstNote.id }, notes);
    expect(deleted.response.result?.structuredContent?.deletedId).toBe(firstNote.id);
    expect(deleted.response.result?.content?.[0]?.text).toContain("Deleted note");
    const missing = await callTool(9, "get_note", { id: firstNote.id }, notes);
    expect(missing.response.result?.isError).toBe(true);
    expect(missing.response.result?.content?.[0]?.text).toContain("List notes");
  });

  it("reports missing notes and rejects invalid inputs", async () => {
    const missing = await callTool(10, "delete_note", {
      id: "00000000-0000-4000-8000-000000000000",
    });
    expect(missing.response.result?.isError).toBe(true);
    expect(missing.response.result?.content?.[0]?.text).toContain("nothing was deleted");

    const invalidCategory = await callTool(11, "create_note", {
      title: "A note",
      body: "Details",
      category: "urgent",
    });
    expect(
      invalidCategory.response.result?.isError ?? Boolean(invalidCategory.response.error),
    ).toBe(true);
    const invalidMessage = invalidCategory.response.result?.content?.[0]?.text
      ?? invalidCategory.response.error?.message
      ?? "";
    expect(invalidMessage).toMatch(/category/i);
    expect(invalidMessage).toMatch(/call|follow_up|general/i);
  });
});
