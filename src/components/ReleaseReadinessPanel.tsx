import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleAlert, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiRequest, formatDateTime } from '../lib/api.ts';

interface ReleaseCheck {
  key: string;
  passed: boolean;
  detail: string;
}
interface ReleaseReport {
  ok: boolean;
  releaseReady: boolean;
  productionSiteChanged: boolean;
  deploymentPerformed: boolean;
  checkedAt: string;
  enabledServiceCount: number;
  checks: ReleaseCheck[];
  blockers: ReleaseCheck[];
}

export const ReleaseReadinessPanel: React.FC = () => {
  const [report, setReport] = useState<ReleaseReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ReleaseReport>('/api/admin/release-check');
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load the release check.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-[#083D1F]">
            <ShieldCheck className="h-5 w-5" /> Production Release Check
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Read-only checks for database, provider, payment, email, and service readiness.
          </p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh checks
        </button>
      </div>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
      </div>}

      {loading && !report && <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Checking release requirements…</div>}

      {report && <>
        <div className={`rounded-xl border p-4 ${report.releaseReady ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
          <div className="flex items-start gap-3">
            {report.releaseReady ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-700" /> : <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-700" />}
            <div>
              <p className="font-semibold text-slate-900">{report.releaseReady ? 'Release checks passed' : `${report.blockers.length} release requirement(s) remain`}</p>
              <p className="mt-1 text-sm text-slate-700">
                {report.releaseReady ? 'The automated checks report no outstanding blockers.' : 'Production remains unchanged. Resolve each item below before release.'}
              </p>
              <p className="mt-2 text-xs text-slate-600">
                {report.enabledServiceCount} enabled catalogue services · Checked {formatDateTime(report.checkedAt)}
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-3">
          {report.checks.map((check) => <div key={check.key} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
            {check.passed ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{check.key.replace(/_/g, ' ')}</p>
              <p className="mt-1 text-sm text-slate-600">{check.detail}</p>
            </div>
            <span className={`ml-auto shrink-0 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${check.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
              {check.passed ? 'Passed' : 'Blocked'}
            </span>
          </div>)}
        </div>
        <p className="text-xs text-slate-500">This screen only reads configuration and status. It does not apply migrations, change secrets, merge code, or deploy the production site.</p>
      </>}
    </section>
  );
};
