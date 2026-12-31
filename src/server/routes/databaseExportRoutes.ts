import { Router } from 'express';
import { pool } from '../../db/index.ts';
import { requireAdmin, type AuthRequest } from '../auth.ts';
import { writeAuditLog } from '../audit.ts';

const router = Router();

export interface DatabaseTableSpec {
  name: string;
  category: 'Accounts & Access' | 'Wallets & Finance' | 'Verifications' | 'Services & Config' | 'Logs & Security';
  exportPolicy: 'included' | 'included_redacted' | 'excluded';
  notes: string;
}

// Strict allowlist of all 18 application tables in foreign-key dependency order.
// Matches scripts/export-postgres-to-d1.ts and cloudflare/migrations/0001_initial_schema.sql.
const TABLES_IN_ORDER: readonly DatabaseTableSpec[] = [
  {
    name: 'roles',
    category: 'Accounts & Access',
    exportPolicy: 'included',
    notes: 'RBAC role definitions',
  },
  {
    name: 'permissions',
    category: 'Accounts & Access',
    exportPolicy: 'included',
    notes: 'RBAC permission codes',
  },
  {
    name: 'role_permissions',
    category: 'Accounts & Access',
    exportPolicy: 'included',
    notes: 'Role-to-permission mappings',
  },
  {
    name: 'users',
    category: 'Accounts & Access',
    exportPolicy: 'included_redacted',
    notes: 'Accounts preserved; OTP & reset tokens excluded. Password/PIN hashes hidden on screen.',
  },
  {
    name: 'admins',
    category: 'Accounts & Access',
    exportPolicy: 'included',
    notes: 'Administrator role assignments',
  },
  {
    name: 'sessions',
    category: 'Logs & Security',
    exportPolicy: 'excluded',
    notes: 'Excluded for security; users sign in fresh on the new host.',
  },
  {
    name: 'wallets',
    category: 'Wallets & Finance',
    exportPolicy: 'included',
    notes: 'Customer wallet balances (kobo) preserved',
  },
  {
    name: 'wallet_transactions',
    category: 'Wallets & Finance',
    exportPolicy: 'included',
    notes: 'Complete wallet credit, debit & refund ledger',
  },
  {
    name: 'verification_services',
    category: 'Services & Config',
    exportPolicy: 'included',
    notes: 'Service catalog, pricing & margins',
  },
  {
    name: 'verification_requests',
    category: 'Verifications',
    exportPolicy: 'included',
    notes: 'Verification history (identifiers already masked/hashed)',
  },
  {
    name: 'verification_results',
    category: 'Verifications',
    exportPolicy: 'included',
    notes: 'Encrypted result records preserved (never displayed here)',
  },
  {
    name: 'payment_transactions',
    category: 'Wallets & Finance',
    exportPolicy: 'included',
    notes: 'Paystack funding & payment history preserved',
  },
  {
    name: 'notifications',
    category: 'Accounts & Access',
    exportPolicy: 'included',
    notes: 'Account & admin notification records',
  },
  {
    name: 'api_configurations',
    category: 'Services & Config',
    exportPolicy: 'included_redacted',
    notes: 'Encrypted API keys & webhook secrets excluded from export; set via Worker secrets.',
  },
  {
    name: 'api_request_logs',
    category: 'Logs & Security',
    exportPolicy: 'included',
    notes: 'Redacted provider request logs',
  },
  {
    name: 'audit_logs',
    category: 'Logs & Security',
    exportPolicy: 'included',
    notes: 'Administrative audit trail',
  },
  {
    name: 'customer_api_keys',
    category: 'Logs & Security',
    exportPolicy: 'included',
    notes: 'Key prefixes & SHA-256 hashes only (raw keys are never stored)',
  },
  {
    name: 'dedicated_virtual_accounts',
    category: 'Wallets & Finance',
    exportPolicy: 'included',
    notes: 'Dedicated virtual account assignments',
  },
] as const;

const TRANSIENT_USER_COLUMNS = new Set([
  'verification_code_hash',
  'verification_code_expires_at',
  'reset_token_hash',
  'reset_token_expires_at',
]);

const API_CONFIG_SECRET_COLUMNS = new Set([
  'api_key_encrypted',
  'api_key_last4',
  'paystack_secret_key_encrypted',
  'paystack_secret_key_last4',
  'payment_webhook_secret_encrypted',
]);

const SAFE_MODE_REDACTED_COLUMNS: Record<string, ReadonlySet<string>> = {
  users: new Set(['password_hash', 'transaction_pin_hash']),
  customer_api_keys: new Set(['key_hash']),
  verification_results: new Set(['authorized_data_encrypted']),
};

