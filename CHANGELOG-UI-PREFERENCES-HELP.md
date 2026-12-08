# UI preferences and help guide update

## Changes
- Made the statement export dialog explicitly theme-aware in light mode.
- Added centralized, validated date formatting with predefined and custom patterns.
- Applied the selected date format to app date labels and statement PDF/print output.
- Excel exports now contain actual date cells with the selected Excel number format; CSV exports use ISO `YYYY-MM-DD` dates.
- Persisted statement export selections locally (period, dates, card, billing cycle, and last-used export format), with invalid card/cycle selections cleared safely.
- Added a searchable Help & Guide page and a Settings entry point.

## Preferences storage
- `ccm-date-format`: selected display date format.
- `ccm-statement-export-preferences-v1`: versioned export-dialog selections.

No database schema or API contract changes are included.

## Follow-up #12–#13

- Help routes (`/help` and nested help routes) no longer map to Dashboard in primary navigation; no bottom-navigation item is highlighted while Help & Guide is active.
- Theme preference now supports `light`, `dark`, and `system`, persisted in the existing `ccm-theme` local-storage key.
- System mode follows `prefers-color-scheme` and responds to runtime OS/browser theme changes.
- The header remains unchanged; theme controls are available only in Settings → Appearance.
- Help documentation now describes the System theme option.

## 2026-11-25 — Phase 1 shared ledger state boundary

- Added a typed reducer-backed shared ledger state for cards, transactions, statements, payments, deleted payments, UPI apps, financial settings and dashboard aggregate snapshot.
- Bootstrap ledger replacement now occurs through one atomic reducer action.
- Preserved existing route props, UI and financial calculation behaviour; mutation coordinator migration remains Phase 2.

## 2026-11-25 — Phase 2 shared mutation coordinator

- Added a reusable optimistic mutation coordinator with per-key locking, synchronous local application, server reconciliation and targeted rollback.
- Migrated card create/update/delete and payment create/update/delete/restore to the coordinator.
- Made payment allocation projection outputs update atomically in shared ledger state.
- Moved transaction create/update/delete UI updates ahead of IndexedDB persistence waits while retaining the existing transaction outbox.
- No polling, UI redesign, billing formula changes or cross-device push transport added.
- See `docs/PHASE-2-MUTATION-COORDINATOR.md` for scope and verification.

## 2026-11-25 — Phase 3 ledger reconciliation

- Removed full-bootstrap refresh from the generic mutation-success helper; full refresh remains an explicit user action and initial startup operation.
- Migrated budget, categories, outstanding display, payment allocation policy, UPI app CRUD/deactivation and statement confirm/lock/unlock to optimistic shared-ledger updates with targeted rollback.
- Settings card deletion now reuses the shared card deletion coordinator.
- Made shared ledger compatibility setters update the synchronous ledger reference before reducer dispatch, and protected in-flight mutation collections from bootstrap replacement.
- Persisted outstanding display and allocation preferences in the local bootstrap snapshot.
- No polling, WebSocket or SSE added. Durable offline outbox remains transaction-only.
- Billing regression tests passed. Full typecheck/build remain pending because dependencies are absent and the available Node runtime is below the declared engine requirement.

## Adaptive picker content sizing (#27-1 / #27-3)

Card selection and financial preference pickers now use content-driven dialog
height. The dialog wraps its actual content until it reaches the available
viewport limit. Option lists have a maximum height derived from the viewport,
but do not flex-grow to consume unused space. Consequently, short option lists
end directly after the final option without artificial blank space or a
scrollbar; longer lists scroll within the available area while the dialog
header (and card search field) remain visible.

## UPI application picker icon consistency

- Added the same leading-icon row treatment used by credit-card choices to UPI application choices in the Add Transaction picker.
- Added the same leading smartphone icon to UPI application choices in the Default UPI app preference picker.
- Kept app names, selection state, search behaviour, picker sizing, and persistence unchanged.
