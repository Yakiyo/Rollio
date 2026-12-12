# Rollio — Project Rules

- **App identity**: The app name is **Rollio** (package `com.rollio.app`, database `rollio.db`). The repository directory `timr` is only a placeholder folder name.
- **Scope & constraints**: Android-first, 100% offline/local-only app. Do **not** add authentication, cloud sync, backend services, analytics, or Docker unless explicitly requested. Keep v1 strictly minimal.
- **Stack & layout**: Expo SDK 58 + TypeScript + Expo Router. Screens and layouts live in `src/app/`; all other modules live under `src/` with path alias `@/*` → `./src/*`.
- **Local dates only**: Always compute `YYYY-MM-DD` date keys from local `Date` components (`getFullYear`, `getMonth`, `getDate`). Never use `toISOString().slice(0, 10)` for calendar dates, to prevent UTC timezone rollover bugs.
- **Roadmap**: Follow [PLAN.md](./PLAN.md) and check off completed phases as you finish them.
- **Verification**: Run `npm run typecheck` (and `npm test` once Jest tests exist) after making code changes.
