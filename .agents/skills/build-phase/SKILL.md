---
name: build-phase
description: Implement a phase from plan.md as Builder, including tests and verification, without marking the phase complete before Validator approval.
---

# Build Phase

Act in **Builder Mode** (see `GEMINI.md`).

1. **Read `plan.md`**: Identify the requested phase, its scope, architecture, file targets, and acceptance criteria.
2. **Implement the phase**: Build all required functionality completely and cleanly, following the project's conventions and `plan.md`.
3. **Write/update tests**: Add or update unit and integration tests covering normal paths, edge cases, and error handling for the phase.
4. **Run verification**: Run the full test, typecheck, and lint suite (e.g., `npm run typecheck`, `npm test`, `npm run lint`) and ensure all checks pass.
5. **Report your work**:
   - List all created and modified files.
   - Summarize test, typecheck, and lint results.
   - Note any edge cases, assumptions, or follow-up items you noticed.
6. **Do NOT mark the phase complete**: Leave the phase unmarked in `plan.md` until `review.md` is `APPROVED` by the Validator.
