# Global optimistic financial projection

## Scope in this pass

- Transaction create/update/delete now re-project unlocked statement amounts from the locally visible transaction set and immediately re-run the client-side FIFO allocation projection.
- Payment create/update/delete/restore immediately re-run FIFO allocation across the available statement set. Each payment's allocated/unallocated values and each statement's paid/outstanding/status values update together.
- The projection follows the API's allocation policy: `all_fifo` considers all statements; `generated_by_payment_date` only considers statements whose statement date is not after the payment date.
- Failed payment create/update/delete/restore restores the prior payment set and recomputes the dependent projection.
- Confirmed bank statement amounts remain authoritative; locked statements are not modified by the transaction projection.

## Authority and limits

This is a client-side projection for immediate feedback. The API remains authoritative and a successful mutation is followed by bootstrap refresh/reconciliation. The bootstrap statement set is the set available to the client; the server may generate/reconcile statements beyond it. Existing transaction list limits also mean the client must not replace server aggregate totals with a sum of the bounded transaction list.

Billing configuration and budget settings continue to use the existing server refresh path. They are not claimed as fully optimistic in this pass. A safe complete projection for billing configuration requires a full statement-cycle re-generation model, including historical and locked statement handling; this must not be approximated by rewriting historical statement dates locally.
