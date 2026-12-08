/**
 * Shared optimistic mutation lifecycle for same-app ledger operations.
 * The optimistic callback runs synchronously before any persistence/network await.
 */
export type MutationCoordinatorOptions<TResult> = {
  lockKey: string;
  locks: Set<string>;
  applyOptimistic: () => void;
  persist: () => Promise<TResult>;
  reconcile?: (result: TResult) => void;
  rollback: (error: unknown) => void;
  onStart?: () => void;
  onSuccess?: (result: TResult) => void;
  onError?: (error: unknown) => void;
  /** Called when the server committed but local response reconciliation failed. */
  onReconcileError?: (error: unknown, result: TResult) => void;
};

export async function runOptimisticMutation<TResult>(
  options: MutationCoordinatorOptions<TResult>,
): Promise<boolean> {
  if (options.locks.has(options.lockKey)) return false;
  options.locks.add(options.lockKey);

  let optimisticStarted = false;
  let result: TResult;
  try {
    options.onStart?.();
    // Mark before invoking the callback so a partially applied patch is rolled back
    // if that callback itself throws.
    optimisticStarted = true;
    options.applyOptimistic();
    result = await options.persist();
  } catch (error) {
    if (optimisticStarted) {
      try {
        options.rollback(error);
      } catch (rollbackError) {
        try { options.onError?.(rollbackError); } catch { /* callbacks must not mask the original failure */ }
      }
    }
    try { options.onError?.(error); } catch { /* callbacks must not mask the mutation result */ }
    options.locks.delete(options.lockKey);
    return false;
  }

  // Persistence has succeeded. A reconciliation/UI callback failure must never
  // roll back a server-confirmed write; doing so would make client and server diverge.
  options.locks.delete(options.lockKey);
  try {
    options.reconcile?.(result);
  } catch (error) {
    try { options.onReconcileError?.(error, result); } catch { /* keep confirmed result */ }
  }
  try { options.onSuccess?.(result); } catch { /* notification failures are non-fatal */ }
  return true;
}
