import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const outputDir = mkdtempSync(join(tmpdir(), 'cred-book-mutation-test-'));
try {
  execFileSync(process.platform === 'win32' ? 'tsc.cmd' : 'tsc', [
    'src/mutation-coordinator.ts', '--target', 'ES2022', '--module', 'ES2022',
    '--strict', '--skipLibCheck', '--outDir', outputDir,
  ], { stdio: 'inherit' });
  const { runOptimisticMutation } = await import(pathToFileURL(join(outputDir, 'mutation-coordinator.js')).href);

  // Optimistic state is applied synchronously, before persistence resolves.
  {
    const locks = new Set();
    let optimistic = false;
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    const operation = runOptimisticMutation({
      lockKey: 'transaction:1', locks,
      applyOptimistic: () => { optimistic = true; },
      persist: () => pending,
      rollback: () => { optimistic = false; },
    });
    assert.equal(optimistic, true, 'optimistic patch must happen before awaiting the server');
    assert.equal(locks.has('transaction:1'), true);
    finish({ id: 1 });
    assert.equal(await operation, true);
    assert.equal(locks.size, 0, 'lock must be released after success');
  }

  // Duplicate writes for the same entity cannot run concurrently.
  {
    const locks = new Set();
    let finish;
    let applyCount = 0;
    const pending = new Promise(resolve => { finish = resolve; });
    const first = runOptimisticMutation({ lockKey: 'card:2', locks, applyOptimistic: () => { applyCount++; }, persist: () => pending, rollback: () => {} });
    const second = await runOptimisticMutation({ lockKey: 'card:2', locks, applyOptimistic: () => { applyCount++; }, persist: async () => ({}), rollback: () => {} });
    assert.equal(second, false);
    assert.equal(applyCount, 1);
    finish({ id: 2 });
    assert.equal(await first, true);
  }

  // A rejected server write rolls back only through the supplied mutation callback.
  {
    const locks = new Set();
    let state = 'before';
    let errorSeen = false;
    const result = await runOptimisticMutation({
      lockKey: 'payment-ledger', locks,
      applyOptimistic: () => { state = 'optimistic'; },
      persist: async () => { throw new Error('server rejected'); },
      rollback: () => { state = 'before'; },
      onError: () => { errorSeen = true; },
    });
    assert.equal(result, false);
    assert.equal(state, 'before');
    assert.equal(errorSeen, true);
    assert.equal(locks.size, 0);
  }

  // Once the server confirms, a local reconciliation exception must not roll back.
  {
    const locks = new Set();
    let state = 'optimistic';
    let reconcileErrorSeen = false;
    const result = await runOptimisticMutation({
      lockKey: 'card:new', locks,
      applyOptimistic: () => {},
      persist: async () => ({ id: 99 }),
      reconcile: () => { throw new Error('local reconciliation failed'); },
      rollback: () => { state = 'rolled-back'; },
      onReconcileError: (error, saved) => { reconcileErrorSeen = error.message.includes('reconciliation') && saved.id === 99; },
    });
    assert.equal(result, true);
    assert.equal(state, 'optimistic', 'confirmed server writes must not be rolled back');
    assert.equal(reconcileErrorSeen, true);
  }

  // Notification callbacks are non-fatal and cannot change a confirmed result.
  {
    const locks = new Set();
    const result = await runOptimisticMutation({
      lockKey: 'setting:budget', locks,
      applyOptimistic: () => {}, persist: async () => true, rollback: () => {},
      onSuccess: () => { throw new Error('toast failed'); },
    });
    assert.equal(result, true);
    assert.equal(locks.size, 0);
  }

  console.log('Mutation coordinator tests passed: synchronous optimistic update, duplicate lock, targeted rollback, confirmed-write reconciliation safety, and callback isolation.');
} finally {
  rmSync(outputDir, { recursive: true, force: true });
}
