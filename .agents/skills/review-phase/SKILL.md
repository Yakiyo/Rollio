---
name: review-phase
description: Audit a phase implementation and tests against plan.md as Validator without editing production code, and log findings to review.md.
---

# Review Phase

Act in **Validator Mode** (see `GEMINI.md`). **Do NOT edit production code.**

1. **Read `plan.md`**: Review the target phase's requirements, scope, architecture, and acceptance criteria.
2. **Inspect the code and tests**: Read the actual implementation and test files for the phase. Run the test/typecheck/lint suite if helpful to verify behavior.
3. **Hunt for gaps and edge cases**:
   - Missed or partially implemented requirements from `plan.md`
   - Logic bugs and incorrect state transitions
   - Unhandled edge cases: empty/null/undefined inputs, boundary values, race conditions, error/rollback paths, permissions, and local-date/timezone handling
   - Missing or weak unit/integration test coverage
4. **Write findings to `review.md`**:
   - Group numbered findings by severity: `Blocker`, `Major`, `Minor`.
   - For each finding, include:
     - **File path** and **function/line context**
     - **Issue** description
     - **Verification steps** (how to reproduce or confirm the fix)
5. **Approve if clean**:
   - If zero `Blocker` and zero `Major` findings exist, write `APPROVED` at the top of `review.md` and mark the phase complete in `plan.md`.
