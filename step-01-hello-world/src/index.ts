import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

function createServer(): McpServer {
  const server = new McpServer({
    name: "stockroom-hello-world",
    version: "1.0.0",
  });

  server.registerTool(
    "greet",
    {
      description: "Return a friendly greeting for the supplied person's name.",
      inputSchema: {
        name: z.string().min(1).describe("The name of the person to greet."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ name }) => ({
      content: [{ type: "text", text: `Hello, ${name}! Welcome to Stockroom.` }],
    }),
  );

  server.registerTool(
    "get_time",
    {
      description:
        "Return the current date and time in an optional IANA time zone. Defaults to UTC.",
      inputSchema: {
        timezone: z
          .string()
          .optional()
          .describe("An IANA time zone such as America/Denver. Defaults to UTC."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ timezone }) => {
      const timeZone = timezone ?? "UTC";
      try {
        const formattedTime = new Intl.DateTimeFormat("en-US", {
          dateStyle: "full",
          timeStyle: "long",
          timeZone,
        }).format(new Date());

        return {
          content: [{ type: "text", text: `The current time in ${timeZone} is ${formattedTime}.` }],
        };
      } catch {
        return {
          content: [{ type: "text", text: `Invalid IANA time zone: ${timeZone}.` }],
          isError: true,
        };
      }
    },
  );

  return server;
}

const handler = createMcpHandler(createServer, { route: "/mcp" });

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
