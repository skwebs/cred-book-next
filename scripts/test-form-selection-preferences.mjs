import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const settingsView = await readFile(new URL('../src/legacy-pages/views/SettingsView.tsx', import.meta.url), 'utf8');
const api = await readFile(new URL('../api/index.ts', import.meta.url), 'utf8');

// Bootstrap callback must not depend on the categories array: bootstrap replaces
// that array and would otherwise recreate boot(), causing the boot effect to loop.
assert.match(source, /categories:preserveCategories\?current\.settings\.categories:[\s\S]*?ledgerStateRef\.current\.settings\.categories/);
assert.match(source, /setActiveCard\(prev=>prev\?[\s\S]*?\},\[\]\);\s*const applyPendingTransactionOverlay/);

// Forms must depend on a stable card identity signature, not the freshly-created
// activeCards.filter(...) array passed by AppShell on every render.
assert.equal((source.match(/const cardsKey=cards\.map\(card=>card\.id\)\.join\(', '\);/g) || []).length, 0);
assert.equal((source.match(/const cardsKey=cards\.map\(card=>card\.id\)\.join\(','\);/g) || []).length, 2);
assert.match(source, /lastUsedCardId,[\s\S]*?lastUsedPaymentMethod,[\s\S]*?cardsKey\]\);/);
assert.match(source, /lastUsedCardId,[\s\S]*?cardsKey\]\);/);

// Confirm device-local last-used preferences are scoped by account and persisted
// immediately from Add Transaction field changes, including the UPI app.
assert.match(source, /ccm-last-transaction-card:\$\{suffix\}/);
assert.match(source, /ccm-last-transaction-method:\$\{suffix\}/);
assert.match(source, /ccm-last-transaction-app:\$\{suffix\}/);
assert.match(source, /onRememberLastUsed\('transaction-card',Number\(value\)\)/);
assert.match(source, /onRememberLastUsed\('transaction-method',String\(value\)\)/);
assert.match(source, /onRememberLastUsed\('transaction-app',Number\(value\)\)/);
assert.match(source, /defaultTransactionUpiAppId/);
assert.doesNotMatch(source, /defaultPaymentCardId|default_payment_card_id|lastUsedPaymentCardId|payment-card/);
assert.match(settingsView, /Default UPI app/);
assert.match(settingsView, /saveDefaultTransactionUpiApp/);
assert.doesNotMatch(settingsView, /Add Payment[\s\S]{0,180}Default card/);
assert.match(api, /default_transaction_upi_app_id/);
assert.match(api, /Default UPI app must be active/);

console.log('Form preference regression checks passed: stable bootstrap callback, stable form dependencies, and device-local last-used persistence.');
