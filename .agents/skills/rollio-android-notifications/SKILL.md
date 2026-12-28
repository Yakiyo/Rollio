---
name: rollio-android-notifications
description: >-
  Use when implementing, modifying, or debugging Rollio's local reminder
  notifications, notification action buttons (Attended/Missed), rolling
  scheduler, or Android headless background task (src/notifications/).
---

# Rollio Android Local Notifications

Follow these rules when working on `src/notifications/` or notification triggers.

## Core Design

1. **Android Channel**: Create channel `attendance-reminders` with high importance, default sound, and vibration on startup.
2. **Actionable Category** (`ROLLIO_ATTENDANCE_CHECK`):
   - `MARK_ATTENDED` — label `"Attended"`, `options: { opensAppToForeground: false }`
   - `MARK_MISSED` — label `"Missed"`, `options: { opensAppToForeground: false }`
3. **Deterministic IDs**: Always schedule with identifier `tuition:${tuitionId}:${YYYY-MM-DD}` and trigger `{ type: SchedulableTriggerInputTypes.DATE, date }`.
4. **Payload**: Always attach `{ tuitionId, tuitionName, date, scheduledEndTime }` in `content.data` so late taps still mark the intended class date, not the next day.

## Rolling Window & Suppression

- Compute upcoming unmarked occurrences for the next **14 days** across all tuitions with `reminder_enabled = 1`, skipping any date already present in `attendance_records` and any time already in the past.
- Sort chronologically and cap at **56** scheduled notifications.
- Reconcile the queue on: app startup, `AppState` foreground resume, tuition create/edit/delete, and attendance changes.
- On-time delivery needs `SCHEDULE_EXACT_ALARM`, which the user turns on in Android settings (`OnTimeNotice`). Without it Android may hold reminders for up to an hour. Set the whole queue again when that permission changes and on the first sync of each process: alarms keep their original timing, and revoking the permission deletes them while expo still lists them.
- Whenever a user marks a date (`attended` or `missed`), immediately cancel `tuition:${tuitionId}:${date}` and dismiss any delivered notification for that occurrence.

## Android Background Task Rules

- Register `TaskManager.defineTask(BACKGROUND_NOTIFICATION_TASK, ...)` and `Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK)` at **module top level** in `src/notifications/backgroundTask.ts`, imported once in `index.ts` before `expo-router/entry` (route files load lazily, so `_layout.tsx` never runs headlessly).
- The headless task receives the raw native payload: reminder data is a JSON string in `content.dataString`, not `content.data`.
- Background handler must only call pure logic and `src/db/*` + `expo-notifications` (no React state or UI components).
- Remind the user when testing: interactive action buttons and headless tasks require an **Expo Development Build** (`eas build --profile development` or `npx expo run:android`), not Expo Go.

## Validation

- Run `npm run typecheck`.
- Run `npx expo config --type public` and verify `expo-notifications` plugin and `POST_NOTIFICATIONS` / `RECEIVE_BOOT_COMPLETED` / `SCHEDULE_EXACT_ALARM` permissions are present.
- Run `npm test` to verify `computeNotificationPlan()` filtering, ordering, and 56-item cap.
