import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileJson,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile, formatDateTime, formatNaira } from '../lib/api.ts';
import { showToast } from '../lib/buttonActivity.ts';

interface DatabaseTableSummary {
  name: string;
  category: string;
  exists: boolean;
  rowCount: number;
  exportPolicy: 'included' | 'included_redacted' | 'excluded';
  notes: string;
}

interface DatabaseSummaryResponse {
  ok: boolean;
  readOnly: boolean;
  databaseEngine: string;
  targetDatabase: string;
  targetPlatform: string;
  inspectedAt: string;
  availableOptions: {
    settings: boolean;
    database: boolean;
    backup: boolean;
    exportData: boolean;
  };
  secretProtection: {
    passwordsHidden: boolean;
    apiKeysHidden: boolean;
    sessionTokensExcluded: boolean;
    providerSecretsExcludedFromExport: boolean;
  };
  totals: {
    totalTables: number;
    presentTables: number;
    totalRows: number;
    customerAccounts: number;
    adminAccounts: number;
    totalWalletBalanceKobo: number;
    totalWalletFundedKobo: number;
    totalWalletSpentKobo: number;
    walletTransactions: number;
    paymentTransactions: number;
    verificationRequests: number;
  };
  tables: DatabaseTableSummary[];
}

const POLICY_LABELS: Record<DatabaseTableSummary['exportPolicy'], { label: string; className: string }> = {
  included: {
    label: 'Included',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
  included_redacted: {
    label: 'Secrets Excluded',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  excluded: {
    label: 'Skipped (Security)',
    className: 'bg-slate-100 text-slate-700 border border-slate-200',
  },
};

export const AdminDatabasePanel: React.FC = () => {
  const [summary, setSummary] = useState<DatabaseSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmMigrationSql, setConfirmMigrationSql] = useState(false);

  const loadSummary = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<DatabaseSummaryResponse>('/api/admin/database/summary');
      setSummary(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load database summary.';
      setError(msg);
      showToast({ kind: 'error', text: msg });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary(false);
  }, [loadSummary]);

  const handleCopySafeSummary = async () => {
    if (!summary) return;
    const lines = [
      'Verify Plus — Admin Database & Export Check (Read-Only, Secrets Hidden)',
      `Source Database: ${summary.databaseEngine}`,
      `Target Database: ${summary.targetDatabase} (${summary.targetPlatform})`,
      `Inspected At: ${summary.inspectedAt}`,
      '',
      'Available Admin Options:',
      `- Settings: ${summary.availableOptions.settings ? 'Available (API Management, Theme & Brand, Admins & Roles)' : 'Not available'}`,
      `- Database: ${summary.availableOptions.database ? 'Available (Read-only row counts for all tables)' : 'Not available'}`,
      `- Backup: ${summary.availableOptions.backup ? 'Available (Read-only D1 SQLite .sql backup export)' : 'Not available'}`,
      `- Export Data: ${summary.availableOptions.exportData ? 'Available (Redacted JSON summary, Safe SQL, Migration SQL, Financial CSV)' : 'Not available'}`,
      '',
      'Preservation Totals (No PII / No Secrets):',
      `- Tables present: ${summary.totals.presentTables} / ${summary.totals.totalTables}`,
      `- Total rows: ${summary.totals.totalRows}`,
      `- Customer accounts: ${summary.totals.customerAccounts} (Admins: ${summary.totals.adminAccounts})`,
      `- Total wallet liability: ${formatNaira(summary.totals.totalWalletBalanceKobo)}`,
      `- Wallet transactions: ${summary.totals.walletTransactions}`,
      `- Payment transactions: ${summary.totals.paymentTransactions}`,
      `- Verification requests: ${summary.totals.verificationRequests}`,
      '',
      'Table Inventory:',
      ...summary.tables.map(
        (t) =>
          `- ${t.name}: ${t.exists ? t.rowCount : 'missing'} rows [${t.exportPolicy}]`,
      ),
      '',
      'Safety Confirmation: No records were deleted, reset, overwritten, or imported. Passwords, API keys, session tokens, and secrets are hidden.',
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast({ kind: 'success', text: 'Safe redacted summary copied to clipboard.' });
    } catch {
      showToast({ kind: 'error', text: 'Clipboard unavailable. Use Download Safe Summary (.json) instead.' });
    }
  };

  const handleDownloadSummaryJson = async () => {
    setDownloading('json');
    try {
      await downloadAuthenticatedFile(
        '/api/admin/database/export/summary.json',
        'verifyplus-database-summary-redacted.json',
      );
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Summary export failed.' });
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadD1Sql = async (mode: 'safe' | 'migration') => {
    setDownloading(mode);
    try {
      const filename =
        mode === 'safe'
          ? 'verifyplus-d1-backup-safe.sql'
          : 'verifyplus-d1-migration-backup.sql';
      await downloadAuthenticatedFile(
        `/api/admin/database/export/d1.sql?mode=${mode}`,
        filename,
      );
      if (mode === 'migration') {
        setConfirmMigrationSql(false);
      }
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'SQL backup export failed.' });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#EEF6F1] text-[#0D5C2F] flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#083D1F]">
              Settings · Database, Backup & Export Data
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Read-only inspection and export preparation for{' '}
              <span className="font-mono text-xs font-semibold text-[#083D1F] bg-slate-100 px-1.5 py-0.5 rounded">
                verify-plus-db
              </span>{' '}
              (Cloudflare D1). Safe to screenshot — no passwords, API keys, or customer records are displayed here.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadSummary(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh Counts'}
        </button>
      </div>

      {/* Read-Only Safety Banner */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
        <div className="text-sm text-emerald-950">
          <p className="font-semibold">Read-Only Mode Active — Safe to Inspect &amp; Screenshot</p>
          <p className="mt-0.5 text-emerald-900/85">
            This page never deletes records, resets your database, or imports data. Passwords, PIN hashes, API keys, session tokens, and encrypted secrets are hidden from the screen.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Available Options Checklist */}
      <div className="rounded-xl bg-white border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <h3 className="text-sm font-bold text-[#083D1F]">Available Admin Options</h3>
          {summary && (
            <span className="text-xs text-slate-500">
              Engine: <span className="font-mono font-medium text-slate-700">{summary.databaseEngine}</span>
              {' · '}Checked {formatDateTime(summary.inspectedAt)}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Settings', detail: 'API Management, Theme & Brand, Admins & Roles' },
            { label: 'Database', detail: 'Live read-only row counts for all 18 tables' },
            { label: 'Backup', detail: 'Read-only D1 (.sql) backup for verify-plus-db' },
            { label: 'Export Data', detail: 'Copyable report, redacted JSON & SQL exports' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                <p className="mt-0.5 text-xs text-slate-600">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Preservation KPIs */}
      {loading && !summary ? (
        <div className="rounded-xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
          Inspecting database tables (read-only)...
        </div>
      ) : summary ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-[#083D1F] text-white p-4">
              <p className="text-xs text-emerald-200">Total Wallet Liability</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">
                {formatNaira(summary.totals.totalWalletBalanceKobo)}
              </p>
              <p className="mt-1 text-xs text-emerald-200/80">Balances preserved in backup</p>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Customer Accounts</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {summary.totals.customerAccounts.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Admin accounts: {summary.totals.adminAccounts.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Transaction History</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {(summary.totals.walletTransactions + summary.totals.paymentTransactions).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.totals.walletTransactions.toLocaleString()} wallet · {summary.totals.paymentTransactions.toLocaleString()} payments
              </p>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <p className="text-xs text-slate-500">Tables &amp; Total Rows</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {summary.totals.totalRows.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.totals.presentTables} of {summary.totals.totalTables} tables active
              </p>
            </div>
          </div>

          {/* Export Actions */}
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#083D1F]">Read-Only Export Tools</h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Use the safe summary to share structure and counts without exposing private data. Keep the full migration SQL file private and do not paste its contents into public chats.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => void handleCopySafeSummary()}
                className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/60 hover:border-emerald-300 transition-colors text-left"
              >
                <Copy className="w-5 h-5 text-[#0D5C2F] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Copy Safe Summary</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Copies redacted counts &amp; available options (zero passwords, keys, or PII).
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadSummaryJson()}
                disabled={downloading !== null}
                className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/60 hover:border-emerald-300 transition-colors text-left disabled:opacity-60"
              >
                <FileJson className="w-5 h-5 text-[#0D5C2F] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {downloading === 'json' ? 'Preparing JSON...' : 'Download Safe Summary (.json)'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Downloads schema status, row counts &amp; wallet totals with all secrets omitted.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadD1Sql('safe')}
                disabled={downloading !== null}
                className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/60 hover:border-emerald-300 transition-colors text-left disabled:opacity-60"
              >
                <Download className="w-5 h-5 text-[#0D5C2F] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {downloading === 'safe' ? 'Generating SQL...' : 'Download Safe SQL Preview'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    D1 `.sql` structure export with password hashes, API keys &amp; encrypted payloads nulled.
                  </p>
                </div>
              </button>
            </div>

            {/* Private Migration SQL Backup */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-amber-950">
                    Full Migration Backup for verify-plus-db (.sql)
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900/85">
                    Preserves customer accounts, sign-in password hashes, wallet balances, and transaction histories as read-only <span className="font-mono">INSERT OR IGNORE</span> statements. Active sessions, reset/OTP codes, and provider API secrets are automatically excluded. Store this file privately.
                  </p>
                </div>
              </div>

              {!confirmMigrationSql ? (
                <button
                  type="button"
                  onClick={() => setConfirmMigrationSql(true)}
                  disabled={downloading !== null}
                  className="px-4 py-2 rounded-lg bg-[#083D1F] hover:bg-[#0D5C2F] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60 shrink-0"
                >
                  Export D1 Backup (.sql)
                </button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmMigrationSql(false)}
                    className="px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-amber-900 hover:bg-amber-100/60"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadD1Sql('migration')}
                    disabled={downloading !== null}
                    className="px-4 py-2 rounded-lg bg-[#083D1F] hover:bg-[#0D5C2F] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                  >
                    {downloading === 'migration' ? 'Exporting...' : 'Confirm Download'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Safe Table Inventory */}
          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#083D1F]">Database Table Inventory</h3>
                <p className="text-xs text-slate-500">
                  Shows table names, record counts, and backup handling only — no row contents or secrets.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-600">
                Target: {summary.targetDatabase}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Table Name</th>
                    <th className="py-2.5 px-4 font-semibold">Category</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Rows</th>
                    <th className="py-2.5 px-4 font-semibold">Export Policy</th>
                    <th className="py-2.5 px-4 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.tables.map((t) => {
                    const policy = POLICY_LABELS[t.exportPolicy];
                    return (
                      <tr key={t.name} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                          {t.name}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {t.category}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                          {t.exists ? t.rowCount.toLocaleString() : 'Missing'}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${policy.className}`}>
                            {policy.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600">
                          {t.notes}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
