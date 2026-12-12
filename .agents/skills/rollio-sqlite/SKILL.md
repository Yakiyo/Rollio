---
name: rollio-sqlite
description: >-
  Use when creating or modifying SQLite tables, migrations, repository functions,
  or cycle-reset logic in Rollio (src/db/).
---

# Rollio SQLite & Cycle Persistence

Follow these invariants whenever touching `src/db/` or attendance/cycle persistence.

## Schema & Connection Rules

1. Database filename is `rollio.db` via `expo-sqlite`.
2. Always enable foreign keys on open: `PRAGMA foreign_keys = ON;`.
3. Keep schema migrations idempotent (`CREATE TABLE IF NOT EXISTS ...`) inside `src/db/database.ts`.
4. **Headless-safe modules**: `src/db/*` must have zero React, Expo Router, or UI imports so Android's headless notification background task can call DB functions directly when the app is terminated.

## Tables

- `tuitions`: `id`, `name`, `color`, `target_classes`, `current_cycle`, `schedule_mode` (`'uniform' | 'custom'`), `uniform_end_time`, `reminder_enabled`, `created_at`
- `tuition_schedules`: `id`, `tuition_id` (FK cascade), `day_of_week` (`0=Sun..6=Sat`), `end_time` (`HH:MM` 24h), `UNIQUE(tuition_id, day_of_week)`
- `attendance_records`: `id`, `tuition_id` (FK cascade), `cycle_number`, `date` (`YYYY-MM-DD` local), `status` (`'attended' | 'missed'`), `completed_at` (ISO or `NULL`), `source` (`'quick_button' | 'notification' | 'calendar'`), `UNIQUE(tuition_id, date)`

## Domain Invariants

- **Never auto-reset cycles**: Reaching `target_classes` marks the cycle complete in UI; `current_cycle` only increments when `startNextCycle(tuitionId, carryOverOverflow)` is explicitly invoked.
- **Overflow carryover**: When `carryOverOverflow === true` and `attendedCount > target_classes`, reassign the newest `attendedCount - target_classes` attended rows in the old cycle to the new `cycle_number` inside a single transaction.
- **Transactional updates**: Creating/updating a tuition and replacing its `tuition_schedules` rows must run inside a single transaction.
- **Preserve cycle on edit**: Updating an existing `attendance_records` row (e.g., `missed` → `attended`) must preserve its existing `cycle_number`; only new rows receive the tuition's `current_cycle`.

## Validation

- Run `npm run typecheck`.
- Run `npm test` (verify cycle math and carryover unit tests pass).
