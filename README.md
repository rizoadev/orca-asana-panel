# Asana Issues Panel for Orca

Orca plugin that integrates Asana issue tracking directly into Orca's right sidebar.

## Features
- **Sidebar Integration**: Sits cleanly inside Orca's right sidebar.
- **Project & Status Filter**: View Open, Closed, or All tasks across any Asana project.
- **Search & Filter**: Instant client-side search by title, ID, or assignee.
- **Issue Detail View**: Slideover view with full metadata (Assignee, Due Date, Section, Tags, Markdown description).
- **Two-way Sync**: Mark tasks as Complete / Reopen directly from Orca.
- **Comments & Activity Stream**: Read audit events and user comments; submit new comments directly from the panel.

## Architecture
- `src/panel.tsx`: Declarative UI using Orca components (`Stack`, `Box`, `Button`, `KeyValue`, `Markdown`, `RelativeTime`).
- `src/worker.ts`: Trusted worker handling Asana REST API calls with secure secrets/PAT fallback.
- `src/protocol.ts`: Typed RPC contract between the panel and worker.

## Development
```bash
# Validate plugin
orca plugin check .

# Run test suite
orca plugin test .

# Live development in Orca
orca plugin dev watch .
```
