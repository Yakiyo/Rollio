# Rollio — Offline Tuition Attendance Tracker (Implementation Plan)

## Goal & Scope

Build **Rollio**, a minimal, 100% offline-first **Android** mobile app using **React Native + Expo (SDK 58, TypeScript, Expo Router)** that lets a private tutor manage multiple tuitions, track attendance locally on-device, handle makeup classes on any date, and know exactly when each tuition's monthly class cycle is complete so it's time to get paid.

### Core Capabilities (v1 — Strictly Minimal)
1. **Local-Only Storage (`expo-sqlite`)**: Zero login, zero accounts, zero internet required. All tuitions, schedules, and attendance logs live in an on-device SQLite database (`rollio.db`).
2. **Tuition & Flexible Weekly Schedule Management**:
   - Add, edit, and delete tuitions (name, accent color, weekly schedule, target classes per cycle).
   - Pick any combination of weekdays (`Sun`–`Sat`).
   - Set **estimated class end time** as either one shared time for all selected days (`uniform`) or a different end time per weekday (`custom`).
   - Smart default monthly target (`days_per_week × 4`, e.g., 4 days/week → `16` classes, 2 days/week → `8` classes), customizable per tuition.
3. **Class-Count Monthly Cycles**:
   - Counts attended classes toward each tuition's target (e.g., `12 / 16`), regardless of calendar month boundaries or makeup dates.
   - Highlights completion (`16 / 16 — Cycle Complete`) and provides a **"Start New Cycle"** button (never auto-resets, so you don't lose track before getting paid).
   - If extra classes were already taught before resetting (e.g., `17 / 16`), offers a choice to start at `0` or carry over the overflow class(es) to the next cycle.
4. **Instant "Done Today" Marking**:
   - One-tap button on every tuition card (and detail view) that immediately marks today as **Attended**, records the exact press timestamp as completion time, and cancels today's pending reminder notification.
5. **Interactive Calendar (Backfill & Makeup Classes)**:
   - Per-tuition monthly calendar where tapping **any date** (scheduled or unscheduled) lets you mark it **Attended**, **Missed**, or **Clear**.
   - Naturally supports makeup classes (e.g., Monday marked Missed, Tuesday marked Attended → Tuesday increments the cycle count).
6. **Actionable Post-Class Local Notifications (Android)**:
   - Schedules local notifications at each scheduled day's estimated end time (rolling 14-day window).
   - If today's class is already marked before the scheduled end time, today's reminder is cancelled automatically.
   - Notification includes quick-action buttons — **"Attended"** and **"Missed"** — handled silently in the background via Android headless task (`expo-task-manager`) so the tutor can log attendance straight from the notification shade.

### Constraints
- **Target Platform**: Android-first (clean Expo config; no Docker or unnecessary infra).
- **Testing Actionable Notifications**: Core UI, SQLite, calendar, and one-tap marking work in Expo Go, while Android interactive notification action buttons & background headless tasks require an **Expo Development Build** (`eas build --profile development` or local `npx expo run:android` with Android SDK).

---

## Architecture Overview

```mermaid
flowchart TD
    UI["Screens & Components (Expo Router in src/app/)"] --> Hooks["App State / Hooks"]
    Hooks --> DB["SQLite Repository (expo-sqlite)"]
    Hooks --> Notif["Notification Scheduler (expo-notifications)"]
    Notif --> OS["Android Local Notification Queue (14-day rolling window)"]
    OS -->|"Tap Attended / Missed (app closed)"| BGTask["Headless Background Task (expo-task-manager)"]
    OS -->|"Tap Attended / Missed (app open)"| FGListener["Foreground Response Listener"]
    BGTask --> DB
    FGListener --> DB
    BGTask --> Notif
    FGListener --> Hooks
```

### SQLite Schema (`rollio.db`)

```mermaid
erDiagram
    TUITIONS ||--o{ TUITION_SCHEDULES : "has weekly"
    TUITIONS ||--o{ ATTENDANCE_RECORDS : "logs"

    TUITIONS {
        text id PK
        text name
        text color
        integer target_classes
        integer current_cycle
        text schedule_mode "uniform | custom"
        text uniform_end_time "HH:MM or null"
        integer reminder_enabled "0 | 1"
        text created_at
    }

    TUITION_SCHEDULES {
        integer id PK
        text tuition_id FK
        integer day_of_week "0=Sun..6=Sat"
        text end_time "HH:MM (24h)"
    }

    ATTENDANCE_RECORDS {
        integer id PK
        text tuition_id FK
        integer cycle_number
        text date "YYYY-MM-DD local"
        text status "attended | missed"
        text completed_at "ISO timestamp or null"
        text source "quick_button | notification | calendar"
    }
```

### Key Technical Decisions
- **Local Date Keys (`YYYY-MM-DD`)**: Generated from local `Date` (`getFullYear / getMonth / getDate`), never UTC ISO slicing, avoiding midnight timezone bugs.
- **Deterministic Notification IDs**: Each scheduled reminder uses ID `tuition:${tuitionId}:${YYYY-MM-DD}` with `SchedulableTriggerInputTypes.DATE`. Marking attendance on a date immediately cancels that single notification without affecting future weeks.
- **Rolling 14-Day Queue**: Reconciled on app startup/foreground, tuition edits, and attendance changes. Caps chronologically at 56 upcoming reminders.
- **Lightweight Custom Calendar**: Built directly in React Native (~150 lines) tailored to Rollio's visual states (current-cycle attended, past-cycle attended, missed, scheduled weekday dot, today ring).

---

## Planned Directory Structure (`src/`)

Expo Router is configured with `src/app/` as the routes root (`@/*` maps to `./src/*`). The app entry is `index.ts`, which registers the headless notification task before loading the router; route files load lazily, so the task cannot be registered from `_layout.tsx`.

```text
src/
├── app/
│   ├── _layout.tsx                 # Root stack, DB init & notification listeners
│   ├── index.tsx                   # Home screen (Scheduled Today + Other Tuitions + Done Today)
│   └── tuition/
│       ├── [id].tsx                # Tuition detail, cycle progress, interactive calendar, day action bar
│       └── form.tsx                # Add / Edit tuition modal (name, color, weekly schedule, target, reminders)
├── components/
│   ├── RegisterCard.tsx            # Current cycle as date-stamped slots + compact slot strip
│   ├── TuitionViews.tsx            # Home: card for today's unmarked classes, compact row for the rest
│   ├── AttendanceCalendar.tsx      # Selected-day actions (Attended/Missed/Clear) + monthly grid
│   ├── ScheduleEditor.tsx          # 7-day toggles + shared or per-day end times
│   ├── TimeField.tsx               # Native time picker (HTML time input on web)
│   ├── Sheet.tsx, UndoBar.tsx      # Confirmation sheet, undo notice
│   └── Button.tsx, IconButton.tsx, Icon.tsx
├── hooks/                          # useTodayKey (midnight-safe), useUndoableAttendance
├── services/
│   └── attendanceService.ts        # Mark/clear/undo a day and keep reminders in sync
├── db/
│   ├── database.ts                 # Singleton expo-sqlite setup & schema migrations (safe for headless task)
│   ├── tuitionRepo.ts              # Tuition CRUD + startNextCycle (with optional overflow carryover)
│   └── attendanceRepo.ts           # Attendance upsert/clear/query by tuition, month, and cycle
├── domain/
│   └── cycleLogic.ts               # Pure cycle stats, default target, 14-day notification plan computation
├── notifications/
│   ├── constants.ts                # Category ID, action IDs, Android channel ID, task name, ID builder
│   ├── notificationService.ts      # Permission/channel/category setup, reconcile scheduler, action handler
│   └── backgroundTask.ts           # Top-level TaskManager.defineTask + Notifications.registerTaskAsync
├── theme/
│   ├── colors.ts                   # Light/dark tokens & 8 tuition accent colors
│   └── layout.ts                   # Type scale, spacing, shared layout
├── types/
│   └── models.ts                   # Core TypeScript types & form drafts
├── utils/
│   └── date.ts                     # Local YYYY-MM-DD helpers, 12h formatting, month grid generator
└── __tests__/
    ├── date.test.ts                # Unit tests for local date/time utilities
    └── cycleLogic.test.ts          # Unit tests for cycle math & notification planning
```

---

## Implementation Checklist (For Upcoming Sessions)

- [x] **Phase 0 — Project Setup**: Scaffold Expo TypeScript template (`src/app/`), configure Android `app.json` + plugins for **Rollio**, install `expo-sqlite`, `expo-notifications`, `expo-task-manager`, `expo-haptics`, `@react-native-community/datetimepicker`, add `PLAN.md`, workspace rule/skills, and initialize Git repo.
- [x] **Phase 1 — Domain & Utilities**: Implement `src/types/models.ts`, `src/utils/date.ts`, `src/domain/cycleLogic.ts`, plus Jest unit tests.
- [x] **Phase 2 — Local SQLite Layer**: Implement `src/db/database.ts`, `src/db/tuitionRepo.ts`, and `src/db/attendanceRepo.ts`.
- [x] **Phase 3 — Local Notifications & Background Actions**: Implement `src/notifications/constants.ts`, `notificationService.ts`, and `backgroundTask.ts` (Android notification channel, `Attended`/`Missed` category actions, 14-day rolling scheduler).
- [x] **Phase 4 — UI & Screens**: Implement `src/theme/colors.ts`, `TuitionCard`, `WeekdaySchedulePicker`, `AttendanceCalendar`, `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/tuition/form.tsx`, and `src/app/tuition/[id].tsx`.
- [ ] **Phase 5 — Verification**: Run `npx tsc --noEmit`, unit tests, and manual verification on an Android device/emulator (including actionable notifications in a Development Build).
  - Done: typecheck, lint, unit tests, Android JS bundle, manifest permissions, main flows in a browser.
  - Done on a Galaxy A24 (Android 17, development build, 2026-12-28): all "Manual Android Flows", with Attended / Missed pressed while the app process was stopped. Overflow was checked at `4 / 3` with carry-over, not `17 / 16`.
  - On-time reminders: Android may hold reminders for up to 1 hour unless the user allows "Alarms & reminders" (`SCHEDULE_EXACT_ALARM`), offered on the add/edit screen. Once allowed on the A24, all queued reminders became exact and a test one arrived about 1 second after class end with the app closed.
  - Remaining: Validator review. Not tested on a device: reminders after a phone reboot, turning the alarm permission off again, and a standalone (release) build.

---

## Verification Checklist

1. **TypeScript Check**: `npx tsc --noEmit`
2. **Unit Tests**: `npm test` (date utilities, cycle overflow/reset logic, notification plan generation)
3. **Manual Android Flows**:
   - Add Tuition A (4 days/wk, same end time → auto target `16`) and Tuition B (2 days/wk, custom end times → auto target `8`).
   - Tap **"Done Today"** → verifies timestamp recorded, count increments, persists across app restart.
   - Use Calendar to mark Monday **Missed** and Tuesday **Attended** → verifies makeup class increments cycle count.
   - Reach `16 / 16` → verify "Cycle Complete" indicator, test `17 / 16` overflow reset choice.
   - Test scheduled reminder notification (Development Build) → tap **"Attended"** / **"Missed"** from notification shade; also verify marking early suppresses the reminder.
