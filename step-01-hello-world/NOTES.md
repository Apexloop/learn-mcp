https://learn-mcp-step-01.huzaifa-fde.workers.dev/mcp
Step 01: Hello World MCP server
Overview

This step is a minimal MCP server hosted on Cloudflare Workers, with two tools:

greet accepts a name and returns "Hello, <name>! Welcome to Stockroom."
get_time returns the current date and time for a time zone I pass in, and falls back to UTC when I don't pass one.

I hooked the server up to both Claude and ChatGPT. The screenshots of each one calling greet are in this folder.

Design decisions
Shared handler, new server per request. The handler only translates web requests into MCP calls, so one instance is enough. A new server is built for every request so no state carries over between calls, as the stateless spec expects.
UTC as the default time zone. If no zone is supplied, get_time answers in UTC, so the result is always predictable.
Readable errors for bad time zones. An invalid zone returns a clear message with isError: true. The model can see what went wrong and retry, and the server doesn't crash.
Read-only hints. Both tools are marked readOnlyHint: true, since they only return text and never change anything.
Type-check only with noEmit. TypeScript just checks my code for errors, while Wrangler handles bundling and running. Each tool has its own job.
Concurrency test. The test fires 20 greet calls at once and checks that every reply contains its own name. That shows simultaneous requests don't get mixed up.
Commands
npm install: installs dependencies
npm run dev: runs the Worker locally
npm test: runs the Vitest tests
npm run typecheck: generates the Cloudflare types, then runs TypeScript
npm run deploy: publishes the Worker to Cloudflare
Notes

The README mentions the Workers test pool, but I used plain Vitest and imported the worker straight into the tests. All tests pass.