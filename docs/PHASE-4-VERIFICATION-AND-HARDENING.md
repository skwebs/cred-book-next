# Phase 4 — Verification and Hardening

**Baseline:** `cred-book-phase-3-bootstrap-reconciliation.zip`  
**Status:** Targeted mutation and billing tests pass; full application typecheck/build and browser interaction tests remain environment-blocked.

## Changes

### 1. Stale bootstrap response protection

- Added a mutation epoch to `AppShell`.
- Every coordinator-managed mutation increments the epoch when it starts; transaction create/update/delete paths do the same.
- `loadData()` captures the epoch and whether a mutation is already running before requesting bootstrap data.
- If a mutation was active when the request began, or a mutation starts while the request is in flight, the response is not applied to the shared ledger.
- This prevents a bootstrap snapshot captured before a local write from overwriting the newer optimistic/confirmed state after the mutation lock has already been released.
- A subsequent deliberate refresh can retrieve the current server state.

### 2. Confirmed-write reconciliation safety

- Split persistence failure handling from post-commit reconciliation.
- A rejected API request still rolls back the optimistic mutation.
- Once persistence succeeds, a local reconciliation callback failure no longer rolls back a server-confirmed write.
- Added `onReconcileError` for callers that need to report a local reconciliation problem.
- Notification callbacks are isolated so a toast/UI callback cannot change the persistence result.
- Locks are released on all failure and success paths.

### 3. Focused mutation tests

Added `scripts/test-mutation-coordinator.mjs` and `npm run test:mutations`.

Tests cover:
- Optimistic callback runs synchronously before persistence resolves.
- Duplicate operations using the same lock are rejected.
- Server rejection invokes rollback and releases the lock.
- A post-commit reconciliation exception does not roll back a confirmed server write.
- A notification callback exception does not change a confirmed result.

## Verification results

- `node scripts/test-mutation-coordinator.mjs`: **passed**.
- `node scripts/test-billing.mjs`: **passed** (billing-cycle boundaries, statement totals, HDFC regression and budget attribution).
- `tsc` strict isolated compile of `src/mutation-coordinator.ts`: **passed** as part of the mutation test.
- Full project typecheck: **not verified**. `npm ci --ignore-scripts --no-audit --no-fund` timed out; dependencies were not installed. The available runtime is Node `v22.16.0`, below the package requirement `>=24.17.0`.
- Production Webpack build: **not run** because Next.js dependencies are unavailable and the runtime does not satisfy the project engine requirement.
- Browser-level UI interaction tests: **not run** in this environment.

## Manual verification checklist

1. Create/update/delete a transaction and confirm Dashboard, Transactions and Card Details update immediately.
2. Create/update/delete/restore a payment and verify statement allocations and all dependent totals.
3. Create/update/delete a card and verify active-card and dashboard projections.
4. Change budget, categories, outstanding display mode and payment allocation policy; verify rollback after a simulated API rejection.
5. Start a manual refresh while a mutation is pending; confirm the stale response does not replace the local mutation.
6. Confirm form save returns to the originating route.
7. Repeat with slow network, offline mode and API rejection.

## Scope and limitations

- Same-running-app synchronization uses shared React ledger state; no periodic polling was added.
- The durable IndexedDB outbox remains transaction-only. Card, payment, UPI and settings writes still roll back when their direct API call fails/offline.
- No cross-tab/device event transport was added.
- Existing billing-cycle, settlement-date attribution, immutable billed statement values, FIFO allocation and budget attribution logic were not changed.
