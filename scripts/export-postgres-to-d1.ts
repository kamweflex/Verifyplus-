import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../src/db/index.ts';

// Dependency-ordered list of all 18 PostgreSQL tables to export into Cloudflare D1 (SQLite).
// Strictly READ-ONLY on PostgreSQL: never alters, deletes, or modifies any source record.
const TABLES_IN_ORDER = [
  'roles',
  'permissions',
  'role_permissions',
  'users',
  'admins',
  'sessions',
  'wallets',
  'wallet_transactions',
  'verification_services',
  'verification_requests',
  'verification_results',
  'payment_transactions',
  'notifications',
  'api_configurations',
  'api_request_logs',
  'audit_logs',
  'customer_api_keys',
  'dedicated_virtual_accounts',
] as const;

function toSqliteLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return `'${value.toISOString().replace(/'/g, "''")}'`;
  if (typeof value === 'object') {
    const json = JSON.stringify(value);
    return `'${json.replace(/'/g, "''")}'`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function main() {
  const outPath = path.resolve(process.cwd(), 'cloudflare/migrations/data-export.sql');
  const lines: string[] = [
    '-- Auto-generated read-only export from PostgreSQL for Cloudflare D1 (SQLite)',
    `-- Generated at: ${new Date().toISOString()}`,
    '-- Import with: npx wrangler d1 execute verify-plus-db --remote --file=cloudflare/migrations/data-export.sql',
    'PRAGMA foreign_keys = OFF;',
    '',
  ];

  const client = await pool.connect();
  try {
    for (const table of TABLES_IN_ORDER) {
      const existsRes = await client.query<{ exists: boolean }>(
        `SELECT EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = current_schema() AND table_name = $1
        ) AS exists`,
        [table],
      );
      if (!existsRes.rows[0]?.exists) {
        lines.push(`-- Skipped missing table: ${table}`);
        continue;
      }

      const dataRes = await client.query(`SELECT * FROM "${table}" ORDER BY 1 ASC`);
      lines.push(`-- Table: ${table} (${dataRes.rows.length} rows)`);
      if (dataRes.rows.length === 0) {
        lines.push('');
        continue;
      }

      const columns = dataRes.fields.map((f) => f.name);
      const colList = columns.map((c) => `"${c}"`).join(', ');

      for (const row of dataRes.rows as Record<string, unknown>[]) {
        const vals = columns.map((c) => toSqliteLiteral(row[c])).join(', ');
        lines.push(`INSERT OR IGNORE INTO "${table}" (${colList}) VALUES (${vals});`);
      }
      lines.push('');
    }
  } finally {
    client.release();
    await pool.end();
  }

  lines.push('PRAGMA foreign_keys = ON;');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, `${lines.join('\n')}\n`, 'utf8');
  console.log(`Export complete: ${outPath}`);
}

main().catch((err) => {
  console.error('Export failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
