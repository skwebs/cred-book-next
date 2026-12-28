# Form selection preferences

## Scope

These preferences apply only to the Add Transaction form. Add Payment is intentionally unchanged.

## Defaults (account settings)

- Default card
- Default payment method (UPI, Online, Swipe)
- Default UPI app

The three settings are stored in `app_settings` and returned by the settings/bootstrap API. The default UPI app must refer to an active UPI app; invalid/inactive IDs are returned as `null`.

## Last-used values (device-local)

- Transaction card ID
- Transaction payment method
- Transaction UPI app ID

They are stored in localStorage under account-scoped keys on this device. A field selection writes its last-used value immediately, without waiting for transaction submission. The React state is updated at the same time so closing and reopening the form in the same app session uses the latest selection.

## Prefill priority

For a new transaction: configured default > last-used value > existing form fallback. Card and app candidates are validated against active records. A manual selection is not overwritten while the form is open. Editing an existing transaction always uses the saved record values.

No transaction/payment record schema or financial calculation is changed.
