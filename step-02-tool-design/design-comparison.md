# Tool design comparison: retrieving a note

The bad example lives in [`src/bad-tool-example.ts`](src/bad-tool-example.ts). It is intentionally not imported or registered by the live server. The working version is `get_note` in [`src/index.ts`](src/index.ts).

| Choice | Bad example: `get` | Good version: `get_note` |
| --- | --- | --- |
| **Name** | `get` does not say what kind of thing it gets. | `get_note` makes the action and the item clear. |
| **Description** | No description, so the model gets no guidance about what it does or when to call it. | Says it reads one saved account note and when to use it. |
| **Input** | `id` is optional and any string is accepted. It does not explain the expected ID. | Requires an ID in UUID format and describes where to find it. |
| **Output** | Returns an unstructured text fragment, with no clear result shape. | Declares an output schema and returns the note as structured content plus a short text summary. |
| **Safety hint** | No annotations tell the host that this only reads data. | Marks the tool read-only and gives it a human-friendly title. |
| **Failure message** | Missing input gets the vague reply “Can't do that.” | A missing note returns an error and tells the model to use `list_notes` to find a valid ID. |

The good version is more likely to be called correctly because the model can tell what it does, distinguish it from other tools, and see exactly what input it needs. The schema catches malformed IDs, and the description points the model toward the next step when it needs to find a note first. Clear output and annotations also help the host and model interpret the result. These improvements make correct selection more likely, but they cannot guarantee it for every request.
