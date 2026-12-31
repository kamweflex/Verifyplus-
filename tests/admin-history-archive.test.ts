import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const adminRoutes = readFileSync(new URL('../cloudflare/d1AdminRoutes.ts', import.meta.url), 'utf8');
const api = readFileSync(new URL('../cloudflare/d1Api.ts', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../cloudflare/d1ExtendedRoutes.ts', import.meta.url), 'utf8');
const ninMod = readFileSync(new URL('../cloudflare/d1NinModRoutes.ts', import.meta.url), 'utf8');
const vtu = readFileSync(new URL('../cloudflare/d1VtuRoutes.ts', import.meta.url), 'utf8');
const adminUi = readFileSync(new URL('../src/pages/AdminConsole.tsx', import.meta.url), 'utf8');

describe('admin history archive and detail safeguards', () => {
  it('restricts archive actions to supported history types and checks the corresponding admin permission', () => {
    const start = adminRoutes.indexOf("path === '/api/admin/history/archive'");
    const end = adminRoutes.indexOf('// GET /api/admin/verifications', start);
    const block = adminRoutes.slice(start, end);
    assert.ok(block.includes("['verification_request', 'payment_transaction', 'wallet_transaction']"));
    assert.ok(block.includes("'verifications:read'"));
    assert.ok(block.includes("'finance:manage'"));
    assert.ok(block.includes("'admin.history_archived'"));
  });

  it('preserves wallet balances and underlying records when history is archived', () => {
    const start = adminRoutes.indexOf("path === '/api/admin/history/archive'");
    const end = adminRoutes.indexOf('// GET /api/admin/verifications', start);
    const block = adminRoutes.slice(start, end);
    assert.ok(block.includes('financialRecordsPreserved: true'));
    assert.ok(block.includes('no wallet balance was changed'));
    assert.ok(!block.includes('DELETE FROM wallet_transactions'));
    assert.ok(!block.includes('DELETE FROM payment_transactions'));
  });

  it('preserves encrypted NIN modification attachments rather than physically deleting a request', () => {
    const start = adminRoutes.indexOf('// POST /api/admin/nin-modifications/:reference/delete');
    const end = adminRoutes.indexOf('// POST /api/admin/verifications/:reference/resolve', start);
    const block = adminRoutes.slice(start, end);
    assert.ok(block.includes('admin.history_archived'));
    assert.ok(block.includes('encryptedDocumentsPreserved: true'));
    assert.ok(!block.includes('DELETE FROM verification_results'));
    assert.ok(!block.includes('DELETE FROM verification_requests'));
  });

  it('filters archived entries out of customer payment, wallet, verification, modification, and VTU history', () => {
    assert.ok(api.includes("al.resource_type = 'wallet_transaction' AND al.resource_id = wt.reference"));
    assert.ok(api.includes("al.resource_type = 'payment_transaction' AND al.resource_id = pt.reference"));
    assert.ok(extended.includes("al.resource_type = 'verification_request' AND al.resource_id = vr.reference"));
    assert.ok(ninMod.includes("al.resource_type='verification_request' AND al.resource_id=vr.reference"));
    assert.ok(vtu.includes("al.resource_type='wallet_transaction' AND al.resource_id=wt.reference"));
  });

  it('exposes admin delete-history actions and expandable transaction details', () => {
    assert.ok(adminUi.includes("handleArchiveHistory('verification_request', v.reference)"));
    assert.ok(adminUi.includes("handleArchiveHistory('wallet_transaction', tx.reference)"));
    assert.ok(adminUi.includes("handleArchiveHistory('payment_transaction', p.reference)"));
    assert.ok(adminUi.includes('<summary className="cursor-pointer font-semibold text-[#0D5C2F]">View details</summary>'));
  });
});
