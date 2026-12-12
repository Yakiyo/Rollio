# Rollio

Offline-first Android mobile app (React Native + Expo) for tracking private tuition attendance, class-count monthly cycles, makeup classes via calendar, and post-class actionable reminder notifications.

See [PLAN.md](./PLAN.md) for the full architecture, SQLite schema, and implementation roadmap.

## Quick Start

```bash
npm install
npm run start
```

- Run on Android: `npm run android`
- Type-check: `npm run typecheck`

> **Note on Notification Action Buttons:** Interactive `Attended` / `Missed` buttons on Android notifications require an Expo Development Build (`eas build --profile development` or `npx expo run:android`).
