# Cred Book — Same-App State Synchronization Audit & Implementation Blueprint

**Audit baseline:** `cred-book-same-app-sync-return-navigation.zip`  
**Audit date:** 2026-11-25  
**Scope:** Immediate propagation across screens in the same running Cred Book application; background persistence to the API; preserve existing UI, billing rules, settlement-date attribution, statement ledger and FIFO payment allocation.

## Executive finding

Cred Book already has a shared `AppShell` that owns the primary React state and provides route data through `AppRouteContextProvider`. Therefore, the main issue is not that every screen has a completely independent store. The issue is that **mutations do not consistently update the same set of authoritative data and derived projections through one lifecycle**.

The application currently combines:

- AppShell React state (`cards`, `txns`, `payments`, `deletedPayments`, `statements`, `dashboard`, `apps`, settings)
- TanStack Query cache for the bootstrap request
- IndexedDB bootstrap snapshot, local records and outbox
- separate mutation implementations for transactions, cards, payments and generic settings
- API bootstrap responses that can replace several local state collections

These representations are not consistently reconciled. The result can be a screen or summary showing stale values even though another part of the UI has already changed.

## 1. Existing architecture observed

### 1.1 Shared React owner already exists

`src/App.tsx` contains `AppShell`, owns the principal data state and supplies route content/data through `AppRouteContextProvider`. The legacy route pages consume the context and the view props created by `AppShell`. This is a useful existing foundation and should be preserved.

### 1.2 TanStack Query is not the authoritative ledger store

The bootstrap query (`queryKeys.bootstrap`) is fetched in `loadData()`. The returned bootstrap is copied into multiple React state setters by `applyBootstrap()`. TanStack Query therefore acts primarily as a bootstrap fetch/cache layer, while the rendered application reads AppShell React state.

### 1.3 IndexedDB has broader schema than the active sync processor

`src/data-cache.ts` defines local records and outbox entities for `transaction`, `payment`, `card`, `upi-app` and `setting`. However, `syncTransactionOutbox()` in `src/App.tsx` explicitly skips every outbox entity except `transaction`. Card/payment mutations currently bypass this outbox and call the API directly.

## 2. Root causes and concrete findings

### Finding A — Mutation lifecycle differs by entity

- Transaction create/update writes to IndexedDB/outbox, then updates React state and starts background delivery. The current code awaits `enqueueLocalMutation()` before calling `setTxns()`, so IndexedDB latency delays the visible optimistic update.
- Transaction delete similarly awaits IndexedDB enqueue before updating `txns`.
- Card create/update updates `cards`, `dashboard.cards` and possibly `activeCard` directly, then sends a direct API request.
- Payment create/update calls `applyPaymentProjection()` and sends a direct API request.
- Payment delete/restore use another direct request path and set the global `busy` flag.
- Generic settings/UPI operations use `perform()`, which performs an API request, invalidates queries and reloads the entire bootstrap. They are not optimistic.

**Impact:** The same conceptual operation has different UI timing, offline behaviour, rollback semantics and projection updates depending on its entity and entry point.

### Finding B — Financial data has multiple mutable representations

The application stores both source records and derived/server snapshots:

- `cards` and `dashboard.cards`
- `txns` and `dashboard.latest`
- `payments`, `deletedPayments` and `statements`
- dashboard aggregates and card-level cycle/dues aggregates

Mutation functions manually update some of these copies. For example, transaction outbox delivery/rollback explicitly patches `txns`, `dashboard.latest`, `cards` and `dashboard.cards`; card save separately patches `cards`, `activeCard` and `dashboard.cards`; payment save recalculates payment and statement projections.

**Impact:** A mutation can update one representation but miss another. Manually maintaining duplicated derived values is a primary source of inconsistent screens.

### Finding C — Bootstrap refresh replaces unrelated local state

`applyBootstrap()` replaces several collections and settings at once. `loadData()` calls it for a full bootstrap response and then overlays only pending transaction records. There is no equivalent overlay/reconciliation for pending card, payment, UPI-app or setting mutations.

`perform()` calls `invalidateQueries()` and then `loadData()` after generic mutations. This creates an unnecessary full-bootstrap dependency and can replace current state instead of reconciling only the affected record.

**Impact:** A full refresh can overwrite a newer local optimistic state or create temporary cross-screen inconsistency. It is not a suitable mutation-success mechanism.

### Finding D — Offline outbox support is transaction-only in practice

