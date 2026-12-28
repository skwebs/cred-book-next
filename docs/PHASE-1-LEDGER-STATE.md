# Phase 1 — Shared Ledger State Boundary

**Baseline:** `cred-book-same-app-sync-return-navigation.zip`  
**Status:** Implemented in source; dependency-backed TypeScript/build verification pending.

## Changes

- Added `src/ledger-state.ts`, a typed reducer boundary for the app's shared ledger collections: cards, transactions, statements, active/deleted payments, UPI apps, user financial settings (budget, categories, outstanding display mode and payment allocation policy), and the dashboard aggregate snapshot.
- Replaced seven independent `useState` owners in `AppShell` with one `useReducer` state owner.
- Kept compatibility setter functions for existing mutation handlers and route props, minimizing unrelated changes while allowing a controlled migration in later phases.
- Changed bootstrap application to replace all ledger collections in one reducer action, preventing intermediate renders with a mixture of old and new collections.
- Kept the existing dashboard/server aggregate snapshot. Full-cycle aggregates must not be reconstructed from the bounded transaction list.
- Did not change billing-cycle, settlement-date, statement locking, FIFO allocation or budget attribution logic.
- Did not add polling. The existing outbox replay triggers remain online/reconnect and app visibility events.

## Scope boundary

This phase centralizes ownership; it does not yet migrate every mutation to a shared coordinator or make every entity durable in the offline outbox. Existing mutation handlers remain in place for the next phase. Avoid describing this phase as complete end-to-end optimistic synchronization.

## Verification

- `node scripts/test-billing.mjs`: passed all existing billing, statement, HDFC and budget attribution regressions.
- ZIP integrity: verified after packaging.
- `tsc --noEmit`: cannot be treated as a valid project typecheck in this environment because dependencies and React/Node type packages are not installed. The command reports missing modules/types across the project. The environment Node runtime is v22.16.0, below the project engine requirement `>=24.17.0`.
- Production build: not run for the same dependency/runtime constraint.

## Next phase

Implement a single mutation coordinator and migrate transaction mutations first, then cards/payments/settings with per-mutation rollback and server-response reconciliation. Verify endpoint contracts and idempotency before enabling durable automatic retries for non-transaction creates.
