import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  apiRequest,
  downloadAuthenticatedFile,
  fetchAuthenticatedFileBlob,
  formatDateTime,
  formatNaira,
} from '../lib/api.ts';
import { showToast } from '../lib/buttonActivity.ts';
import {
  ALL_NIN_MOD_OPTIONS,
  ALLOWED_DOC_ACCEPT,
  DEFAULT_AFFIDAVIT_ASSISTANCE_FEE_KOBO,
  MAX_NIN_MOD_FILE_BYTES,
  formatNinModPrice,
  type NinModRecordDetail,
  type NinModRecordSummary,
} from '../lib/ninModification.ts';
import { StatusText } from './StatusText.tsx';

interface AdminNinModificationsPanelProps {
  canManagePricing: boolean;
  initialSubTab?: 'orders' | 'pricing';
  focusReference?: string | null;
  onFocusHandled?: () => void;
  onRequestActioned?: (reference: string) => Promise<void> | void;
  onPricingSaved?: () => Promise<void> | void;
  onCountsChange?: (counts: NinModRequestCounts) => void;
}

type StageChoice = 'pending' | 'processing' | 'successful' | 'failed' | 'rejected';

export interface NinModRequestCounts { total: number; pending: number; processing: number; successful: number; failed: number; rejected: number; deleted: number; }