Although the IndexedDB schema supports multiple entity types, the active delivery loop filters with `operation.entity !== 'transaction'`. Payments/cards/settings are direct API calls and do not have durable offline mutation replay in this implementation.

**Impact:** Offline guarantees differ by entity. Do not describe the current system as a universal offline-first outbox.

### Finding E — Mutation concurrency/rollback is inconsistent

`mutationLocksRef` is used by transaction/card/payment create/update paths, but payment delete/restore and card deletion do not use the same per-record lock. Some operations use `busy`, others intentionally do not. Rollbacks in several functions restore captured whole arrays (`payments`, `cards`, `dashboard`) rather than reversing only the failed operation against the latest state.

**Impact:** Concurrent changes can be overwritten by a rollback based on an old snapshot. A failed request must not undo a separate successful mutation.

### Finding F — Navigation return behaviour is already partially implemented

`finishFormNavigation()` uses modal browser history first, then a `returnTo` path, then a feature fallback. The form save functions call it after their optimistic updates. This should be retained; the audit does not justify redesigning navigation. It still needs regression testing for modal and full-page modes, including query/hash and scroll restoration.

## 3. Target architecture

Keep the current AppShell/router/UI structure. Introduce a typed ledger state boundary and a centralized mutation coordinator rather than replacing the whole application or adding another state library by default.

```text
AppShell / existing React Router
          |
    LedgerStateProvider (single client authority)
          |
   +------+-------------------------------+
   |                                      |
Source records                       Derived selectors
cards / transactions                 dashboard totals
payments / statements                card balances & dues
apps / settings                      payment allocations
   |                                      |
   +------------------+-------------------+
                      |
              Mutation Coordinator
                      |
       1. Apply optimistic patch immediately
       2. Persist mutation + local record to IndexedDB
       3. Send API request in background
       4. Reconcile server result by mutation ID/entity ID
       5. Roll back only that mutation on rejection
                      |
               API / NeonDB
```

### State ownership rules

1. Source records are authoritative in the running client: cards, transactions, payments, deleted payments, UPI apps and user settings.
2. Do not independently mutate duplicated dashboard/card aggregate snapshots when those values can be derived from source records and established server aggregate inputs.
3. Preserve server-provided full-cycle aggregates where the API intentionally returns totals based on a complete ledger while the client transaction list is bounded. Do not recompute a complete-cycle total from an incomplete transaction page.
4. Payment allocation and statement projection must continue to use the existing `projectPaymentAllocations()` policy and existing immutable billed-statement rules. This refactor must not alter financial formulas.
5. Route pages must consume selectors/context from the same provider. No page-specific copies of financial source data.

## 4. Mutation lifecycle contract

Every create/update/delete/archive/restore operation should use the same contract:

1. Validate input before dispatch.
2. Generate a stable `clientMutationId` and entity-local optimistic ID when needed.
3. Capture the minimum previous value/patch required for rollback; do not capture and later restore entire unrelated collections.
4. Apply the optimistic source-record patch synchronously to the shared state. The UI must not wait for IndexedDB or network I/O.
5. Persist the local record and outbox operation in one IndexedDB transaction. If local persistence fails, surface that failure and apply a controlled rollback; do not silently claim offline durability.
6. Send the API request asynchronously. Use server-supported idempotency for create operations before automatic retry is enabled.
7. Reconcile the returned server ID/normalized fields into the matching record by `clientMutationId`; do not replace the whole bootstrap.
8. On definitive rejection, reverse only the matching mutation. If a newer mutation has since changed that entity, rebase the rollback rather than restoring an old whole-array snapshot.
9. Remove the outbox item only after server confirmation or an explicit terminal rejection policy.
10. Derive dependent values from the updated source records/projection in the same state transition.

### Ordering and concurrency

- Serialize mutations per entity ID when ordering matters (e.g. create then update/delete the same record).
- Allow independent entities to save concurrently.
- For create operations, use an idempotency key recognized by the server before retrying after ambiguous network failures.
- For updates/deletes, use server version/updated-at preconditions if available; otherwise document last-write-wins behaviour and avoid automatic replay that can overwrite newer server data.
- A failed operation must not roll back unrelated successful operations.

## 5. Cross-screen immediate update behaviour

Within one running SPA instance, immediate propagation must be entirely local:

- A mutation dispatch updates the provider/store once.
- All route pages re-render from the same state/selectors.
- Dashboard, card detail, transactions and payment views derive from that state.
- No polling, manual refresh, route remount or full bootstrap fetch is required after a successful mutation.

