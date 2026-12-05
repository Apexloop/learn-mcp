https://learn-mcp-step-02.huzaifa-fde.workers.dev/mcp

# Step 02: Designing Good Tools

## Done when
Done when the model picks the right notes tool each time in Claude and ChatGPT, and notes are kept in KV instead of the Worker's memory.

## What I built
A notes server for Stockroom's sales reps with four tools, deployed as the Worker `learn-mcp-step-02`:
- `list_notes`: lists notes, one page at a time (limit 1-100, default 20, with a `cursor` for the next page).
- `get_note`: reads one note by its ID.
- `create_note`: saves a note with a title (1-120 characters), a body (1-2,000 characters) and a category (`call`, `follow_up` or `general`).
- `delete_note`: permanently deletes one note by its ID.

Notes are stored in Cloudflare Workers KV (binding `NOTES`) under keys like `note:<uuid>`.

## Why KV and not a variable
Cloudflare can run many copies of the Worker and stop or replace them at any time. A variable would lose the notes, or each copy would hold a different set. KV is one store that every copy can read, so the notes survive. The downside is that KV is eventually consistent: a new note can take up to about a minute to appear everywhere, so a list right after a create may miss it.

## Design choices
- **Descriptions say when to use each tool.** For example, `get_note` says to use it after `list_notes`, and `delete_note` says to use it only when the user clearly asks and to confirm the target if unclear. The model only sees names, descriptions and schemas, so these are the real interface.
- **Tight schemas.** The category is an enum, IDs must be UUIDs, and title and body have length limits. A bad call fails early and clearly.
- **IDs are made by the server** with `crypto.randomUUID()`, so the model can't invent an ID or overwrite another note.
- **Small results.** `list_notes` is paginated instead of returning everything.
- **Structured output plus text.** Every tool returns `structuredContent` with an output schema, and a short text sentence.
- **Recoverable errors.** A missing note returns `isError: true` with a hint ("List notes to find a valid ID") instead of throwing. `delete_note` says nothing was deleted.

## Annotations
`list_notes` and `get_note` are `readOnlyHint: true`, so a client can treat them as safe. `delete_note` is `destructiveHint: true`, so a client can ask for confirmation. `create_note` is not read-only and not destructive. Each tool also has a title.

## Good design vs bad design
I wrote a deliberately bad tool in a separate file and did not register it. It had a vague name, a loose schema and no description. The model would pick it wrongly or pass bad input. The comparison is in DESIGN-COMPARISON.md.

## How I tested
- `npm test` and `npm run typecheck` both pass with no errors.
- In Claude I created a note, listed notes, opened one, asked for a missing note, deleted one and listed again. [Say whether the model picked the right tool each time.]
- [ChatGPT: say what you tested and whether anything behaved differently.]
- Screenshots are in this folder as `claude.png` and `chatgpt.png`.

## What went wrong

- Creating the KV namespace and deploying were run in my own terminal, not in Codex.

## How to run, test and deploy
- `npm install`
- `npm run dev` to run locally
- `npm test` and `npm run typecheck` to check it
- `npm run deploy` to publish it

## Known limits
- No sign-in yet, so anyone with the URL can read, create and delete notes.
- KV is eventually consistent, so a list can be briefly out of date.
- `list_notes` returns notes in key order, not newest first.
- The handler is created inside `fetch` on each request, because the tools need the request's `env`. It is still stateless: nothing is kept between requests.