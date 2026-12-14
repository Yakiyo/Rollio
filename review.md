# Phase 2 Review — Local SQLite Layer

**APPROVED**

**Status:** APPROVED  
**Scope:** `src/db/database.ts`, `src/db/tuitionRepo.ts`, `src/db/attendanceRepo.ts`, `src/__tests__/dbRepos.test.ts`  
**Checks Run:** `npm run typecheck` (passed), `npm test` (3 suites, 23 tests passed)

---

## Blocker

_None._

---

## Major

_None._

---

## Minor

1. **`updateTuition` existence check runs outside the write transaction**
   - **File / Context:** `src/db/tuitionRepo.ts` — `updateTuition` (lines 184–223)
   - **Issue:** `getTuitionById(id)` is called before `db.withExclusiveTransactionAsync(...)`. If the tuition were deleted concurrently between the check and the transaction, `INSERT INTO tuition_schedules` would hit a foreign-key error instead of returning `null`. (Low practical impact in single-user local SQLite.)
   - **Verification steps:** Move the `SELECT id FROM tuitions WHERE id = ?` check inside `withExclusiveTransactionAsync` if hardening concurrency later.

2. **Minor test coverage additions for `tuitionRepo`**
   - **File / Context:** `src/__tests__/dbRepos.test.ts`
   - **Issue:** `normalizeSchedules` deduplication of duplicate `dayOfWeek` entries in a draft and multi-tuition ordering in `listTuitions()` do not have dedicated assertions.
   - **Verification steps:** Add assertions for duplicate `dayOfWeek` deduplication and multi-tuition `listTuitions()` ordering.
