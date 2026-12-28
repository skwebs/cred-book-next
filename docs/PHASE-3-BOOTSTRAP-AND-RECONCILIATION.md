# Phase 3 — Bootstrap and Reconciliation Cleanup

**Baseline:** `cred-book-phase-2-mutation-coordinator.zip`  
**Status:** Implemented; dependency-backed typecheck and production build remain pending.

## Changes

### 1. Removed bootstrap reloads from mutation success paths

The generic `perform()` helper no longer invalidates all ledger queries and reloads the complete bootstrap after a successful command. It now reports the result only. The explicit header refresh remains the deliberate full-refresh action, and initial authenticated startup still performs one bootstrap load.

Data-changing operations migrated in this phase no longer depend on `loadData()` to update the UI.

### 2. Migrated remaining ledger settings

Budget, categories, outstanding display mode and payment allocation policy now use optimistic local updates with the shared mutation coordinator.

- UI state changes synchronously before the API request.
- Each setting has its own mutation lock.
- A rejected request restores only the setting that failed.
- Changing payment allocation policy recalculates payment/statement projections locally using the existing `projectPaymentAllocations()` policy, then persists the setting.

### 3. Migrated UPI application mutations

UPI app create, rename and deactivate now update the shared `apps` collection optimistically. New app IDs are reconciled from the API response. A failed request restores the affected app only.

### 4. Migrated statement actions

Statement confirm, lock and unlock now optimistically update the selected statement and payment/statement projection in one shared ledger patch. A rejected request restores the original statement and recalculates the projection.

### 5. Card deletion uses the existing coordinator from Settings

The Settings card-management list now invokes the same card deletion handler used by the card route, avoiding the old `perform()` + bootstrap refresh path.

### 6. Synchronous shared-state reference

The compatibility setters now update `ledgerStateRef` synchronously before dispatching the reducer patch. This ensures a bootstrap arriving during an in-flight mutation can see the latest optimistic state rather than a stale pre-render snapshot.

### 7. Bootstrap protects in-flight mutations

`applyBootstrap()` preserves the collections/settings associated with currently locked mutations while applying unrelated server data. It also preserves the dashboard aggregate snapshot during an in-flight ledger mutation. Pending transaction outbox entries continue to be overlaid after bootstrap; no new offline guarantee is made for cards, payments, UPI apps or settings.

### 8. Offline snapshot preferences

IndexedDB bootstrap snapshot typing and writes now include outstanding display mode and payment allocation policy as well as budget and categories.

## Synchronization behaviour after Phase 3

- Same running app instance: all screens read the same reducer-owned ledger state; optimistic mutations propagate immediately.
- Server persistence: migrated operations call their existing API endpoints in the background after the optimistic patch.
- Full bootstrap: initial login/startup and explicit header refresh only; not a mutation-success side effect.
- Polling: none added. No interval polling is used for same-instance propagation.
- Cross-tab/device updates: not included; would require BroadcastChannel and/or server push (SSE/WebSocket).
- Offline queue: remains transaction-only. Other entities still roll back if their direct API request fails/offline.

## Preserved behaviour

- Existing UI, route structure and return-to-origin navigation.
- Existing API endpoint contracts.
- Billing-cycle boundaries and settlement-date attribution.
- Immutable billed statement amounts and existing statement confirmation semantics.
- Existing FIFO/payment allocation policy implementation.
- Budget statement-month/due-month attribution.

## Verification

- `node scripts/test-billing.mjs`: passed all billing, statement, HDFC and budget-attribution regression tests.
- Static `tsc --noEmit` was attempted. It cannot be considered a valid project typecheck because `node_modules` is absent; React, Next, TanStack Query, router and Node type declarations are unresolved. Remaining diagnostics include dependency-induced JSX/type errors. No new diagnostics were identified in the added mutation helpers beyond these unresolved project dependencies.
- Runtime in this environment: Node v22.16.0; project requires `>=24.17.0`.
- Production build and full UI interaction tests were not run.
- ZIP integrity checked after packaging.

## Next verification step

Install dependencies and run under Node >=24.17.0:

```bash
npm ci
npm run typecheck
npm run build:webpack
npm run test:billing
```

Then manually test settings, UPI app and statement actions from their screens, including API rejection rollback and an explicit bootstrap refresh started while a mutation is pending.
