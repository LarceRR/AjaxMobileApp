# GitHub Copilot instructions

Before changing code, read and follow:

- `AGENTS.md` — repository-wide contributor and AI-agent rules.
- `docs/PROJECT_CONTEXT.md` — confirmed product scope, technical facts, and open decisions.
- `docs/ARCHITECTURE.md` — source layout, dependency boundaries, SwiftUI state, concurrency, and testing conventions.

These documents are the single source of truth. Do not invent backend contracts, device integrations, screens, or persistence requirements. Prefer native SwiftUI and Apple frameworks, inspect the current code before editing, and verify changes with the available xtool/build/test workflow.
