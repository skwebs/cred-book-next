# Phase 2 — Central Mutation Coordinator

**Baseline:** `cred-book-phase-1-shared-ledger-state.zip`  
**Status:** Implemented for transaction, card and payment CRUD paths; full application typecheck/build remains pending.

## What changed

### 1. Shared coordinator

Added `src/mutation-coordinator.ts` with a single lifecycle contract:

1. Acquire a per-record (or financial-ledger) lock.
2. Apply the optimistic UI patch synchronously.
3. Persist through the existing API/outbox path.
4. Reconcile server-generated IDs/fields.
5. Roll back only the affected record/projection when the request is rejected.
6. Release the lock in all cases.

The success callback is deliberately outside the persistence failure boundary: a notification/state callback cannot cause a server-confirmed write to be rolled back.

### 2. Cards

- Card create/update and card removal now use the shared coordinator.
- The local card list, dashboard card list and active-card reference update immediately.
- Failure restores only the affected card rather than replacing captured whole card/dashboard arrays.
- Create responses reconcile the temporary ID to the server ID.

### 3. Payments

- Payment create/update/delete/restore use the shared coordinator.
- A single `payment-ledger` lock serializes allocation-affecting operations so two concurrent payment mutations cannot calculate allocations from the same stale projection.
- Payment, deleted-payment and statement projections are committed together through one ledger reducer `patch` action.
- Projection calculations continue to use the existing `projectPaymentAllocations()` policy; statement billing formulas and immutable billed amounts are unchanged.
- Failure recomputes the projection from the latest local ledger state after removing/reinstating only the affected payment.

### 4. Transactions

- Transaction create/update applies the source-list and financial projection updates before awaiting IndexedDB persistence.
- Transaction deletion from both route and context-menu entry points now updates the UI before IndexedDB persistence.
- Existing transaction outbox delivery, attachment handling and temporary-ID reconciliation are retained.
- If local enqueue fails, the transaction change is reverted.

### 5. State reducer

Added an atomic `patch` action to `src/ledger-state.ts`. It allows payment allocation outputs (active payments, deleted payments and statements) to be committed in one reducer transition.

## Deliberate scope boundaries

- This phase does **not** claim universal offline support. The existing durable outbox remains transaction-only. Card and payment mutations still require a successful online API request; a rejected/offline request rolls back the optimistic change.
- UPI-app changes, settings changes and statement actions still use the legacy `perform()` flow. That flow may perform a full bootstrap refresh. They are explicitly left for Phase 3, after their API response contracts and local projection requirements are mapped.
- The explicit header refresh action remains available. No periodic polling was introduced.
- No WebSocket/SSE or cross-device synchronization was added. The target remains immediate propagation inside the same running app instance.
- Navigation return-to-origin logic is retained without redesign.

## Verification

- `node scripts/test-billing.mjs`: passed all existing billing, statement, HDFC and budget attribution regressions.
- `src/mutation-coordinator.ts` compiled independently with strict TypeScript settings and its focused runtime tests passed for optimistic application, server reconciliation, rejection rollback and duplicate lock prevention.
- ZIP integrity checked after packaging.
- Full project `tsc --noEmit` was attempted but cannot be considered a valid project typecheck: `node_modules` is absent, so React/Next/TanStack/Node and other declared modules/types are unresolved. The environment runtime is Node v22.16.0, below the declared `>=24.17.0` engine. Production build was not run.

## Next phase — Bootstrap and remaining mutation cleanup

1. Replace mutation-success bootstrap reloads in `perform()` with record/projection-specific updates where the API contract permits.
2. Migrate UPI apps, budget/categories, display/allocation settings and statement actions to the coordinator.
3. Add pending local overlay/reconciliation for bootstrap so it cannot overwrite a local transaction mutation.
4. Verify transaction outbox rollback under concurrent edits and ensure server idempotency/version semantics before expanding retry to other entities.
5. Run full typecheck and Webpack production build under Node >=24.17.0 with dependencies installed.
