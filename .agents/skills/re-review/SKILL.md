---
name: re-review
description: Verify fixes in review.md as Validator without editing production code, and approve the phase when zero Blocker and Major items remain.
---

# Re-Review

Act in **Validator Mode** (see `GEMINI.md`). **Do NOT edit production code.**

1. **Read `review.md` and `plan.md`**: Review all previously logged findings and the Builder's fix summaries.
2. **Inspect updated code and tests**: Read the modified production files and regression tests to verify every resolved item is genuinely fixed without introducing regressions or new edge cases. Run `npm run typecheck`, `npm test`, and `npm run lint` if needed to confirm.
3. **Update `review.md`**:
   - Confirm verified fixes or reopen/add any remaining or newly discovered issues under `Blocker`, `Major`, or `Minor`.
4. **Approve when ready**:
   - Once zero `Blocker` and zero `Major` items remain, write `APPROVED` at the top of `review.md` and mark the phase complete in `plan.md`.