interface InlinePreviewState {
  url: string;
  mimeType: string;
  fileName: string;
  label: string;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function recordToStageChoice(r: Pick<NinModRecordSummary, 'status' | 'providerStatus' | 'outcomeLabel'>): StageChoice {
  const s = (r.status || '').toLowerCase();
  if (s === 'succeeded') return 'successful';
  if (s === 'processing') return 'processing';
  if (s === 'failed') {
    if (r.outcomeLabel === 'Failed' || (r.providerStatus || '').toUpperCase() === 'FAILED') {
      return 'failed';
    }
    return 'rejected';
  }
  return 'pending';
}

function stageChoiceToPayload(choice: StageChoice): {
  status: 'pending' | 'processing' | 'succeeded' | 'failed';
  outcome?: 'successful' | 'failed' | 'rejected';
} {
  if (choice === 'successful') return { status: 'succeeded', outcome: 'successful' };
  if (choice === 'failed') return { status: 'failed', outcome: 'failed' };
  if (choice === 'rejected') return { status: 'failed', outcome: 'rejected' };
  if (choice === 'processing') return { status: 'processing' };
  return { status: 'pending' };
}

function displayStatusText(r: Pick<NinModRecordSummary, 'status' | 'outcomeLabel'>): string {
  return r.outcomeLabel || (r.status === 'succeeded' ? 'Successful' : r.status);
}

export const AdminNinModificationsPanel: React.FC<AdminNinModificationsPanelProps> = ({
  canManagePricing,
  initialSubTab = 'orders',
  focusReference,
  onFocusHandled,
  onRequestActioned,
  onPricingSaved,
  onCountsChange,
}) => {
  const [subTab, setSubTab] = useState<'orders' | 'pricing'>(
    initialSubTab === 'pricing' && canManagePricing ? 'pricing' : 'orders',
  );
  const [records, setRecords] = useState<NinModRecordSummary[]>([]);
  const [requestCounts, setRequestCounts] = useState<NinModRequestCounts>({ total: 0, pending: 0, processing: 0, successful: 0, failed: 0, rejected: 0, deleted: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');

  // Inline 3-stage updates directly on each request card
  const [updatingRef, setUpdatingRef] = useState<string | null>(null);
  const [pendingFailure, setPendingFailure] = useState<{
    reference: string;
    choice: 'failed' | 'rejected';
    amountChargedKobo: number;
    note: string;
    refundCustomer: boolean;
  } | null>(null);

  // Review & Update modal
  const [selected, setSelected] = useState<NinModRecordDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [stageDraft, setStageDraft] = useState<StageChoice>('pending');
  const [trackingDraft, setTrackingDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [refundDraft, setRefundDraft] = useState(false);
  const [resultFileDraft, setResultFileDraft] = useState<{
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    dataBase64: string;
  } | null>(null);
  const [savingUpdate, setSavingUpdate] = useState(false);
  const resultInputRef = useRef<HTMLInputElement | null>(null);

  // Inline document preview inside Review modal
  const [filePreview, setFilePreview] = useState<InlinePreviewState | null>(null);
  const [loadingPreviewKey, setLoadingPreviewKey] = useState<string | null>(null);

  // Pricing editor
  const [pricesNaira, setPricesNaira] = useState<Record<string, string>>({});
  const [affidavitFeeNaira, setAffidavitFeeNaira] = useState('');
  const [savingPricing, setSavingPricing] = useState(false);
  const [pricingLoaded, setPricingLoaded] = useState(false);

  useEffect(() => {
    if (initialSubTab === 'pricing' && canManagePricing) {
      setSubTab('pricing');
    } else if (initialSubTab === 'orders') {
      setSubTab('orders');
    }
  }, [initialSubTab, canManagePricing]);

  const clearFilePreview = useCallback(() => {
    setFilePreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      setFilePreview((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return null;
      });
    };
  }, []);

  const loadRequestCounts = useCallback(async (silent = false) => {
    try {
      // The list endpoint is also the source used to render the actual requests. Derive
      // visible status counts from that same source so the overview cannot stay at zero
      // when the separate aggregate-count endpoint is stale or misrouted.
      const [countResult, recordsResult] = await Promise.all([
        apiRequest<{ ok: boolean; counts: NinModRequestCounts }>('/api/admin/nin-modifications/counts').catch(() => null),
        apiRequest<{ ok: boolean; records: NinModRecordSummary[] }>('/api/admin/nin-modifications?q=&status=all&mode=all').catch(() => null),
      ]);
      const base = countResult?.counts || { total: 0, pending: 0, processing: 0, successful: 0, failed: 0, rejected: 0, deleted: 0 };
      const rows = recordsResult?.records;
      const next = rows ? rows.reduce<NinModRequestCounts>((acc, record) => {
        acc.total += 1;
        const outcome = record.outcomeLabel || (
          record.status === 'succeeded' ? 'Successful' :
          record.status === 'processing' ? 'Processing' :
          record.status === 'failed' && (record.providerStatus || '').toUpperCase() !== 'FAILED' ? 'Rejected' :
          record.status === 'failed' ? 'Failed' : 'Pending'
        );
        if (outcome === 'Successful') acc.successful += 1;
        else if (outcome === 'Processing') acc.processing += 1;
        else if (outcome === 'Failed') acc.failed += 1;
        else if (outcome === 'Rejected') acc.rejected += 1;
        else acc.pending += 1;
        return acc;
      }, { total: 0, pending: 0, processing: 0, successful: 0, failed: 0, rejected: 0, deleted: base.deleted }) : base;
      if (!countResult && !recordsResult) throw new Error('Unable to load modification counts or requests.');
      setRequestCounts(next);
      onCountsChange?.(next);
    } catch (err) {
      if (!silent) showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load modification counts.' });
    }
  }, [onCountsChange]);

  const loadRecords = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams({
        q: search,
        status: statusFilter,
        mode: modeFilter,
      });
      const res = await apiRequest<{ ok: boolean; records: NinModRecordSummary[] }>(
        `/api/admin/nin-modifications?${qs}`,
      );
      setRecords(res.records || []);
    } catch (err) {
      if (!silent) {
        showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load submissions.' });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [search, statusFilter, modeFilter]);

  const loadPricing = useCallback(async () => {
    if (!canManagePricing) return;
    try {
      const res = await apiRequest<{
        ok: boolean;
        pricing: { pricesKobo: Record<string, number>; affidavitAssistanceFeeKobo: number };
      }>('/api/admin/nin-modifications/pricing');
      const next: Record<string, string> = {};
      for (const opt of ALL_NIN_MOD_OPTIONS) {
        const kobo = res.pricing?.pricesKobo?.[opt.key] ?? opt.defaultPriceKobo;
        next[opt.key] = String(kobo / 100);
      }
      setPricesNaira(next);
      setAffidavitFeeNaira(
        String((res.pricing?.affidavitAssistanceFeeKobo ?? DEFAULT_AFFIDAVIT_ASSISTANCE_FEE_KOBO) / 100),
      );
      setPricingLoaded(true);
    } catch (err) {
      setPricingLoaded(false);
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load pricing.' });
    }
  }, [canManagePricing]);

  useEffect(() => {
    void loadRecords();
    void loadRequestCounts();
    const pollId = window.setInterval(() => {
      void loadRecords(true);
      void loadRequestCounts(true);
    }, 15000);
    return () => window.clearInterval(pollId);
  }, [loadRecords, loadRequestCounts]);

  useEffect(() => {
    if (subTab === 'pricing') {
      void loadPricing();
    }
  }, [subTab, loadPricing]);

  const applyQuickStage = async (
    reference: string,
    choice: StageChoice,
    extra?: { note?: string; refundCustomer?: boolean },
  ) => {
    const current = records.find((record) => record.reference === reference);
    const currentStage = current ? recordToStageChoice(current) : null;
    const confirmStatusChange = currentStage === 'successful' && choice !== 'successful';
    if (confirmStatusChange && !window.confirm(`This request is already marked Successful. Do you want to change it to ${choice.charAt(0).toUpperCase() + choice.slice(1)}? The customer may already have received a success notification.`)) return;
    const payload = stageChoiceToPayload(choice);
    setUpdatingRef(reference);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/admin/nin-modifications/${encodeURIComponent(reference)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: payload.status,
            ...(payload.outcome ? { outcome: payload.outcome } : {}),
            ...(confirmStatusChange ? { confirmStatusChange: true } : {}),
            ...(extra?.note !== undefined ? { resultNote: extra.note.trim() } : {}),
            ...(payload.status === 'failed' && extra?.refundCustomer ? { refundCustomer: true } : {}),
          }),
        },
      );
      showToast({ kind: 'success', text: res.message });
      await onRequestActioned?.(reference);
      setPendingFailure(null);
      await Promise.all([loadRecords(), loadRequestCounts()]);
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to update stage.' });
    } finally {
      setUpdatingRef(null);
    }
  };