function setNoStoreHeaders(res: { setHeader: (name: string, value: string) => void }): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function quoteIdent(ident: string): string {
  return `"${ident.replace(/"/g, '""')}"`;
}

function toSqliteLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return `'${value.toISOString().replace(/'/g, "''")}'`;
  if (Buffer.isBuffer(value)) return `X'${value.toString('hex')}'`;
  if (typeof value === 'object') {
    const json = JSON.stringify(value).replace(/\0/g, '');
    return `'${json.replace(/'/g, "''")}'`;
  }
  return `'${String(value).replace(/\0/g, '').replace(/'/g, "''")}'`;
}

async function buildDatabaseSummary() {
  const client = await pool.connect();
  try {
    const existingRes = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = current_schema()
         AND table_type = 'BASE TABLE'`,
    );
    const existingSet = new Set(existingRes.rows.map((r) => r.table_name));

    const tables: Array<DatabaseTableSpec & { exists: boolean; rowCount: number }> = [];
    let totalRows = 0;
    let presentTables = 0;

    for (const spec of TABLES_IN_ORDER) {
      if (!existingSet.has(spec.name)) {
        tables.push({ ...spec, exists: false, rowCount: 0 });
        continue;
      }
      presentTables += 1;
      const countRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM ${quoteIdent(spec.name)}`,
      );
      const rowCount = Number(countRes.rows[0]?.cnt || 0);
      totalRows += rowCount;
      tables.push({ ...spec, exists: true, rowCount });
    }

    const rowMap = new Map(tables.map((t) => [t.name, t.rowCount]));

    let customerAccounts = 0;
    let adminAccounts = 0;
    if (existingSet.has('users')) {
      const uRes = await client.query<{ customers: string; admins: string }>(
        `SELECT
           COUNT(*) FILTER (WHERE account_role = 'customer')::text AS customers,
           COUNT(*) FILTER (WHERE account_role = 'admin')::text AS admins
         FROM "users"`,
      );
      customerAccounts = Number(uRes.rows[0]?.customers || 0);
      adminAccounts = Number(uRes.rows[0]?.admins || 0);
    }

    let totalWalletBalanceKobo = 0;
    let totalWalletFundedKobo = 0;
    let totalWalletSpentKobo = 0;
    if (existingSet.has('wallets')) {
      const wRes = await client.query<{
        balance_kobo: string;
        funded_kobo: string;
        spent_kobo: string;
      }>(
        `SELECT
           COALESCE(SUM(balance_kobo), 0)::text AS balance_kobo,
           COALESCE(SUM(total_funded_kobo), 0)::text AS funded_kobo,
           COALESCE(SUM(total_spent_kobo), 0)::text AS spent_kobo
         FROM "wallets"`,
      );
      totalWalletBalanceKobo = Number(wRes.rows[0]?.balance_kobo || 0);
      totalWalletFundedKobo = Number(wRes.rows[0]?.funded_kobo || 0);
      totalWalletSpentKobo = Number(wRes.rows[0]?.spent_kobo || 0);
    }

    return {
      ok: true,
      readOnly: true,
      databaseEngine: 'PostgreSQL',
      targetDatabase: 'verify-plus-db',
      targetPlatform: 'Cloudflare D1 (SQLite)',
      inspectedAt: new Date().toISOString(),
      availableOptions: {
        settings: true,
        database: true,
        backup: true,
        exportData: true,
      },
      secretProtection: {
        passwordsHidden: true,
        apiKeysHidden: true,
        sessionTokensExcluded: true,
        providerSecretsExcludedFromExport: true,
      },
      totals: {
        totalTables: TABLES_IN_ORDER.length,
        presentTables,
        totalRows,
        customerAccounts,
        adminAccounts,
        totalWalletBalanceKobo,
        totalWalletFundedKobo,
        totalWalletSpentKobo,
        walletTransactions: rowMap.get('wallet_transactions') || 0,
        paymentTransactions: rowMap.get('payment_transactions') || 0,
        verificationRequests: rowMap.get('verification_requests') || 0,
      },
      tables,
    };
  } finally {
    client.release();
  }
}

// GET /api/admin/database/summary
// Read-only schema & row-count inspection. Returns zero PII, passwords, hashes, API keys, or secrets.
router.get('/summary', requireAdmin('admins:manage'), async (_req, res) => {
  setNoStoreHeaders(res);
  try {
    const summary = await buildDatabaseSummary();
    res.json(summary);
  } catch (error) {
    console.error('Database summary error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to inspect database summary.' });
  }
});

