# Phase 4 Review — UI & Screens

**APPROVED**

**Status:** APPROVED  
**Scope:** `src/theme/colors.ts`, `src/utils/refreshBus.ts`, `src/components/TuitionCard.tsx`, `src/components/WeekdaySchedulePicker.tsx`, `src/components/AttendanceCalendar.tsx`, `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/tuition/form.tsx`, `src/app/tuition/[id].tsx`  
**Checks Run:** `npm run typecheck` (passed), `npm test` (4 suites, 29 tests passed)

---

## Blocker

_None._

---

## Major

_None._

---

## Minor

1. **Midnight rollover while screen remains mounted**
   - **File / Context:** `src/app/index.tsx` (line 45) and `src/components/AttendanceCalendar.tsx` (line 43)
   - **Issue:** `todayDate` / `today` is memoized with an empty dependency array (`useMemo(() => new Date(), [])`), so if the app stays mounted in memory past midnight and resumes, "Today" grouping/ring will remain on the previous day until remount.
   - **Verification steps:** Recompute `todayDate` / `todayKey` on focus/refresh (or derive from a state value updated in `loadData`) if overnight mount freshness is desired.

2. **Unhandled save error feedback in tuition form**
   - **File / Context:** `src/app/tuition/form.tsx` — `handleSave` (lines 97–108)
   - **Issue:** `handleSave` uses `try { ... } finally { setSaving(false); }` without a `catch` block to show an `Alert` if SQLite persistence unexpectedly fails.
   - **Verification steps:** Add a `catch` block displaying an error `Alert` if desired.
