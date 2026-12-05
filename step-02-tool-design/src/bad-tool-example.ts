import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * Intentionally poor teaching example. This file is not imported by index.ts,
 * so the tool is never registered in the live server.
 */
export function registerBadGetNoteExample(server: McpServer): void {
  server.registerTool(
    "get",
    {
      inputSchema: {
        id: z.string().optional(),
      },
    },
    async ({ id }) => ({
      content: [{
        type: "text",
        text: id ? `Result: ${id}` : "Can't do that.",
      }],
    }),
  );
}
