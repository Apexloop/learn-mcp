# Step 00: Readiness Check Notes

## Tool versions
- node: v24.21.0
- npm: 11.19.0
- git: 2.55.0.windows.5
- wrangler: 4.169.1

## Results

| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | Yes | Forked, cloned, committed, tagged and pushed with GitHub Desktop |
| 2. The terminal | Yes | Tool versions OK (Node 24+). Environment variables only last in the terminal session where they are set, so a new window prints nothing |
| 3. Reading TypeScript | Yes | Answered the three checkStock questions from the README |
| 4. HTTP, JSON and APIs | Yes | Ran curl on the GitHub API: status 200, JSON content-type, default_branch is main |
| 5. SQL basics | Yes | The query returns one row: Karachi Foods, 500 |
| 6. Keeping secrets safe | Yes | .dev.vars is in .gitignore. Keys go in .dev.vars locally and in wrangler secret put in production. If a key leaks, rotate it first |
| 7. Working with Claude in a Claude project | Yes / No | Fill in after setting up the project |