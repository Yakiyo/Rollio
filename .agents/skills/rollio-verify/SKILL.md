---
name: rollio-verify
description: >-
  Use before finishing a phase, wrapping up a feature, or committing changes in
  Rollio to run automated checks, update PLAN.md progress, and verify Android
  readiness.
---

# Rollio Phase Verification Runbook

Run this checklist before reporting a phase or feature complete.

## Automated Checks

1. **Type-check**:
   ```powershell
   npm run typecheck
   ```
2. **Unit tests** (once Jest is configured in Phase 1+):
   ```powershell
   npm test
   ```
3. **Expo Android config sanity check** (whenever `app.json` or plugins change):
   ```powershell
   npx expo config --type public
   ```

## Hygiene Checks

- Confirm no `toISOString().slice(0, 10)` local-date bugs were introduced.
- Confirm `src/db/*` and `src/notifications/backgroundTask.ts` do not import React or UI modules.
- Confirm no network calls, auth stubs, or Docker files were added.
- Update the phase checklist in `PLAN.md` to reflect completed work.
- Check `git status` to ensure no stray temporary files exist before committing.
