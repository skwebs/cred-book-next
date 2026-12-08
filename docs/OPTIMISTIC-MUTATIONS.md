# Optimistic Create/Update Behaviour (#8)

## Scope implemented
- Transactions: create and update apply to React state immediately, close the form immediately, then persist in the background. Failed requests roll back the optimistic list entry/update and show an error notification.
- Cards: create and update apply immediately to card/dashboard state, close the form immediately, then persist in the background. Failed requests restore the prior card/dashboard state.
- Payments: create and update apply immediately to payment state, close the form immediately, then persist in the background. Failed requests restore the prior payment state.

## Concurrency protection
- Duplicate submissions for the same record are guarded by an in-flight mutation key.
- These mutations no longer set the app-wide `busy` flag, so an API request does not disable unrelated application controls.
- Server writes run in the background after the optimistic state update. The shared app state remains authoritative for the current running app instance; mutation success does not trigger a full bootstrap reload that could overwrite newer local state.

## Failure and retry policy
- Failed creates/updates are rolled back and surfaced through the global error toast.
- Automatic retry is deliberately not applied to POST creates: without server-supported idempotency keys, retrying after a lost response can create duplicate records.
- PUT updates are currently not automatically retried. A safe retry policy should be added only with explicit transient-error classification and server idempotency/conditional-update guarantees.
- Attachment upload remains a separate operation after transaction creation/update. An attachment failure is reported without incorrectly rolling back a transaction already saved by the API.

## Preserved contracts
No API endpoint, request payload, database schema, billing calculation, settlement-date calculation, or allocation algorithm was changed.

## Global rollback hardening (baseline 25-5 follow-up)
- Transaction outbox operations now retain the previous confirmed record for update/delete rollback.
- If an online delivery attempt fails, the failed operation is removed from the outbox, its optimistic record is reverted/removed in IndexedDB, and the app-level transaction list, dashboard latest activity, and affected card cycle totals are restored.
- Offline changes remain locally queued because no synchronization attempt has occurred yet. When delivery is attempted after connectivity returns, a failed delivery is rolled back.
- Create operations use the existing stable outbox operation ID as `client_mutation_id`; automatic POST retry behavior remains unchanged.

## Same-instance synchronization (polling removed)
- All views rendered by the running Cred Book app consume the same application-level React state. Optimistic mutations update that shared state, so dashboard, card, transaction, and payment views reflect the change without a manual refresh.
- No periodic polling or repeated bootstrap request is used.
- The transaction outbox is replayed when connectivity returns and when the app becomes visible again. The normal initial bootstrap still runs at app startup/login.
- Card and payment writes are sent directly to the API; confirmed writes remain in the shared state without triggering a full bootstrap reload. Failed writes roll back their own optimistic change.
- This is same-running-app synchronization. It does not promise live synchronization between separate browser tabs or devices.

## Return navigation after form submission
- Create/edit forms opened as route modals return with browser history (`navigate(-1)`), restoring the exact originating screen and its scroll position.
- Direct form routes can use a validated `returnTo` path; otherwise each feature uses its safe fallback route.
- The optimistic save updates shared state before returning, while server synchronization continues in the background.