// GET /api/admin/database/export/summary.json
// Downloads a redacted JSON summary safe for migration planning and sharing.
router.get('/export/summary.json', requireAdmin('admins:manage'), async (req: AuthRequest, res) => {
  setNoStoreHeaders(res);
  try {
    const summary = await buildDatabaseSummary();
    await writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.admin?.roleName || 'admin',
      action: 'database.summary_exported',
      resourceType: 'database',
      resourceId: 'summary.json',
      details: { totalTables: summary.totals.totalTables, totalRows: summary.totals.totalRows, readOnly: true },
      req,
    });

    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `verifyplus-database-summary-redacted-${stamp}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(summary, null, 2));
  } catch (error) {
    console.error('Database summary export error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to export redacted database summary.' });
  }
});

// GET /api/admin/database/export/d1.sql?mode=migration|safe
// Generates a read-only SQLite/D1-compatible INSERT OR IGNORE backup for verify-plus-db.
// Never modifies, resets, or deletes any PostgreSQL record.
router.get('/export/d1.sql', requireAdmin('admins:manage'), async (req: AuthRequest, res) => {
  setNoStoreHeaders(res);
  const rawMode = String(req.query.mode || 'migration').trim().toLowerCase();
  const mode: 'migration' | 'safe' = rawMode === 'safe' ? 'safe' : 'migration';

  const client = await pool.connect();
  try {
    const existingRes = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = current_schema()
         AND table_type = 'BASE TABLE'`,
    );
    const existingSet = new Set(existingRes.rows.map((r) => r.table_name));

    const lines: string[] = [
      '-- Verify Plus read-only backup exported from PostgreSQL for Cloudflare D1 (SQLite)',
      `-- Target database: verify-plus-db`,
      `-- Export mode: ${mode === 'safe' ? 'safe-redacted (hashes & encrypted results set to NULL)' : 'migration (accounts, password hashes, wallets & histories preserved)'}`,
      `-- Generated at: ${new Date().toISOString()}`,
      '-- Safety: READ-ONLY export. Source PostgreSQL database was not modified, deleted, or reset.',
      '-- Excluded for security: sessions table, user OTP/reset tokens, and encrypted API/Paystack/webhook secrets.',
      '-- After importing, configure live API keys and secrets in Cloudflare Workers secrets.',
      'PRAGMA foreign_keys = OFF;',
      '',
    ];

    let totalRowsExported = 0;

    for (const spec of TABLES_IN_ORDER) {
      if (spec.exportPolicy === 'excluded') {
        lines.push(`-- Skipped table (${spec.name}): ${spec.notes}`);
        lines.push('');
        continue;
      }
      if (!existingSet.has(spec.name)) {
        lines.push(`-- Skipped missing table: ${spec.name}`);
        lines.push('');
        continue;
      }

      const dataRes = await client.query(`SELECT * FROM ${quoteIdent(spec.name)} ORDER BY 1 ASC`);
      lines.push(`-- Table: ${spec.name} (${dataRes.rows.length} rows)`);
      if (dataRes.rows.length === 0) {
        lines.push('');
        continue;
      }

      const columns = dataRes.fields.map((f) => f.name);
      const colList = columns.map((c) => quoteIdent(c)).join(', ');
      const safeRedactCols = mode === 'safe' ? SAFE_MODE_REDACTED_COLUMNS[spec.name] : undefined;

      for (const row of dataRes.rows as Record<string, unknown>[]) {
        const vals = columns.map((col) => {
          if (spec.name === 'users' && TRANSIENT_USER_COLUMNS.has(col)) {
            return 'NULL';
          }
          if (spec.name === 'api_configurations' && API_CONFIG_SECRET_COLUMNS.has(col)) {
            return 'NULL';
          }
          if (safeRedactCols?.has(col)) {
            return 'NULL';
          }
          return toSqliteLiteral(row[col]);
        });
        lines.push(`INSERT OR IGNORE INTO ${quoteIdent(spec.name)} (${colList}) VALUES (${vals.join(', ')});`);
        totalRowsExported += 1;
      }
      lines.push('');
    }

    lines.push('PRAGMA foreign_keys = ON;');

    await writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.admin?.roleName || 'admin',
      action: 'database.d1_sql_exported',
      resourceType: 'database',
      resourceId: 'verify-plus-db',
      details: { mode, totalRowsExported, sessionsExcluded: true, providerSecretsExcluded: true },
      req,
    });

    const stamp = new Date().toISOString().slice(0, 10);
    const filename =
      mode === 'safe'
        ? `verifyplus-d1-backup-safe-${stamp}.sql`
        : `verifyplus-d1-migration-backup-${stamp}.sql`;

    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(`${lines.join('\n')}\n`);
  } catch (error) {
    console.error('Database D1 SQL export error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to generate D1 SQL backup export.' });
  } finally {
    client.release();
  }
});

export default router;
