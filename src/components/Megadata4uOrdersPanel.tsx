import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock3, RefreshCw, RotateCcw } from 'lucide-react';
import { apiRequest, formatDateTime } from '../lib/api.ts';
import { showToast } from '../lib/buttonActivity.ts';

type Order = {
  id: number;
  userId: number;
  customerName: string;
  customerEmail: string;
  reference: string;
  amountKobo: number;
  status: string;
  description: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};
type OrdersResponse = { ok: boolean; orders: Order[] };
type Resolution = 'succeeded' | 'failed';

function money(kobo: number): string {
  return '₦' + (Number(kobo || 0) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const Megadata4uOrdersPanel: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<{ order: Order; resolution: Resolution } | null>(null);
  const [reason, setReason] = useState('');
  const [providerToken, setProviderToken] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<OrdersResponse>('/api/admin/megadata4u/orders?status=pending');
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load pending Virtual Purchase orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const resolve = async () => {
    if (!selected || reason.trim().length < 8 || busy) return;
    const needsToken = selected.resolution === 'succeeded' && selected.order.metadata.serviceType === 'electricity' && String(selected.order.metadata.meterType || '').toUpperCase() === 'PREPAID';
    if (needsToken && !providerToken.trim()) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<{ ok: boolean; message?: string }>(
        '/api/admin/megadata4u/orders/' + encodeURIComponent(selected.order.reference) + '/resolve',
        { method: 'POST', body: JSON.stringify({ resolution: selected.resolution, reason: reason.trim(), providerToken: providerToken.trim() || undefined }) },
      );
      showToast({ kind: 'success', text: result.message || 'Virtual Purchase order resolved.' });
      setSelected(null);
      setReason('');
      setProviderToken('');
      await refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to resolve this order.';
      setError(message);
      showToast({ kind: 'error', text: message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-[#083D1F]">
            <Clock3 className="h-5 w-5" /> Pending Virtual Purchase Orders
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Review orders that received an ambiguous or pending provider response. Check the order in the Megadata4u account before resolving it.
          </p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading || busy}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <strong>Important:</strong> Confirm the provider transaction first. “Confirm delivered” changes only the order status; “Refund failed” returns the reserved wallet amount and writes a refund ledger entry. Neither action calls the provider again.
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {loading && <p className="text-sm text-slate-500">Loading pending orders…</p>}
      {!loading && orders.length === 0 && <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">There are no pending Virtual Purchase orders to reconcile.</div>}

      <div className="space-y-3">
        {orders.map((order) => <article key={order.id} className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold text-slate-500">{order.reference}</p>
              <h3 className="mt-1 font-semibold text-slate-900">{order.description}</h3>
              <p className="mt-1 text-xs text-slate-600">{order.customerName} · {order.customerEmail}</p>
              <p className="mt-1 text-[11px] text-slate-500">Created {formatDateTime(order.createdAt)}</p>
              {typeof order.metadata.providerStatus === 'string' && <p className="mt-2 text-xs text-slate-600">Provider status: {String(order.metadata.providerStatus)}</p>}
              {typeof order.metadata.providerMessage === 'string' && <p className="mt-1 text-xs text-slate-600">{String(order.metadata.providerMessage)}</p>}
            </div>
            <div className="text-right">
              <p className="font-mono text-lg font-bold text-[#083D1F]">{money(order.amountKobo)}</p>
              <span className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold uppercase text-amber-800">Pending</span>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => { setSelected({ order, resolution: 'succeeded' }); setReason(''); setProviderToken(''); setError(''); }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0D5C2F] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
              <CheckCircle2 className="h-3.5 w-3.5" /> Confirm delivered
            </button>
            <button type="button" disabled={busy} onClick={() => { setSelected({ order, resolution: 'failed' }); setReason(''); setProviderToken(''); setError(''); }}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50">
              <RotateCcw className="h-3.5 w-3.5" /> Refund failed order
            </button>
          </div>
          {selected?.order.id === order.id && <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-sm font-semibold text-slate-900">{selected.resolution === 'succeeded' ? 'Confirm provider delivery' : 'Confirm provider failure and refund'}</p>
            <p className="mt-1 text-xs text-slate-600">Enter a brief note describing what you verified in the provider account (8–200 characters).</p>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} rows={2}
              placeholder="Example: Confirmed order reference in provider transaction history."
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0D5C2F]" />
            {selected.resolution === 'succeeded' && selected.order.metadata.serviceType === 'electricity' && <div className="mt-3">
              <label className="block text-xs font-semibold text-slate-700">Provider-issued electricity token {String(selected.order.metadata.meterType || '').toUpperCase() === 'PREPAID' ? '(required for prepaid)' : '(if supplied)'}</label>
              <input value={providerToken} onChange={(event) => setProviderToken(event.target.value)} maxLength={1000}
                placeholder="Enter the token returned by Megadata4u"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0D5C2F]" />
              <p className="mt-1 text-[11px] text-slate-500">The token is encrypted before it is saved and is shown only to the customer who owns this order.</p>
            </div>}
            <div className="mt-2 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => { setSelected(null); setReason(''); setProviderToken(''); }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700">Cancel</button>
              <button type="button" disabled={busy || reason.trim().length < 8 || (selected.resolution === 'succeeded' && selected.order.metadata.serviceType === 'electricity' && String(selected.order.metadata.meterType || '').toUpperCase() === 'PREPAID' && !providerToken.trim())} onClick={() => void resolve()}
                className={`rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 ${selected.resolution === 'succeeded' ? 'bg-[#0D5C2F]' : 'bg-red-700'}`}>
                {busy ? 'Saving…' : 'Confirm resolution'}
              </button>
            </div>
          </div>}
        </article>)}
      </div>
    </section>
  );
};