This scope does **not** imply instant updates in another browser tab/device. That would require a separate cross-context mechanism such as `BroadcastChannel` for tabs and SSE/WebSocket for remote clients. Those are explicitly out of scope unless requested.

## 6. TanStack Query, IndexedDB and server responsibilities

| Layer | Target responsibility | Must not do |
|---|---|---|
| Shared ledger state | Immediate visible source records and derived selectors | Wait for network before rendering |
| TanStack Query | Initial bootstrap, explicit server reads, request lifecycle | Become a second competing source of truth |
| IndexedDB | Durable local records, mutation outbox, sync metadata | Independently drive different screen copies |
| Mutation coordinator | Optimistic patches, persistence, delivery, reconciliation, rollback | Replace whole application state after each write |
| API/database | Validate, authorize, persist, return canonical record and mutation ID | Require client to reload all data after every write |

## 7. Implementation phases

### Phase 0 — Baseline and regression protection

- Keep the current ZIP untouched as the rollback baseline.
- Run existing billing regression tests and record output.
- Inventory all mutation entry points and API contracts.
- Add focused tests for state transitions and mutation rollback before moving handlers.

### Phase 1 — State and projection boundary

- Add typed `LedgerState`, `LedgerAction` and selectors (or a small reducer-backed provider using existing React facilities).
- Move source records and pending mutation metadata behind one provider boundary.
- Convert current views to read from the provider/context while preserving props/UI where practical.
- Keep dashboard totals and card cycle aggregate semantics compatible with existing API results.

### Phase 2 — Central mutation coordinator

**Progress: core transaction/card/payment CRUD migrated.** See `docs/PHASE-2-MUTATION-COORDINATOR.md`.

- Added the shared coordinator and per-key locking.
- Migrated transaction optimistic timing, card create/update/delete and payment create/update/delete/restore.
- Payment projection outputs are committed atomically.
- UPI apps, settings and statement actions remain for the next migration pass because their current handlers use server refresh flows.

### Phase 3 — Bootstrap and reconciliation cleanup

- Keep bootstrap for initial load/login and deliberate full reconciliation only.
- Do not call full `loadData()` as a mutation-success side effect.
- Apply server canonical responses to only the matching record/projection.
- Reconcile pending local operations during initial bootstrap without discarding local pending changes.

### Phase 4 — Regression and acceptance

- Verify every route sees the same mutation immediately.
- Verify rollback of one failed mutation does not erase a second successful mutation.
- Verify offline create/update/delete and replay ordering for every entity that is promised offline support.
- Verify generated server IDs replace temporary IDs without duplicate rows.
- Verify payment allocation, statement immutability, settlement-date billing attribution, card cycle totals and budget attribution remain unchanged.
- Verify return-to-origin navigation and modal scroll restoration.
- Run `npm run typecheck`, `npm run build:webpack`, `npm run test:billing` and targeted mutation tests under the supported Node version (>=24.17.0).

## 8. Acceptance criteria

1. Creating/updating/deleting a transaction immediately updates Transactions, Dashboard latest activity and affected Card details without awaiting IndexedDB/network.
2. Creating/updating/deleting/restoring a payment immediately updates Payments, Deleted Payments, card dues, statement allocations and dashboard-derived values.
3. Creating/updating/archiving a card immediately updates Cards, Dashboard and all card selectors/details.
4. Updating categories, budget, display mode, allocation policy or UPI apps immediately updates all dependent views without a bootstrap reload.
5. Successful API response reconciles only the corresponding entity; unrelated local state is untouched.
6. Failed mutation rolls back only its own optimistic patch.
7. No interval polling is present for same-instance synchronization.
8. A form returns to the exact originating route after successful save, including modal mode.
9. Existing UI and all financial calculation regression tests remain unchanged/passing.

## 9. Current verification constraints

This audit inspects source and documents only. It does not claim TypeScript or production build success. The project declares Node.js `>=24.17.0`; build/typecheck must be run with a compatible runtime and installed dependencies. The existing billing test script is available as `npm run test:billing`.

## 10. Explicit non-goals

- No WebSocket/SSE or multi-device live sync in this scope.
- No redesign of UI, navigation hierarchy or styling.
- No change to billing-cycle boundaries, settlement-date attribution, statement generation, billed statement immutability, FIFO allocation or budget attribution.
- No automatic retry of create operations until server idempotency is verified.
- No addition of Zustand/Redux unless the audit/implementation demonstrates a concrete need beyond the existing React provider architecture.
