import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

const NOTE_PREFIX = "note:";
const noteCategories = ["call", "follow_up", "general"] as const;

interface Note {
  id: string;
  title: string;
  body: string;
  category: (typeof noteCategories)[number];
  createdAt: string;
}

const noteSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  body: z.string(),
  category: z.enum(noteCategories),
  createdAt: z.string().datetime(),
});

const notePageOutputSchema = z.object({
  notes: z.array(noteSchema),
  nextCursor: z.string().nullable(),
});

const singleNoteOutputSchema = z.object({ note: noteSchema });
const deleteNoteOutputSchema = z.object({ deletedId: z.string().uuid() });

interface Env {
  NOTES: KVNamespace;
}

function createServer(env: Env): McpServer {
  const server = new McpServer({
    name: "stockroom-notes",
    version: "1.0.0",
  });

  server.registerTool(
    "list_notes",
    {
      outputSchema: notePageOutputSchema,
      description:
        "List saved Stockroom account notes. Use this when the user asks what notes exist or wants to find a note before opening it. Returns one page; use the returned nextCursor to continue.",
      inputSchema: {
        limit: z.number().int().min(1).max(100).optional().default(20)
          .describe("Maximum notes to return in this page (1–100; defaults to 20)."),
        cursor: z.string().min(1).max(512).optional()
          .describe("The nextCursor from the previous page, when continuing a list."),
      },
      annotations: { title: "List saved notes", readOnlyHint: true },
    },
    async ({ limit, cursor }) => {
      const page = await env.NOTES.list({ prefix: NOTE_PREFIX, limit, cursor });
      const storedNotes = await Promise.all(
        page.keys.map((key) => env.NOTES.get<Note>(key.name, "json")),
      );
      const notes = storedNotes.filter((note): note is Note => note !== null);
      const nextCursor = page.list_complete ? null : page.cursor ?? null;

      return {
        content: [{ type: "text", text: `Found ${notes.length} note(s) in this page.` }],
        structuredContent: { notes, nextCursor },
      };
    },
  );

  server.registerTool(
    "get_note",
    {
      outputSchema: singleNoteOutputSchema,
      description:
        "Read one saved Stockroom account note by its ID. Use this after list_notes identifies the note the user wants to inspect.",
      inputSchema: {
        id: z.string().uuid().describe("The note ID returned by list_notes or create_note."),
      },
      annotations: { title: "Get a note", readOnlyHint: true },
    },
    async ({ id }) => {
      const note = await env.NOTES.get<Note>(`${NOTE_PREFIX}${id}`, "json");
      if (!note) {
        return {
          content: [{ type: "text", text: `No note was found with ID ${id}. List notes to find a valid ID.` }],
          isError: true,
        };
      }

      return {
        content: [{ type: "text", text: `Retrieved note: ${note.title}.` }],
        structuredContent: { note },
      };
    },
  );

  server.registerTool(
    "create_note",
    {
      outputSchema: singleNoteOutputSchema,
      description:
        "Save a new account note for a Stockroom sales representative. Use this when the user asks to record a customer interaction, request, or follow-up. Choose call for a conversation, follow_up for a future action, or general for other account context.",
      inputSchema: {
        title: z.string().trim().min(1).max(120)
          .describe("Short note title (1–120 characters)."),
        body: z.string().trim().min(1).max(2000)
          .describe("Note details (1–2,000 characters). Include only information the user asked to save."),
        category: z.enum(noteCategories)
          .describe("Note type: call, follow_up, or general."),
      },
      annotations: {
        title: "Create a note",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ title, body, category }) => {
      const note: Note = {
        id: crypto.randomUUID(),
        title,
        body,
        category,
        createdAt: new Date().toISOString(),
      };
      await env.NOTES.put(`${NOTE_PREFIX}${note.id}`, JSON.stringify(note));

      return {
        content: [{ type: "text", text: `Saved note “${note.title}” (${note.id}).` }],
        structuredContent: { note },
      };
    },
  );

  server.registerTool(
    "delete_note",
    {
      outputSchema: deleteNoteOutputSchema,
      description:
        "Permanently delete one saved Stockroom account note by its ID. Use only when the user clearly asks to remove that note; confirm which note first if the target is unclear.",
      inputSchema: {
        id: z.string().uuid().describe("The ID of the note to delete."),
      },
      annotations: {
        title: "Delete a note",
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id }) => {
      const key = `${NOTE_PREFIX}${id}`;
      const note = await env.NOTES.get<Note>(key, "json");
      if (!note) {
        return {
          content: [{ type: "text", text: `No note was found with ID ${id}. List notes to find a valid ID; nothing was deleted.` }],
          isError: true,
        };
      }

      await env.NOTES.delete(key);
      return {
        content: [{ type: "text", text: `Deleted note “${note.title}” (${id}).` }],
        structuredContent: { deletedId: id },
      };
    },
  );

  return server;
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // The handler calls this factory for each request; env stays request-scoped.
    return createMcpHandler(() => createServer(env), { route: "/mcp" })(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
