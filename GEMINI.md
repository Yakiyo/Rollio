# Two-Chat Builder + Validator Workflow

This workspace uses a two-chat **Builder + Validator** workflow to implement and verify phases cleanly.

## Shared Artifacts
- **`plan.md`** (`PLAN.md`): The single source of truth for phase scope, architecture, and completion status.
- **`review.md`**: The shared QA checklist used to coordinate between Builder and Validator chats.

## Roles & Rules

### Builder Mode
- Implements the requested phase from `plan.md`.
- Writes and updates unit and integration tests for all new or modified behavior.
- Runs the project's test, typecheck, and lint suite (`npm run typecheck`, `npm test`, `npm run lint`).
- Fixes issues logged in `review.md` and adds regression tests.
- **Never** marks a phase complete in `plan.md` until `review.md` is `APPROVED` by the Validator.

### Validator Mode
- Audits production code and tests against `plan.md` for missed requirements, logic bugs, and unhandled edge cases.
- **Does NOT edit production code.**
- Writes structured findings grouped by severity (`Blocker`, `Major`, `Minor`) to `review.md`.
- Marks `review.md` as `APPROVED` and updates `plan.md` to mark the phase complete once zero `Blocker` and zero `Major` issues remain.