  const handleDeleteRequest = async (reference: string) => {
    if (!window.confirm(`Hide NIN Modification request ${reference} from normal history? The request, encrypted attachments, financial ledger and audit evidence will be preserved. This does not issue a refund.`)) return;
    setUpdatingRef(reference);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/admin/nin-modifications/${encodeURIComponent(reference)}/delete`,
        { method: 'POST' },
      );
      showToast({ kind: 'success', text: res.message || 'Modification request deleted.' });
      await onRequestActioned?.(reference);
      if (selected?.reference === reference) closeModal();
      await Promise.all([loadRecords(), loadRequestCounts()]);
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to delete modification request.' });
    } finally {
      setUpdatingRef(null);
    }
  };

  const openOrder = useCallback(async (reference: string) => {
    clearFilePreview();
    setLoadingDetail(true);
    setSelected(null);
    setResultFileDraft(null);
    setRefundDraft(false);
    if (resultInputRef.current) resultInputRef.current.value = '';
    try {
      const res = await apiRequest<{ ok: boolean; record: NinModRecordDetail }>(
        `/api/admin/nin-modifications/${encodeURIComponent(reference)}`,
      );
      setSelected(res.record);
      setStageDraft(recordToStageChoice(res.record));
      setTrackingDraft(res.record.trackingId || '');
      setNoteDraft(res.record.resultNote || '');
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load submission details.' });
    } finally {
      setLoadingDetail(false);
    }
  }, [clearFilePreview]);

  useEffect(() => {
    if (!focusReference) return;
    void openOrder(focusReference);
    onFocusHandled?.();
  }, [focusReference, openOrder, onFocusHandled]);

  const closeModal = () => {
    clearFilePreview();
    setSelected(null);
    setResultFileDraft(null);
  };

  const handlePreviewFile = async (key: string, url: string, fileName: string, label: string) => {
    setLoadingPreviewKey(key);
    try {
      const { blob, mimeType, filename } = await fetchAuthenticatedFileBlob(
        url.includes('?') ? `${url}&inline=1` : `${url}?inline=1`,
      );
      const objectUrl = URL.createObjectURL(blob);
      setFilePreview((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          url: objectUrl,
          mimeType: mimeType || blob.type || 'application/octet-stream',
          fileName: filename || fileName,
          label,
        };
      });
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to preview document.' });
    } finally {
      setLoadingPreviewKey(null);
    }
  };

  const handleResultFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setResultFileDraft(null);
      return;
    }
    if (file.size > MAX_NIN_MOD_FILE_BYTES) {
      showToast({ kind: 'error', text: 'Result document cannot exceed 900 KB.' });
      e.target.value = '';
      return;
    }
    try {
      const dataBase64 = await readFileAsBase64(file);
      setResultFileDraft({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataBase64,
      });
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Could not read file.' });
    }
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const currentStage = recordToStageChoice(selected);
    const confirmStatusChange = currentStage === 'successful' && stageDraft !== 'successful';
    if (confirmStatusChange && !window.confirm(`This request is already marked Successful. Do you want to change it to ${stageDraft.charAt(0).toUpperCase() + stageDraft.slice(1)}? The customer may already have received a success notification.`)) return;
    const payload = stageChoiceToPayload(stageDraft);
    setSavingUpdate(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/admin/nin-modifications/${encodeURIComponent(selected.reference)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: payload.status,
            ...(payload.outcome ? { outcome: payload.outcome } : {}),
            ...(confirmStatusChange ? { confirmStatusChange: true } : {}),
            trackingId: trackingDraft.trim(),
            resultNote: noteDraft.trim(),
            refundCustomer: payload.status === 'failed' && refundDraft,
            ...(resultFileDraft
              ? {
                  resultFile: {
                    fieldLabel: 'Result Document',
                    fileName: resultFileDraft.fileName,
                    mimeType: resultFileDraft.mimeType,
                    dataBase64: resultFileDraft.dataBase64,
                  },
                }
              : {}),
          }),
        },
      );
      showToast({ kind: 'success', text: res.message });
      await onRequestActioned?.(selected.reference);
      closeModal();
      await Promise.all([loadRecords(), loadRequestCounts()]);
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to save update.' });
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPricing(true);
    try {
      const pricesKobo: Record<string, number> = {};
      for (const opt of ALL_NIN_MOD_OPTIONS) {
        const val = Number(pricesNaira[opt.key]);
        if (!Number.isFinite(val) || val < 1) {
          showToast({ kind: 'error', text: `Enter a valid price for ${opt.label}.` });
          setSavingPricing(false);
          return;
        }
        pricesKobo[opt.key] = Math.round(val * 100);
      }
      const fee = Number(affidavitFeeNaira);
      if (!Number.isFinite(fee) || fee < 0) {
        showToast({ kind: 'error', text: 'Enter a valid Affidavit assistance fee.' });
        setSavingPricing(false);
        return;
      }

      const saved = await apiRequest<{
        ok: boolean;
        pricing: { pricesKobo: Record<string, number>; affidavitAssistanceFeeKobo: number; updatedAt: string | null };
      }>('/api/admin/nin-modifications/pricing', {
        method: 'PUT',
        body: JSON.stringify({
          pricesKobo,
          affidavitAssistanceFeeKobo: Math.round(fee * 100),
        }),
      });
      if (!saved.ok || !saved.pricing?.pricesKobo) {
        throw new Error('The server did not confirm that the new prices were saved.');
      }
      const persistedInputs: Record<string, string> = {};
      for (const opt of ALL_NIN_MOD_OPTIONS) {
        persistedInputs[opt.key] = String((saved.pricing.pricesKobo[opt.key] ?? pricesKobo[opt.key]) / 100);
      }
      setPricesNaira(persistedInputs);
      setAffidavitFeeNaira(String(saved.pricing.affidavitAssistanceFeeKobo / 100));
      setPricingLoaded(true);
      await onPricingSaved?.();
      showToast({ kind: 'success', text: 'Prices were saved by the server. Customers will be charged the saved database price.' });
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to save prices.' });
    } finally {
      setSavingPricing(false);
    }
  };

  const handleDownload = async (url: string, fallbackName: string) => {
    try {
      await downloadAuthenticatedFile(url, fallbackName);
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Download failed.' });
    }
  };

  const previewIsImage = Boolean(filePreview && filePreview.mimeType.startsWith('image/'));
  const previewIsPdf = Boolean(filePreview && filePreview.mimeType === 'application/pdf');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#083D1F]">
            NIN Modifications, DOB Gaps &amp; Birth Attestations
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Preview and download customer files, move each order through Pending → Processing → Successful / Failed / Rejected, and set prices for every modification type.
          </p>
        </div>
        {canManagePricing && (
          <div className="inline-flex rounded-lg bg-slate-200/80 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSubTab('orders')}
              className={`rounded-md px-3 py-1.5 ${subTab === 'orders' ? 'bg-white text-[#083D1F] shadow-sm' : 'text-slate-600'}`}
            >
              Work Orders
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pricing')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 ${subTab === 'pricing' ? 'bg-white text-[#083D1F] shadow-sm' : 'text-slate-600'}`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              Pricing
            </button>
          </div>
        )}
      </div>

      {subTab === 'orders' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7 gap-3">
          {([
            { key: 'all', label: 'All Modifications', value: requestCounts.total, tone: 'text-[#083D1F]', border: 'hover:border-[#0D5C2F]' },
            { key: 'pending', label: 'Pending', value: requestCounts.pending, tone: 'text-amber-700', border: 'hover:border-amber-500' },
            { key: 'processing', label: 'Processing', value: requestCounts.processing, tone: 'text-sky-700', border: 'hover:border-sky-500' },
            { key: 'succeeded', label: 'Successful', value: requestCounts.successful, tone: 'text-emerald-700', border: 'hover:border-emerald-600' },
            { key: 'failed', label: 'Failed', value: requestCounts.failed, tone: 'text-red-700', border: 'hover:border-red-400' },
            { key: 'rejected', label: 'Rejected', value: requestCounts.rejected, tone: 'text-rose-700', border: 'hover:border-rose-500' },
            { key: 'deleted', label: 'Deleted', value: requestCounts.deleted, tone: 'text-slate-600', border: 'border-slate-200' },
          ] as const).map((item) => item.key === 'deleted' ? (
            <div key={item.key} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-left" title="Historical count from the audit log; hidden requests remain preserved for audit and reconciliation.">
              <span className="block text-[11px] font-medium text-slate-500">{item.label}</span>
              <span className={`mt-1 block font-mono text-2xl font-semibold tabular-nums ${item.tone}`}>{item.value}</span>
              <span className="mt-1 block text-[10px] font-semibold text-slate-500">Audit history</span>
            </div>
          ) : (
            <button key={item.key} type="button" onClick={() => setStatusFilter(item.key)} className={`min-w-0 rounded-xl bg-white border border-slate-200 ${item.border} p-3 text-left shadow-sm transition-colors`}>
              <span className="block break-words text-xs font-semibold leading-tight text-slate-500">{item.label}</span>
              <span className={`mt-2 block font-mono text-2xl font-semibold tabular-nums ${item.tone}`}>{item.value}</span>
              <span className="mt-1 block text-[10px] font-semibold text-slate-500">{statusFilter === item.key ? 'Currently viewing' : 'View requests →'}</span>
            </button>
          ))}
        </div>
      )}

      {subTab === 'orders' ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ref, email, tracking ID…"
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
              />
            </div>
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Forms</option>
              <option value="standard">NIN Modification</option>
              <option value="dob_gap">DOB Gap (6–35 yrs)</option>
              <option value="attestation">Attestation Form</option>
              <option value="delink_mod">Mod with Delink Issue</option>
              <option value="self_unlinking">Self-Service Unlinking</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="succeeded">Successful</option>
              <option value="failed">Failed</option>
              <option value="rejected">Rejected</option>
            </select>
            <button
              type="button"
              onClick={() => void loadRecords()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          <div className="space-y-3">
            {loading ? (
              <div className="rounded-xl bg-white border border-slate-200 py-10 text-center text-xs text-slate-500">
                Loading work orders…
              </div>
            ) : records.length === 0 ? (
              <div className="rounded-xl bg-white border border-slate-200 py-10 text-center text-xs text-slate-500">
                No modification submissions found.
              </div>
            ) : (
              records.map((r) => {
                const currentStage = recordToStageChoice(r);
                const isBusy = updatingRef === r.reference;
                const isFinal = currentStage === 'successful' || currentStage === 'failed' || currentStage === 'rejected';
                const confirmingFail = pendingFailure?.reference === r.reference;

                return (
                  <div
                    key={r.reference}
                    className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 shadow-sm"
                  >
                    {/* Top row: Request summary + Review & Files button */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-mono text-xs font-bold text-[#083D1F]">{r.reference}</span>
                          <span className="text-xs font-semibold text-slate-900">{r.serviceType}</span>
                          <StatusText status={displayStatusText(r)} />
                        </div>
                        <p className="text-xs text-slate-600">
                          <strong className="font-medium text-slate-800">{r.customerName}</strong> ({r.customerEmail})
                          <span className="mx-2 text-slate-300">·</span>
                          {formatDateTime(r.createdAt)}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          <span>
                            Amount: <strong className="font-mono text-[#083D1F]">{formatNaira(r.amountChargedKobo)}</strong>
                          </span>
                          <span>
                            Tracking ID: <strong className="font-mono text-slate-700">{r.trackingId || 'Not set'}</strong>
                          </span>
                          {r.hasAttachments ? (
                            <span className="inline-flex items-center gap-1 text-[#0D5C2F] font-semibold">
                              <FileText className="w-3.5 h-3.5" />
                              {r.attachmentCount} customer file{r.attachmentCount === 1 ? '' : 's'}
                            </span>
                          ) : (
                            <span>No files attached</span>
                          )}
                          {r.hasResultFile && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Result uploaded
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteRequest(r.reference)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => void openOrder(r.reference)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-3 py-2 text-xs font-semibold text-white shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Review &amp; Files
                        </button>
                      </div>
                    </div>

                    {/* 3-Stage Interactive Workflow Strip */}
                    <div className="border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-semibold text-slate-500 mr-1">Stages:</span>

                        {/* Stage 1: Pending */}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void applyQuickStage(r.reference, 'pending')}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${
                            currentStage === 'pending'
                              ? 'border-amber-500 bg-amber-50 text-amber-900'
                              : currentStage === 'processing' || isFinal
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-amber-50'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          1. Pending
                        </button>

                        <span className="text-slate-300">→</span>

                        {/* Stage 2: Processing */}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void applyQuickStage(r.reference, 'processing')}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${
                            currentStage === 'processing'
                              ? 'border-sky-500 bg-sky-50 text-sky-900'
                              : isFinal
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-sky-50'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-sky-50'
                          }`}
                        >
                          <RefreshCw className="w-3 h-3" />
                          2. Processing
                        </button>

                        <span className="text-slate-300">→</span>

                        {/* Stage 3: Successful / Failed / Rejected */}
                        <div className="inline-flex flex-wrap items-center gap-1">
                          <span className="font-semibold text-slate-500 mr-0.5">3.</span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void applyQuickStage(r.reference, 'successful')}
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${
                              currentStage === 'successful'
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-200 bg-white text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Successful
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setPendingFailure({
                                reference: r.reference,
                                choice: 'failed',
                                amountChargedKobo: r.amountChargedKobo,
                                note: r.resultNote || '',
                                refundCustomer: false,
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${
                              currentStage === 'failed'
                                ? 'border-red-600 bg-red-600 text-white'
                                : 'border-slate-200 bg-white text-red-700 hover:bg-red-50'
                            }`}
                          >
                            <XCircle className="w-3 h-3" />
                            Failed
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setPendingFailure({
                                reference: r.reference,
                                choice: 'rejected',
                                amountChargedKobo: r.amountChargedKobo,
                                note: r.resultNote || '',
                                refundCustomer: false,
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${
                              currentStage === 'rejected'
                                ? 'border-red-700 bg-red-700 text-white'
                                : 'border-slate-200 bg-white text-red-700 hover:bg-red-50'
                            }`}
                          >
                            <XCircle className="w-3 h-3" />
                            Rejected
                          </button>
                        </div>

                        {isBusy && (
                          <span className="inline-flex items-center gap-1 text-slate-500 ml-1">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Updating…
                          </span>
                        )}
                      </div>

                      {confirmingFail && pendingFailure && (
                        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 space-y-2 text-xs">
                          <p className="font-semibold text-red-900">
                            Mark {r.reference} as {pendingFailure.choice === 'failed' ? 'Failed' : 'Rejected'}
                          </p>
                          <input
                            type="text"
                            value={pendingFailure.note}
                            onChange={(e) =>
                              setPendingFailure((prev) => (prev ? { ...prev, note: e.target.value } : null))
                            }
                            placeholder="Optional reason or note shown to the customer…"
                            className="w-full rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                          />
                          {r.isRefunded ? (
                            <p className="rounded-md bg-emerald-100 px-2.5 py-2 font-semibold text-emerald-800">Refund already issued — this request cannot be refunded again.</p>
                          ) : (
                            <label className="flex items-center gap-2 text-red-900 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={pendingFailure.refundCustomer}
                                onChange={(e) =>
                                  setPendingFailure((prev) =>
                                    prev ? { ...prev, refundCustomer: e.target.checked } : null,
                                  )
                                }
                                className="h-4 w-4 accent-[#0D5C2F]"
                              />
                              <span>
                                Refund {formatNinModPrice(pendingFailure.amountChargedKobo)} back to customer&apos;s wallet
                              </span>
                            </label>
                          )}
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void applyQuickStage(r.reference, pendingFailure.choice, {
                                  note: pendingFailure.note,
                                  refundCustomer: pendingFailure.refundCustomer,
                                })
                              }
                              className="rounded-md bg-red-700 hover:bg-red-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                            >
                              Confirm {pendingFailure.choice === 'failed' ? 'Failed' : 'Rejected'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingFailure(null)}
                              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        <form onSubmit={handleSavePricing} className="rounded-xl bg-white border border-slate-200 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[#083D1F]">Customer Pricing (₦)</h3>
              <p className="text-xs text-slate-500">
                Set the exact price for every modification type. Saved prices update the landing page, customer dashboard tile, modification forms, and checkout immediately.
              </p>
            </div>
            <button
              type="submit"
              disabled={savingPricing || !pricingLoaded}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingPricing ? 'Saving…' : 'Save Prices'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ALL_NIN_MOD_OPTIONS.map((opt) => (
              <label key={opt.key} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1 text-xs">
                <span className="block font-semibold text-slate-800">{opt.label}</span>
                <span className="block text-[10px] uppercase tracking-wide text-slate-500">
                  {opt.mode === 'standard'
                    ? 'NIN Modification'
                    : opt.mode === 'dob_gap'
                      ? 'DOB Gap (6–35 yrs)'
                      : opt.mode === 'delink_mod'
                        ? 'Mod with Delink Issue'
                        : opt.mode === 'self_unlinking'
                          ? 'Self-Service Unlinking'
                          : 'Attestation Form'}
                </span>
                <input
                  type="number"
                  min={1}
                  step="1"
                  required
                  value={pricesNaira[opt.key] ?? String(opt.defaultPriceKobo / 100)}
                  onChange={(e) => setPricesNaira((prev) => ({ ...prev, [opt.key]: e.target.value }))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900"
                />
              </label>
            ))}

            <label className="rounded-lg border border-[#C6E0D0] bg-[#EEF6F1] p-3 space-y-1 text-xs">
              <span className="block font-semibold text-[#083D1F]">Declaration of Age Assistance Fee</span>
              <span className="block text-[10px] uppercase tracking-wide text-[#0D5C2F]">Attestation add-on</span>
              <input
                type="number"
                min={0}
                step="1"
                required
                value={affidavitFeeNaira}
                onChange={(e) => setAffidavitFeeNaira(e.target.value)}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900"
              />
            </label>
          </div>
        </form>
      )}

      {/* Review & Update Modal */}
      {(loadingDetail || selected) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-[#083D1F] px-5 py-4 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display text-base font-bold">
                  {selected?.serviceType || 'Loading work order…'}
                </h3>
                {selected && (
                  <p className="text-xs font-mono text-white/80">
                    {selected.reference} · {selected.customerEmail}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="p-1 text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {loadingDetail && !selected ? (
                <div className="py-12 text-center text-slate-500">Decrypting submission…</div>
              ) : selected ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-[#EEF6F1] border border-[#C6E0D0] p-3">
                    <div>
                      <span className="block text-[10px] text-slate-500">Full NIN</span>
                      <span className="font-mono font-bold text-[#083D1F]">{selected.nin}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Amount Paid</span>
                      <span className="font-mono font-bold text-[#083D1F]">{formatNaira(selected.amountChargedKobo)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Current Stage</span>
                      <span className="font-semibold text-slate-800">{displayStatusText(selected)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">Submitted</span>
                      <span className="text-slate-700">{formatDateTime(selected.createdAt)}</span>
                    </div>
                  </div>

                  {selected.requestAffidavitAssistance && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 font-medium">
                      Customer requested <strong>Declaration of Age / Affidavit assistance</strong> (fee included in payment).
                    </div>
                  )}

                  {/* Submitted Fields */}
                  <div className="space-y-1.5">
                    <h4 className="font-bold text-slate-800">Submitted Form Details</h4>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {Object.entries(selected.fields).map(([k, v]) =>
                        v ? (
                          <div key={k} className="px-3 py-2 flex justify-between gap-4">
                            <span className="text-slate-500 capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                            <span className="font-medium text-slate-900 text-right">{v}</span>
                          </div>
                        ) : null,
                      )}
                    </div>
                  </div>

                  {/* Customer Uploaded Files with Inline Preview & Download */}
                  {selected.attachments.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-bold text-slate-800">Customer Uploaded Documents</h4>
                      {selected.attachments.map((att) => {
                        const fileUrl = `/api/admin/nin-modifications/${encodeURIComponent(selected.reference)}/files/${att.index}`;
                        const previewKey = `att-${att.index}`;
                        return (
                          <div
                            key={att.index}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-900 truncate">{att.fileName}</p>
                              <p className="text-[11px] text-slate-500">
                                {att.fieldLabel} · {att.mimeType} · {formatBytes(att.sizeBytes)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={loadingPreviewKey === previewKey}
                                onClick={() =>
                                  void handlePreviewFile(previewKey, fileUrl, att.fileName, att.fieldLabel)
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-[#0D5C2F]/30 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] disabled:opacity-60"
                              >
                                {loadingPreviewKey === previewKey ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                                Preview
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDownload(fileUrl, att.fileName)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#0D5C2F] hover:bg-[#0A4B26] px-2.5 py-1.5 text-[11px] font-semibold text-white"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Download
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Inline Document Viewer Pane */}
                  {filePreview && (
                    <div className="rounded-xl border border-[#C6E0D0] bg-slate-50 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 bg-[#EEF6F1] px-3 py-2 border-b border-[#C6E0D0]">
                        <div className="min-w-0">
                          <p className="font-bold text-[#083D1F] truncate">
                            {filePreview.label}: {filePreview.fileName}
                          </p>
                          <p className="text-[10px] text-slate-600">{filePreview.mimeType}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={filePreview.url}
                            download={filePreview.fileName}
                            className="inline-flex items-center gap-1 rounded-md bg-[#0D5C2F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0A4B26]"
                          >
                            <Download className="w-3 h-3" />
                            Save File
                          </a>
                          <button
                            type="button"
                            onClick={clearFilePreview}
                            aria-label="Close preview"
                            className="p-1 text-slate-600 hover:text-slate-900"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="p-3 flex justify-center bg-slate-100">
                        {previewIsImage ? (
                          <img
                            src={filePreview.url}
                            alt={filePreview.fileName}
                            className="max-h-[460px] w-auto rounded-lg object-contain border border-slate-200 bg-white"
                          />
                        ) : previewIsPdf ? (
                          <iframe
                            title={filePreview.fileName}
                            src={filePreview.url}
                            className="w-full h-[460px] rounded-lg border border-slate-200 bg-white"
                          />
                        ) : (
                          <div className="py-10 text-center space-y-2 text-slate-600">
                            <p>Inline preview is not available for {filePreview.mimeType}.</p>
                            <a
                              href={filePreview.url}
                              download={filePreview.fileName}
                              className="inline-flex items-center gap-1 rounded-md bg-[#0D5C2F] px-3 py-1.5 font-semibold text-white"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Download to View
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Admin 3-Stage Update Form */}
                  <form onSubmit={handleSaveOrder} className="space-y-4 border-t border-slate-200 pt-4">
                    <h4 className="font-bold text-[#083D1F]">Update Request Stage, Tracking ID &amp; Result</h4>

                    <div className="space-y-2">
                      <span className="block font-semibold text-slate-700">Select Stage</span>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {([
                          { id: 'pending', label: '1. Pending', cls: 'border-amber-500 bg-amber-50 text-amber-900' },
                          { id: 'processing', label: '2. Processing', cls: 'border-sky-500 bg-sky-50 text-sky-900' },
                          { id: 'successful', label: '3. Successful', cls: 'border-emerald-600 bg-emerald-600 text-white' },
                          { id: 'failed', label: '3. Failed', cls: 'border-red-600 bg-red-600 text-white' },
                          { id: 'rejected', label: '3. Rejected', cls: 'border-red-700 bg-red-700 text-white' },
                        ] as const).map((opt) => {
                          const active = stageDraft === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setStageDraft(opt.id)}
                              className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                                active
                                  ? opt.cls
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">Tracking ID</span>
                        <input
                          type="text"
                          value={trackingDraft}
                          onChange={(e) => setTrackingDraft(e.target.value)}
                          placeholder="e.g. NIMC-TRK-123456"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700">Result Note (Shown to Customer)</span>
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Optional status message or instructions…"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </label>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block font-semibold text-slate-700">
                        Upload Result Slip / PDF (Optional — PDF, JPG, PNG, etc.)
                      </span>
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
                        <input
                          ref={resultInputRef}
                          type="file"
                          accept={ALLOWED_DOC_ACCEPT}
                          onChange={(e) => void handleResultFileChange(e)}
                          className="text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white max-w-full"
                        />
                        {resultFileDraft && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <Upload className="w-3.5 h-3.5" />
                            {resultFileDraft.fileName} ({formatBytes(resultFileDraft.sizeBytes)})
                          </span>
                        )}
                      </div>
                      {selected.hasResultFile && !resultFileDraft && (
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Current result: {selected.resultFileName}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handlePreviewFile(
                                'result',
                                `/api/admin/nin-modifications/${encodeURIComponent(selected.reference)}/result-file`,
                                selected.resultFileName || 'result.pdf',
                                'Result Document',
                              )
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D5C2F] hover:underline"
                          >
                            <Eye className="w-3.5 h-3.5" /> Preview
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleDownload(
                                `/api/admin/nin-modifications/${encodeURIComponent(selected.reference)}/result-file`,
                                selected.resultFileName || 'result.pdf',
                              )
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D5C2F] hover:underline"
                          >
                            <Download className="w-3.5 h-3.5" /> Download
                          </button>
                        </div>
                      )}
                    </div>

                    {(stageDraft === 'failed' || stageDraft === 'rejected') && (
                      selected.isRefunded ? (
                        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">Refund already issued and recorded permanently. A second refund is disabled.</p>
                      ) : (
                        <label className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={refundDraft}
                            onChange={(e) => setRefundDraft(e.target.checked)}
                            className="mt-0.5 h-4 w-4 accent-[#0D5C2F]"
                          />
                          <span className="text-xs font-medium text-amber-900">
                            Automatically refund {formatNinModPrice(selected.amountChargedKobo)} back to the customer&apos;s wallet
                          </span>
                        </label>
                      )
                    )}

                    <div className="flex justify-between gap-2 pt-2">
                      <button
                        type="button"
                        disabled={savingUpdate}
                        onClick={() => void handleDeleteRequest(selected.reference)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Request
                      </button>
                      <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={closeModal}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingUpdate}
                        className="rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
                      >
                        {savingUpdate ? 'Saving…' : 'Save Update'}
                      </button>
                      </div>
                    </div>
                  </form>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
