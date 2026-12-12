# Phase 1 Review — Domain & Utilities

**APPROVED**

**Status:** APPROVED  
**Scope:** `src/types/models.ts`, `src/utils/date.ts`, `src/domain/cycleLogic.ts`, `src/__tests__/date.test.ts`, `src/__tests__/cycleLogic.test.ts`  
**Checks Run:** `npm run typecheck` (passed), `npm test` (2 suites, 19 tests passed)

---

## Blocker

_None._

---

## Major

- [x] 1. **`selectOverflowRecordIds` disagrees with `computeCycleStats` when `targetClasses <= 0`**
   - **Fix:** Added early return `if (targetClasses <= 0) return [];` in `src/domain/cycleLogic.ts` and regression tests for `targetClasses = 0` and `-1` in `src/__tests__/cycleLogic.test.ts`.
   - **File / Context:** `src/domain/cycleLogic.ts` — `computeCycleStats` (lines 48–50) vs `selectOverflowRecordIds` (lines 67–76)
   - **Issue:** `computeDefaultTarget(0)` returns `0`, so `targetClasses === 0` is a reachable domain value. When `targetClasses <= 0`, `computeCycleStats` sets `overflowCount` to `0` (`safeTarget > 0 ? ... : 0`), but `selectOverflowRecordIds` computes `Math.max(0, attendedInCycle.length - Math.max(0, targetClasses))`, which treats every attended record in the cycle as overflow and returns all of their IDs.
   - **Verification steps:**
     1. Add a unit test in `src/__tests__/cycleLogic.test.ts` calling `selectOverflowRecordIds(records, 1, 0)` (and `-1`) with attended records in cycle `1`.
     2. Confirm `selectOverflowRecordIds` returns `[]`, matching `computeCycleStats(records, 1, 0).overflowCount === 0`.

---

## Minor

- [x] 1. **`parseLocalDateKey` silently rolls over invalid calendar dates**
   - **Fix:** Added local component round-trip validation in `src/utils/date.ts` and tests for `'2026-02-30'`, `'2026-02-31'`, and `'2026-13-01'` in `src/__tests__/date.test.ts`.
   - **File / Context:** `src/utils/date.ts` — `parseLocalDateKey` (lines 32–41)
   - **Issue:** The regex only validates the `YYYY-MM-DD` format, not calendar validity. Inputs like `'2026-02-31'` or `'2026-13-01'` silently roll over in `new Date(year, month - 1, day)` (e.g., to March 3 or Jan 1 of the next year) instead of throwing an error.
   - **Verification steps:**
     1. Verify `parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day`, throwing on mismatch.
     2. Add unit tests in `src/__tests__/date.test.ts` asserting `parseLocalDateKey('2026-02-31')` and `parseLocalDateKey('2026-13-01')` throw.

- [x] 2. **`getMonthGrid` docstring does not match 28-cell February grids**
   - **Fix:** Updated JSDoc in `src/utils/date.ts` to `(28, 35, or 42 cells)` and added Feb 2026 (28-cell) and May 2026 (42-cell) tests in `src/__tests__/date.test.ts`.
   - **File / Context:** `src/utils/date.ts` — `getMonthGrid` (lines 112–120)
   - **Issue:** The JSDoc comment states `(35 or 42 cells)`, but a 28-day February starting on Sunday (e.g., February 2026) produces `28` cells (`Math.ceil((0 + 28) / 7) * 7 = 28`).
   - **Verification steps:**
     1. Update the JSDoc to `(28, 35, or 42 cells)` (or pad to 35 if intended), and add a test for Feb 2026 (28 cells) and a 6-row month such as May 2026 or Aug 2026 (42 cells).

- [x] 3. **Missing unit tests for Phase 1 boundary cases**
   - **Fix:** Added unit tests for `combineLocalDateAndTime` out-of-range errors, `selectOverflowRecordIds` tie-breaking, and `computeNotificationPlan` (`scheduleMode: 'custom'`, `windowDays: 0`, and `triggerDate === now`).
   - **File / Context:** `src/__tests__/date.test.ts`, `src/__tests__/cycleLogic.test.ts`
   - **Issue:** Key edge cases lack explicit test coverage:
     - `combineLocalDateAndTime` out-of-range errors (`'24:00'`, `'12:60'`).
     - `selectOverflowRecordIds` tie-breaking when two attended records share the same `date` (falls back to `completedAt`, then `id`).
     - `computeNotificationPlan` with `scheduleMode: 'custom'`, `windowDays: 0`, and `triggerDate.getTime() === now.getTime()` (exact-minute boundary should be skipped).
   - **Verification steps:**
     1. Add tests covering these cases in `src/__tests__/date.test.ts` and `src/__tests__/cycleLogic.test.ts`.
     2. Run `npm test` and confirm all tests pass.

---

## Process Note

- [x] `PLAN.md` already has `- [x] **Phase 1 — Domain & Utilities**` checked off prior to Validator approval. Per `GEMINI.md`, phases should only be marked complete in `PLAN.md` after `review.md` is `APPROVED`.
   - **Fix:** Unchecked Phase 1 in `PLAN.md` (`- [ ]`) pending Validator approval.
