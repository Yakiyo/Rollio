---
description: Fix Blocker and Major items from review.md
---

Act in **Builder Mode** (see `GEMINI.md`).

1. **Read `review.md` and `plan.md`**: Review all open findings and their context against the phase requirements.
2. **Fix all `Blocker` and `Major` items**: Address every `Blocker` and `Major` finding in `review.md` (as well as any straightforward `Minor` items).
3. **Add regression tests**: Write or update unit/integration tests so each fixed bug or edge case is covered by automated tests.
4. **Run the full suite**: Run `npm run typecheck`, `npm test`, and `npm run lint` and verify all checks pass.
5. **Update `review.md`**: Check off each resolved item (e.g., `- [x]`) and add a concise 1-line summary of the fix next to or under it.
6. **Do NOT self-approve**: Do not write `APPROVED` in `review.md` or mark the phase complete in `plan.md`; hand off to the Validator for `/re-review`.
