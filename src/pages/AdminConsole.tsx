import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  ClipboardList,
  Database,
  Download,
  FileSearch,
  Gauge,
  KeyRound,
  LogOut,
  Menu,
  Palette,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BrandMark } from '../components/BrandMark.tsx';
import { StatusText } from '../components/StatusText.tsx';
import { Megadata4uAdminPanel } from '../components/Megadata4uAdminPanel.tsx';
import { Megadata4uOrdersPanel } from '../components/Megadata4uOrdersPanel.tsx';
import { ReleaseReadinessPanel } from '../components/ReleaseReadinessPanel.tsx';
import { NotificationBellMenu, type BackendNotificationRow } from '../components/NotificationBellMenu.tsx';
import { SiteOptimizerPanel } from '../components/SiteOptimizerPanel.tsx';
import { AdminTeamPanel } from '../components/AdminTeamPanel.tsx';
import { AdminThemePanel } from '../components/AdminThemePanel.tsx';
import { AdminNinModificationsPanel } from '../components/AdminNinModificationsPanel.tsx';
import { AdminDatabasePanel } from '../components/AdminDatabasePanel.tsx';
import { apiRequest, downloadAuthenticatedFile, formatDateTime, formatNaira, getAuthToken, resolveApiUrl } from '../lib/api.ts';
import { showToast } from '../lib/buttonActivity.ts';
import type {
  ApiConfigSummary,
  ApiRequestLogRow,
  AuditLogRow,
  CustomerSummaryRow,
  EndpointMappingEntry,
  PaymentTransactionItem,
  UserProfile,
  VerificationHistoryItem,
  VerificationServiceItem,
  WalletTransactionItem,
} from '../lib/types.ts';

const MAPPABLE_OPERATIONS: Array<{ key: string; label: string; hint: string }> = [
  { key: 'hubbu.balance', label: 'Hubbu Wallet Balance (GET)', hint: '/api/v1/balance' },
  { key: 'nin.verify', label: 'NIN Verification', hint: '/api/v1/nin/verify' },
  { key: 'nin.validation', label: 'NIN Validation', hint: 'Unmapped — awaiting Hubbu documentation' },
  { key: 'nin.info_match', label: 'NIN Information Match', hint: 'Unmapped — awaiting Hubbu documentation' },
  { key: 'nin.modification', label: 'NIN Modification Request', hint: '/api/v1/nin/modification' },
  { key: 'nin.personalisation', label: 'NIN Personalisation', hint: '/api/v1/nin/personalization' },
  { key: 'ipe.clearance', label: 'IPE Clearance', hint: '/api/v1/ipe/clearance' },
  { key: 'bvn.verify', label: 'BVN Verification', hint: '/api/v1/bvn/verify' },
  { key: 'bvn.retrieval', label: 'BVN Retrieval', hint: '/api/v1/bvn/retrieval' },
  { key: 'bvn.info_match', label: 'BVN Information Match', hint: 'Unmapped — awaiting Hubbu documentation' },
  { key: 'bvn.modification', label: 'BVN Modification Request', hint: '/api/v1/bvn/modification' },
  { key: 'cac.verify', label: 'CAC Business Verification', hint: 'Zainverify lookup.php · cac_basic' },
  { key: 'slips.download', label: 'Slips Download (GET)', hint: '/api/v1/slips/download' },
];

const normalizeProviderBaseUrl = (value: string | undefined, providerName = 'Hubbu'): string => {
  const raw = (value || '').trim();
  if (!raw) return providerName.trim().toLowerCase() === 'zainverify' ? 'https://zainverify.com.ng' : 'https://hubbu.com.ng';
  try {
    const parsed = new URL(raw);
    if (providerName.trim().toLowerCase() === 'hubbu' && parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'hubbu.com.ng' && (parsed.pathname === '/' || parsed.pathname === '' || parsed.pathname.replace(/\/+$/, '') === '/api/v1')) {
      parsed.pathname = '/';
      parsed.search = '';
      parsed.hash = '';
      return parsed.toString().replace(/\/$/, '');
    }
  } catch {
    // Keep invalid saved values visible so the admin can correct them.
  }
  return raw.replace(/\/$/, '');
};

const normalizeHubbuEndpointMappings = (mappings: Record<string, EndpointMappingEntry> | undefined, providerName = 'Hubbu') => {
  if (providerName.trim().toLowerCase() === 'zainverify') return { ...(mappings || {}) };
  // Drop stale/undocumented routes from saved settings, then enforce the exact
  // Hubbu paths currently confirmed by its OpenAPI documentation.
  const documentedKeys = new Set(Object.keys(HUBBU_DOCUMENTED_MAPPINGS));
  const normalized: Record<string, EndpointMappingEntry> = Object.fromEntries(
    Object.entries(mappings || {}).filter(([key]) => documentedKeys.has(key)),
  );
  for (const [key, documented] of Object.entries(HUBBU_DOCUMENTED_MAPPINGS)) {
    const saved = normalized[key];
    normalized[key] = { ...(saved || {}), ...documented };
  }
  return normalized;
};

const ZAINVERIFY_DOCUMENTED_MAPPINGS: Record<string, EndpointMappingEntry> = {
  'nin.verify': { path: '/api/verification/nin_by_nin.php', method: 'POST' },
  'bvn.verify': { path: '/api/verification/bvn_full_details_slip.php', method: 'POST' },
  'nin.personalisation': { path: '/api/verification/personalization.php', method: 'POST' },
  'ipe.clearance': { path: '/api/verification/ipe.php', method: 'POST' },
  'ipe.modification': { path: '/api/verification/ipe_modification.php', method: 'POST' },
  'nin.validation': { path: '/api/verification/validation.php', method: 'POST' },
  'nin.lookup': { path: '/api/verification/lookup.php', method: 'POST' },
  'cac.verify': { path: '/api/verification/lookup.php', method: 'POST' },
};

const HUBBU_DOCUMENTED_MAPPINGS: Record<string, EndpointMappingEntry> = {
  'hubbu.balance': { path: '/api/v1/balance', method: 'GET' },
  'nin.verify': { path: '/api/v1/nin/verify', method: 'POST' },
  'nin.modification': { path: '/api/v1/nin/modification', method: 'POST' },
  'nin.personalisation': { path: '/api/v1/nin/personalization', method: 'POST' },
  'ipe.clearance': { path: '/api/v1/ipe/clearance', method: 'POST' },
  'bvn.verify': { path: '/api/v1/bvn/verify', method: 'POST' },
  'bvn.retrieval': { path: '/api/v1/bvn/retrieval', method: 'POST' },
  'bvn.modification': { path: '/api/v1/bvn/modification', method: 'POST' },
  'slips.download': { path: '/api/v1/slips/download', method: 'GET' },
};

type AdminTab = 'overview' | 'customers' | 'verifications' | 'nin-mods' | 'pricing' | 'api' | 'finance' | 'vtu-orders' | 'release-check' | 'logs' | 'megadata4u' | 'optimizer' | 'theme' | 'database' | 'admins';

interface AdminConsoleProps {
  user: UserProfile;
  onRefreshPublicServices: () => Promise<void>;
  onSwitchToCustomer: () => void;
  onLogout: () => Promise<void>;
  registerBackHandler?: (fn: (() => boolean) | null) => void;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  user,
  onRefreshPublicServices,
  onSwitchToCustomer,
  onLogout,
  registerBackHandler,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [ninModInitialSubTab, setNinModInitialSubTab] = useState<'orders' | 'pricing'>('orders');
  const [tabHistory, setTabHistory] = useState<AdminTab[]>([]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [feedback, setFeedbackState] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const setFeedback = useCallback((next: { kind: 'success' | 'error'; text: string } | null) => {
    setFeedbackState(next);
    if (next) {
      showToast({ kind: next.kind, text: next.text });
    }
  }, []);

  const navigateTab = useCallback((next: AdminTab) => {
    setTab((prev) => {
      if (prev === next) return prev;
      setTabHistory((hist) => [...hist.slice(-15), prev]);
      return next;
    });
  }, []);

  const [overview, setOverview] = useState({
    totalCustomers: 0,
    activeCustomers: 0,
    suspendedCustomers: 0,
    totalVerifications: 0,
    succeeded: 0,
    failed: 0,
    pending: 0,
    revenueKobo: 0,
    totalFundedKobo: 0,
    totalWalletLiabilityKobo: 0,
    providerEnvironment: 'mock',
    providerName: 'Unconfigured Provider',
  });
  const [dailySeries, setDailySeries] = useState<Array<{ day: string; total: number; succeeded: number; revenue_kobo: number }>>([]);

  const [customers, setCustomers] = useState<CustomerSummaryRow[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerRoleFilter, setCustomerRoleFilter] = useState<'all' | 'customer' | 'admin'>('all');
  const [selectedCustomerTx, setSelectedCustomerTx] = useState<{ email: string; items: WalletTransactionItem[] } | null>(null);
  const [editingBalanceTarget, setEditingBalanceTarget] = useState<CustomerSummaryRow | null>(null);
  const [balanceForm, setBalanceForm] = useState<{ mode: 'credit' | 'debit' | 'set'; amountNaira: string; reason: string }>({
    mode: 'credit',
    amountNaira: '',
    reason: '',
  });
  const [savingBalance, setSavingBalance] = useState(false);

  const [verifications, setVerifications] = useState<VerificationHistoryItem[]>([]);
  const [manualNinQueue, setManualNinQueue] = useState<Array<{ reference: string; customerEmail: string; maskedNin: string; nin: string; validationType: string; status: string; amountKobo: number; adminNote: string; resultStatus: string; customerResult: string; createdAt: string }>>([]);
  const [selectedVerificationDetail, setSelectedVerificationDetail] = useState<{ verification: Record<string, unknown>; result: Record<string, unknown> | null } | null>(null);
  const [verificationPdfPreview, setVerificationPdfPreview] = useState<{ reference: string; url: string; source: 'official' | 'summary'; note?: string } | null>(null);
  const [loadingVerificationPreview, setLoadingVerificationPreview] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (verificationPdfPreview?.url.startsWith('blob:')) URL.revokeObjectURL(verificationPdfPreview.url);
    };
  }, [verificationPdfPreview?.url]);

  const [verSearch, setVerSearch] = useState('');
  const [verCategory, setVerCategory] = useState('ALL');
  const [verStatus, setVerStatus] = useState('all');

  const [services, setServices] = useState<VerificationServiceItem[]>([]);
  const [apiConfig, setApiConfig] = useState<ApiConfigSummary | null>(null);
  const [apiStats, setApiStats] = useState({ totalCalls: 0, errorCalls: 0 });
  const [hubbuBalance, setHubbuBalance] = useState<{
    ok: boolean;
    balance: number | null;
    currency: string;
    message: string;
    httpStatus: number | null;
    checkedAt: string;
  } | null>(null);
  const [checkingBalance, setCheckingBalance] = useState(false);
  const [loadingZainverifyCatalog, setLoadingZainverifyCatalog] = useState(false);
  const [zainverifyCatalog, setZainverifyCatalog] = useState<Array<{ service: string; label: string; category: string; price: number; available: boolean; fields: Array<{ name: string; label: string; required: boolean; format: string }> }>>([]);
  const [routeProbeResults, setRouteProbeResults] = useState<
    Record<string, { httpStatus: number | null; state: 'reachable' | 'not_found' | 'error' | 'skipped'; note: string }>
  >({});
  const [probingRoutes, setProbingRoutes] = useState(false);
  const [probeMessage, setProbeMessage] = useState<{ kind: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [apiForm, setApiForm] = useState({
    providerName: 'Hubbu',
    baseUrl: 'https://hubbu.com.ng',
    environment: 'mock' as 'mock' | 'sandbox' | 'live',
    apiSecretKey: '',
    paystackSecretKey: '',
    authHeaderType: 'bearer' as 'bearer' | 'x-api-key' | 'api-key' | 'custom',
    authHeaderName: 'Authorization',
    endpointMappings: { ...HUBBU_DOCUMENTED_MAPPINGS } as Record<string, EndpointMappingEntry>,
    timeoutMs: 15000,
    maxRetries: 1,
    paymentGatewayProvider: 'paystack' as const,
    isEnabled: true,
  });

  const [financeTx, setFinanceTx] = useState<WalletTransactionItem[]>([]);
  const [financePayments, setFinancePayments] = useState<PaymentTransactionItem[]>([]);
  const [refundForm, setRefundForm] = useState({ verificationReference: '', reason: '' });

  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [apiLogs, setApiLogs] = useState<ApiRequestLogRow[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<BackendNotificationRow[]>([]);
  const [ninModFocusReference, setNinModFocusReference] = useState<string | null>(null);
  const [ninModCounts, setNinModCounts] = useState({ total: 0, pending: 0, processing: 0, successful: 0, failed: 0, rejected: 0, deleted: 0 });
  const [adminMsgForm, setAdminMsgForm] = useState<{
    target: 'all' | 'single';
    userId: string;
    title: string;
    message: string;
    type: 'info' | 'success' | 'warning';
  }>({ target: 'all', userId: '', title: '', message: '', type: 'info' });
  const [sendingAdminMsg, setSendingAdminMsg] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<{ overview: typeof overview; dailySeries: typeof dailySeries }>('/api/admin/overview');
      setOverview(data.overview);
      setDailySeries(data.dailySeries);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load overview.' });
    }
  }, []);

  const loadCustomers = useCallback(async (q = '', role: 'all' | 'customer' | 'admin' = 'all') => {
    try {
      const data = await apiRequest<{ customers: CustomerSummaryRow[] }>(
        `/api/admin/customers?q=${encodeURIComponent(q)}&role=${encodeURIComponent(role)}`,
      );
      setCustomers(data.customers);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load accounts.' });
    }
  }, []);

  const loadVerifications = useCallback(async () => {
    try {
      const params = new URLSearchParams({ q: verSearch, category: verCategory, status: verStatus });
      const data = await apiRequest<{ verifications: VerificationHistoryItem[] }>(`/api/admin/verifications?${params}`);
      setVerifications(data.verifications);
      const manual = await apiRequest<{ requests: typeof manualNinQueue }>('/api/admin/nin-validation');
      setManualNinQueue(manual.requests || []);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load verifications.' });
    }
  }, [verSearch, verCategory, verStatus]);

  const loadServices = useCallback(async () => {
    try {
      const data = await apiRequest<{ services: VerificationServiceItem[] }>('/api/admin/services');
      setServices(data.services);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load services.' });
    }
  }, []);

  const loadHubbuBalance = useCallback(async () => {
    setCheckingBalance(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        balance: number | null;
        currency: string;
        message: string;
        httpStatus: number | null;
        checkedAt: string;
      }>('/api/admin/hubbu/balance');
      setHubbuBalance(res);
    } catch (err) {
      setHubbuBalance({
        ok: false,
        balance: null,
        currency: 'NGN',
        message: err instanceof Error ? err.message : 'Unable to check Hubbu balance.',
        httpStatus: null,
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setCheckingBalance(false);
    }
  }, []);

  const handleUpdateManualNin = async (
    item: (typeof manualNinQueue)[number],
    status: 'processing' | 'succeeded' | 'failed' | 'needs_reconciliation',
  ) => {
    let resultStatus = item.resultStatus;
    let customerResult = item.customerResult;
    if (status === 'succeeded') {
      const enteredStatus = window.prompt('Enter result: valid, invalid, or not_found', resultStatus || 'valid');
      if (!enteredStatus) return;
      resultStatus = enteredStatus.trim().toLowerCase();
      customerResult = window.prompt('Enter the customer-facing validation result:', customerResult || '') || '';
      if (!customerResult.trim()) {
        setFeedback({ kind: 'error', text: 'A customer-facing result is required before completion.' });
        return;
      }
    }
    const adminNote = window.prompt('Optional admin note for the customer:', item.adminNote || '') ?? item.adminNote;
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/admin/nin-validation/${encodeURIComponent(item.reference)}`,
        { method: 'PATCH', body: JSON.stringify({ status, resultStatus, customerResult, adminNote }) },
      );
      setFeedback({ kind: 'success', text: res.message });
      await Promise.all([loadVerifications(), loadOverview()]);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to update manual NIN Validation request.' });
    }
  };

  const handleResolveVerification = async (reference: string, action: 'approve' | 'fail') => {
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/admin/verifications/${encodeURIComponent(reference)}/resolve`,
        {
          method: 'POST',
          body: JSON.stringify({ action }),
        },
      );
      setFeedback({ kind: 'success', text: res.message });
      await Promise.all([loadVerifications(), loadOverview()]);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to update verification.' });
    }
  };

  const handleArchiveHistory = async (
    resourceType: 'verification_request' | 'payment_transaction' | 'wallet_transaction',
    reference: string,
  ) => {
    const confirmed = window.confirm(
      `Hide history record ${reference} from normal history lists? The underlying record, wallet ledger, and audit evidence will be preserved; this will not issue a refund.`,
    );
    if (!confirmed) return;
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/admin/history/archive', {
        method: 'POST',
        body: JSON.stringify({ resourceType, reference }),
      });
      setFeedback({ kind: 'success', text: res.message });
      await Promise.all([
        loadVerifications(),
        loadFinance(),
        loadOverview(),
      ]);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to archive history.' });
    }
  };

  const handleViewVerificationDetails = async (reference: string) => {
    try {
      const data = await apiRequest<{ verification: Record<string, unknown>; result: Record<string, unknown> | null }>(
        `/api/admin/verifications/${encodeURIComponent(reference)}`,
      );
      setSelectedVerificationDetail(data);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load verification details.' });
    }
  };

  const handlePreviewVerificationPdf = async (reference: string) => {
    setLoadingVerificationPreview(reference);
    try {
      const token = getAuthToken();
      const headers = new Headers({ 'X-Requested-With': 'Verify Plus' });
      if (token) headers.set('Authorization', `Bearer ${token}`);
      const fetchPdf = async (query: string) => fetch(
        resolveApiUrl(`/api/admin/verifications/${encodeURIComponent(reference)}/slip${query}`),
        { method: 'GET', headers, credentials: 'include' },
      );
      let response = await fetchPdf('?inline=1');
      let source = response.headers.get('x-slip-source') || '';
      let contentType = (response.headers.get('content-type') || '').toLowerCase();
      let note: string | undefined;
      if (!response.ok || !contentType.includes('application/pdf') || !source.startsWith('provider_pdf')) {
        let providerError = `Official Hubbu PDF is unavailable (HTTP ${response.status}).`;
        if (contentType.includes('application/json')) {
          const body = await response.json().catch(() => ({})) as { error?: string };
          if (body.error) providerError = body.error;
        }
        response = await fetchPdf('?source=generated&inline=1');
        source = response.headers.get('x-slip-source') || '';
        contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (!response.ok || !contentType.includes('application/pdf') || source !== 'verify-plus-generated-summary') {
          const body = contentType.includes('application/json')
            ? await response.json().catch(() => ({})) as { error?: string }
            : {};
          throw new Error(body.error || providerError);
        }
        note = `${providerError} Showing a clearly labelled Verify Plus summary instead; it is not an official NIN slip.`;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setVerificationPdfPreview({ reference, url, source: source.startsWith('provider_pdf') ? 'official' : 'summary', note });
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to preview the verification PDF.' });
    } finally {
      setLoadingVerificationPreview(null);
    }
  };

  const handleDownloadVerificationPdf = async (reference: string) => {
    try {
      const result = await downloadAuthenticatedFile(
        `/api/admin/verifications/${encodeURIComponent(reference)}/slip`,
        `Verify-Plus-${reference}.pdf`,
      );
      setFeedback({ kind: 'success', text: `Downloaded ${result.filename}.` });
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to download the official PDF.' });
    }
  };

  const notifInFlightRef = useRef(false);
  const notifAbortRef = useRef<AbortController | null>(null);

  const loadAdminNotifications = useCallback(async (background = false) => {
    if (background) {
      if (notifInFlightRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    }

    notifInFlightRef.current = true;
    const controller = new AbortController();
    if (notifAbortRef.current) {
      notifAbortRef.current.abort();
    }
    notifAbortRef.current = controller;

    try {
      const res = await apiRequest<{ ok: boolean; notifications: BackendNotificationRow[] }>(
        '/api/admin/notifications',
        { cache: 'no-store', signal: controller.signal },
        {
          retries: background ? 0 : 1,
          silentNetworkError: background,
          skipActivity: background,
        },
      );
      if (!controller.signal.aborted) {
        setAdminNotifications(res.notifications || []);
      }
    } catch {
      // Silently skip transient notification poll failure; next poll/focus refreshes automatically.
    } finally {
      if (notifAbortRef.current === controller) {
        notifAbortRef.current = null;
        notifInFlightRef.current = false;
      }
    }
  }, []);

  const handleReviewAdminNotification = useCallback(async (notification: BackendNotificationRow) => {
    // Keep the full stored reference (including NT-) so the request detail endpoint can find it.
    const reference = notification.message.match(/\b(?:NT-)?VER-[A-Z0-9-]+\b/i)?.[0] || null;
    if (!reference) {
      setFeedback({ kind: 'error', text: 'This notification does not contain a valid request reference.' });
      return;
    }
    setNinModFocusReference(reference);
    navigateTab('nin-mods');
  }, [navigateTab, setFeedback]);

  const handleAdminNotificationClick = useCallback(async (notification: BackendNotificationRow) => {
    if (notification.isRead) return;
    const isWorkOrder = /^new work order:/i.test(notification.title);
    const reference = isWorkOrder
      ? notification.message.match(/\b(?:NT-)?VER-[A-Z0-9-]+\b/i)?.[0] || null
      : null;
    // A request can have duplicate notification rows. Mark every notification for the same
    // work-order reference read, not just the row that was clicked.
    const matchesNotification = (item: BackendNotificationRow) =>
      item.id === notification.id ||
      Boolean(isWorkOrder && reference && /^new work order:/i.test(item.title) && item.message.includes(reference));
    setAdminNotifications((prev) => prev.map((item) => matchesNotification(item) ? { ...item, isRead: true } : item));
    try {
      if (isWorkOrder && reference) {
        await apiRequest('/api/admin/notifications/work-order-reviewed', {
          method: 'POST',
          body: JSON.stringify({ reference }),
        });
      } else {
        await apiRequest(`/api/admin/notifications/${notification.id}/read`, { method: 'POST' });
      }
      // Reconcile from the authoritative database response; prevent cached GET results from
      // making an already-read notification appear unread again.
      await loadAdminNotifications();
    } catch (err) {
      await loadAdminNotifications();
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to mark notification as read.' });
    }
  }, [loadAdminNotifications, setFeedback]);

  const handleWorkOrderActioned = useCallback(async (reference: string) => {
    try {
      await apiRequest('/api/admin/notifications/work-order-reviewed', {
        method: 'POST',
        body: JSON.stringify({ reference }),
      });
      setAdminNotifications((prev) => prev.map((n) =>
        n.title.toLowerCase().startsWith('new work order:') && n.message.includes(reference)
          ? { ...n, isRead: true }
          : n,
      ));
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Request was updated, but its notification could not be cleared.' });
    }
  }, [setFeedback]);

  const handleSendAdminMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingAdminMsg(true);
    try {
      const payload = {
        target: adminMsgForm.target,
        userId: adminMsgForm.target === 'single' ? Number(adminMsgForm.userId) : undefined,
        title: adminMsgForm.title.trim(),
        message: adminMsgForm.message.trim(),
        type: adminMsgForm.type,
      };
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/admin/notifications/send', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAdminMsgForm((prev) => ({ ...prev, title: '', message: '' }));
      setFeedback({ kind: 'success', text: res.message });
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to send message.' });
    } finally {
      setSendingAdminMsg(false);
    }
  };

  useEffect(() => {
    void loadAdminNotifications(true);
    const pollId = window.setInterval(() => void loadAdminNotifications(true), 15000);
    const handleResume = () => {
      if (!document.hidden && navigator.onLine !== false) {
        void loadAdminNotifications(true);
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleResume);
    return () => {
      window.clearInterval(pollId);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleResume);
      notifAbortRef.current?.abort();
      notifAbortRef.current = null;
      notifInFlightRef.current = false;
    };
  }, [loadAdminNotifications]);

  const loadApiConfig = useCallback(async () => {
    try {
      const data = await apiRequest<{ config: ApiConfigSummary; stats: { totalCalls: number; errorCalls: number } }>('/api/admin/api-config');
      setApiConfig(data.config);
      setApiStats(data.stats);
      setApiForm({
        providerName: data.config.providerName || 'Hubbu',
        baseUrl: normalizeProviderBaseUrl(data.config.baseUrl, data.config.providerName),
        environment: data.config.configuredEnvironment,
        apiSecretKey: '',
        paystackSecretKey: '',
        authHeaderType: data.config.authHeaderType || 'bearer',
        authHeaderName: data.config.authHeaderName || 'Authorization',
        endpointMappings: normalizeHubbuEndpointMappings(data.config.endpointMappings, data.config.providerName),
        timeoutMs: data.config.timeoutMs,
        maxRetries: data.config.maxRetries,
        paymentGatewayProvider: 'paystack',
        isEnabled: data.config.isEnabled,
      });
      if (data.config.environment !== 'mock' && data.config.hasApiKey && (data.config.providerName || '').toLowerCase() === 'hubbu') {
        loadHubbuBalance();
      }
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load API config.' });
    }
  }, [loadHubbuBalance]);

  const loadFinance = useCallback(async () => {
    try {
      const data = await apiRequest<{ transactions: WalletTransactionItem[]; payments: PaymentTransactionItem[] }>('/api/admin/finance');
      setFinanceTx(data.transactions);
      setFinancePayments(data.payments);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load finance data.' });
    }
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      const data = await apiRequest<{ auditLogs: AuditLogRow[]; apiRequestLogs: ApiRequestLogRow[] }>('/api/admin/logs');
      setAuditLogs(data.auditLogs);
      setApiLogs(data.apiRequestLogs);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load logs.' });
    }
  }, []);

  const adminPerms = useMemo(() => user.admin?.permissions || [], [user.admin?.permissions]);
  const hasPermission = useCallback(
    (code: string) => adminPerms.includes(code) || (code === 'admins:manage' && user.admin?.roleName === 'Super Admin'),
    [adminPerms, user.admin?.roleName],
  );

  useEffect(() => {
    if (tab === 'overview' && hasPermission('overview:read')) {
      loadOverview();
      if (hasPermission('verifications:read')) loadVerifications();
      if (hasPermission('pricing:manage')) loadServices();
    }
    if (tab === 'customers' && hasPermission('customers:manage')) loadCustomers(customerSearch, customerRoleFilter);
    if (tab === 'verifications' && hasPermission('verifications:read')) loadVerifications();
    if (tab === 'pricing' && hasPermission('pricing:manage')) loadServices();
    if (tab === 'api' && hasPermission('api_config:manage')) loadApiConfig();
    if (tab === 'finance' && hasPermission('finance:manage')) loadFinance();
    if (tab === 'logs' && hasPermission('audit:read')) loadLogs();
  }, [tab, hasPermission, loadOverview, loadCustomers, customerSearch, customerRoleFilter, loadVerifications, loadServices, loadApiConfig, loadFinance, loadLogs]);

  const handleToggleCustomerStatus = async (c: CustomerSummaryRow) => {
    const nextStatus = c.accountStatus === 'active' ? 'suspended' : 'active';
    try {
      await apiRequest(`/api/admin/customers/${c.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setFeedback({ kind: 'success', text: `Customer ${c.email} marked as ${nextStatus}.` });
      await loadCustomers(customerSearch, customerRoleFilter);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Status update failed.' });
    }
  };

  const openBalanceEditor = (c: CustomerSummaryRow) => {
    setEditingBalanceTarget(c);
    setBalanceForm({ mode: 'credit', amountNaira: '', reason: '' });
  };

  const handleSaveBalanceAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBalanceTarget) return;
    const amt = Number(balanceForm.amountNaira);
    if (!Number.isFinite(amt) || amt < 0) {
      setFeedback({ kind: 'error', text: 'Enter a valid Naira amount.' });
      return;
    }
    setSavingBalance(true);
    try {
      const res = await apiRequest<{ message: string; balanceKobo: number }>(
        `/api/admin/customers/${editingBalanceTarget.id}/wallet-adjust`,
        {
          method: 'POST',
          body: JSON.stringify({
            mode: balanceForm.mode,
            amountNaira: amt,
            reason: balanceForm.reason.trim(),
          }),
        },
      );
      setFeedback({ kind: 'success', text: res.message });
      setEditingBalanceTarget(null);
      await Promise.all([loadCustomers(customerSearch, customerRoleFilter), loadOverview()]);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Could not update wallet balance.' });
    } finally {
      setSavingBalance(false);
    }
  };

  const handleViewCustomerTx = async (c: CustomerSummaryRow) => {
    try {
      const data = await apiRequest<{ transactions: WalletTransactionItem[] }>(`/api/admin/customers/${c.id}/transactions`);
      setSelectedCustomerTx({ email: c.email, items: data.transactions });
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Could not load transactions.' });
    }
  };

  const handleUpdateService = async (
    svc: VerificationServiceItem,
    patch: { baseCostNaira?: number; priceNaira?: number; isEnabled?: boolean; validationPricesNaira?: Record<string, number> },
  ): Promise<boolean> => {
    try {
      // The admin editor works in naira, while the API/database contract is integer kobo.
      // Convert explicitly here so a successful save cannot silently leave the old price in D1.
      const payload: {
        baseCostKobo?: number;
        priceKobo?: number;
        isEnabled?: boolean;
        validationPricesKobo?: Record<string, number>;
      } = {};
      if (patch.baseCostNaira !== undefined) {
        if (!Number.isFinite(patch.baseCostNaira) || patch.baseCostNaira < 0) throw new Error('Enter a valid provider cost.');
        payload.baseCostKobo = Math.round(patch.baseCostNaira * 100);
      }
      if (patch.priceNaira !== undefined) {
        if (!Number.isFinite(patch.priceNaira) || patch.priceNaira < 0) throw new Error('Enter a valid customer price.');
        payload.priceKobo = Math.round(patch.priceNaira * 100);
      }
      if (patch.isEnabled !== undefined) payload.isEnabled = patch.isEnabled;
      if (patch.validationPricesNaira !== undefined) {
        payload.validationPricesKobo = Object.fromEntries(
          Object.entries(patch.validationPricesNaira).map(([key, value]) => {
            if (!Number.isFinite(value) || value <= 0) throw new Error(`Enter a valid price for ${key}.`);
            return [key, Math.round(value * 100)];
          }),
        );
      }
      await apiRequest(`/api/admin/services/${svc.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setFeedback({ kind: 'success', text: `${patch.isEnabled === undefined ? 'Updated' : patch.isEnabled ? 'Enabled' : 'Disabled'} ${svc.name}.` });
      await Promise.all([loadServices(), onRefreshPublicServices()]);
      return true;
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Could not update service.' });
      return false;
    }
  };

  const handleSaveApiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cleanedMappings: Record<string, EndpointMappingEntry> = {};
      for (const [op, entry] of Object.entries(apiForm.endpointMappings)) {
        const trimmedPath = (entry?.path || '').trim();
        if (trimmedPath) {
          cleanedMappings[op] = {
            path: trimmedPath,
            method: entry.method === 'GET' ? 'GET' : 'POST',
            ...(entry.fieldMap ? { fieldMap: entry.fieldMap } : {}),
          };
        }
      }
      const res = await apiRequest<{ message: string }>('/api/admin/api-config', {
        method: 'PUT',
        body: JSON.stringify({
          ...apiForm,
          endpointMappings: cleanedMappings,
        }),
      });
      setFeedback({ kind: 'success', text: res.message });
      await Promise.all([loadApiConfig(), onRefreshPublicServices()]);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to save API configuration.' });
    }
  };

  const handleApplyDocumentedHubbuMappings = () => {
    const useZainverify = apiForm.providerName.trim().toLowerCase() === 'zainverify';
    setApiForm((current) => ({
      ...current,
      endpointMappings: { ...(useZainverify ? ZAINVERIFY_DOCUMENTED_MAPPINGS : HUBBU_DOCUMENTED_MAPPINGS) },
    }));
    setRouteProbeResults({});
    setProbeMessage({
      kind: 'warning',
      text: useZainverify
        ? 'Zainverify endpoint paths loaded. The adapter selects the correct NIN slip/phone route and formats the api_key inside each JSON request. Write endpoints are not probed because probes must not submit paid verification requests.'
        : 'Documented Hubbu v1 paths loaded with the /api/v1 prefix. Unsupported routes remain unmapped until confirmed in Hubbu documentation.',
    });
  };

  const handleSyncZainverifyCatalog = async () => {
    setLoadingZainverifyCatalog(true);
    try {
      const result = await apiRequest<{
        services: Array<{ service: string; label: string; category: string; price: number; available: boolean; fields: Array<{ name: string; label: string; required: boolean; format: string }> }>;
        imported: number;
        cached: boolean;
        message: string;
      }>('/api/admin/api-config/zainverify-service-list', { method: 'POST', body: JSON.stringify({}) });
      setZainverifyCatalog(result.services || []);
      setFeedback({ kind: 'success', text: result.message });
      await onRefreshPublicServices();
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Could not sync the Zainverify service list.' });
    } finally {
      setLoadingZainverifyCatalog(false);
    }
  };

  const handleRunHealthCheck = async () => {
    try {
      const res = await apiRequest<{ health: { status: string; message: string } }>('/api/admin/api-config/health-check', {
        method: 'POST',
      });
      setFeedback({ kind: 'success', text: `Health check (${res.health.status}): ${res.health.message}` });
      await loadApiConfig();
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Health check failed.' });
    }
  };

  const handleProbeRoutes = async () => {
    setProbingRoutes(true);
    setProbeMessage(null);
    try {
      const cleanedMappings: Record<string, { path: string; method: 'POST' | 'GET' }> = {};
      for (const [op, entry] of Object.entries(apiForm.endpointMappings)) {
        const trimmedPath = (entry?.path || '').trim();
        if (trimmedPath.startsWith('/')) {
          cleanedMappings[op] = {
            path: trimmedPath,
            method: entry.method === 'GET' ? 'GET' : 'POST',
          };
        }
      }
      const res = await apiRequest<{
        ok: boolean;
        checkedAt: string;
        results: Record<string, { httpStatus: number | null; state: 'reachable' | 'not_found' | 'error' | 'skipped'; note: string }>;
      }>('/api/admin/api-config/probe-routes', {
        method: 'POST',
        body: JSON.stringify({ endpointMappings: cleanedMappings }),
      });
      setRouteProbeResults(res.results || {});
      const entries = Object.values(res.results || {});
      const missingCount = entries.filter((r) => r.state === 'not_found').length;
      const errCount = entries.filter((r) => r.state === 'error').length;
      const reachableCount = entries.filter((r) => r.state === 'reachable').length;
      const skippedCount = entries.filter((r) => r.state === 'skipped').length;
      if (missingCount > 0 || errCount > 0) {
        setProbeMessage({
          kind: 'warning',
          text: `Safe read-only checks: ${reachableCount} reachable, ${missingCount} returned 404, ${errCount} error(s), ${skippedCount} verification, write and file-download routes skipped. No Hubbu POST requests or customer identity data were sent.`,
        });
      } else {
        setProbeMessage({
          kind: 'success',
          text: `Safe route checks completed: ${reachableCount} read-only GET path(s) responded, ${skippedCount} verification, write and file-download routes were deliberately skipped. No paid verification or customer-data request was submitted.`,
        });
      }
    } catch (err) {
      setProbeMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to check mapped paths right now.',
      });
    } finally {
      setProbingRoutes(false);
    }
  };

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/finance/refund', {
        method: 'POST',
        body: JSON.stringify(refundForm),
      });
      setRefundForm({ verificationReference: '', reason: '' });
      setFeedback({ kind: 'success', text: 'Refund issued atomically to customer wallet.' });
      await loadFinance();
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Refund failed.' });
    }
  };

  const handleBack = useCallback((): boolean => {
    if (mobileNavOpen) {
      setMobileNavOpen(false);
      return true;
    }
    if (editingBalanceTarget) {
      setEditingBalanceTarget(null);
      return true;
    }
    if (selectedCustomerTx) {
      setSelectedCustomerTx(null);
      return true;
    }
    if (tabHistory.length > 0) {
      const prev = tabHistory[tabHistory.length - 1];
      setTabHistory((h) => h.slice(0, -1));
      setTab(prev);
      return true;
    }
    if (tab !== 'overview') {
      setTab('overview');
      return true;
    }
    return false;
  }, [mobileNavOpen, editingBalanceTarget, selectedCustomerTx, tabHistory, tab]);

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(handleBack);
    return () => registerBackHandler(null);
  }, [registerBackHandler, handleBack]);

  const handleExportCsv = async () => {
    try {
      await downloadAuthenticatedFile('/api/admin/finance/export.csv', 'verifyplus-financial-report.csv');
      setFeedback({ kind: 'success', text: 'Financial CSV report downloaded.' });
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Export failed.' });
    }
  };

  const allNavItems: Array<{ id: AdminTab; label: string; permission: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', permission: 'overview:read', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'customers', label: 'Accounts & Balances', permission: 'customers:manage', icon: <Users className="w-4 h-4" /> },
    { id: 'verifications', label: 'Verifications', permission: 'verifications:read', icon: <FileSearch className="w-4 h-4" /> },
    { id: 'nin-mods', label: 'NIN Modifications', permission: 'verifications:read', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'pricing', label: 'Services & Pricing', permission: 'pricing:manage', icon: <SlidersHorizontal className="w-4 h-4" /> },
    { id: 'api', label: 'API Management', permission: 'api_config:manage', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'megadata4u', label: 'Virtual Purchases', permission: 'api_config:manage', icon: <Activity className="w-4 h-4" /> },
    { id: 'optimizer', label: 'Site Optimizer', permission: 'api_config:manage', icon: <Gauge className="w-4 h-4" /> },
    { id: 'theme', label: 'Theme & Brand', permission: 'api_config:manage', icon: <Palette className="w-4 h-4" /> },
    { id: 'release-check', label: 'Release Check', permission: 'api_config:manage', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'finance', label: 'Finance & Reports', permission: 'finance:manage', icon: <Wallet className="w-4 h-4" /> },
    { id: 'vtu-orders', label: 'VTU Orders', permission: 'finance:manage', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'logs', label: 'Audit & API Logs', permission: 'audit:read', icon: <Activity className="w-4 h-4" /> },
    { id: 'database', label: 'Database & Backup', permission: 'admins:manage', icon: <Database className="w-4 h-4" /> },
    { id: 'admins', label: 'Admins & Roles', permission: 'admins:manage', icon: <UserCog className="w-4 h-4" /> },
  ];
  const navItems = allNavItems.filter((item) => hasPermission(item.permission));

  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((n) => n.id === tab)) {
      setTab(navItems[0].id);
    }
  }, [navItems, tab]);

  const Sidebar = (
    <div className="flex flex-col h-full bg-[#083D1F] text-white">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <BrandMark tone="dark" />
        <button type="button" onClick={() => setMobileNavOpen(false)} className="lg:hidden p-1 text-emerald-200">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="px-5 py-4 border-b border-white/10">
        <p className="text-xs text-emerald-300 font-medium">{user.admin?.roleName || 'Administrator'}</p>
        <p className="mt-0.5 text-sm font-medium text-white truncate">{user.fullName}</p>
      </div>
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => { navigateTab(item.id); setMobileNavOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
              tab === item.id ? 'bg-white/15 text-white' : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={onSwitchToCustomer}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-emerald-100 hover:bg-white/10 mt-3 pt-3 border-t border-white/10 text-left"
        >
          <ShieldCheck className="w-4 h-4 text-emerald-300" />
          <span>Customer View</span>
        </button>
      </nav>
      <div className="p-4 border-t border-white/10">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-white/15 text-xs font-medium text-emerald-100 hover:text-white hover:bg-white/10"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F3F6F4] flex">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{Sidebar}</aside>
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">{Sidebar}</div>
          <button type="button" onClick={() => setMobileNavOpen(false)} className="flex-1 bg-slate-950/60" aria-label="Close menu" />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {tab !== 'overview' ? (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                className="inline-flex items-center gap-1 px-2.5 py-2 -ml-2 rounded-lg text-xs font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] min-h-[40px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back</span>
              </button>
            ) : (
              <button type="button" onClick={() => setMobileNavOpen(true)} className="lg:hidden p-2 -ml-2 text-slate-600" aria-label="Open menu">
                <Menu className="w-5 h-5" />
              </button>
            )}
            <h1 className="font-display text-lg font-bold text-[#083D1F]">
              Admin · {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <NotificationBellMenu
              serverNotifications={adminNotifications}
              onReviewWorkOrder={handleReviewAdminNotification}
              onNotificationClick={handleAdminNotificationClick}
              onRefreshServer={loadAdminNotifications}
              footerLabel="Manage Low-Balance Alerts"
              onFooterClick={() => navigateTab('megadata4u')}
            />
            <span className="hidden sm:inline text-xs font-mono text-slate-600 whitespace-nowrap">
              Mode: {overview.providerEnvironment.toUpperCase()}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">

          {tab === 'megadata4u' && hasPermission('api_config:manage') && <Megadata4uAdminPanel />}
          {tab === 'vtu-orders' && hasPermission('finance:manage') && <Megadata4uOrdersPanel />}
          {tab === 'release-check' && hasPermission('api_config:manage') && <ReleaseReadinessPanel />}
          {tab === 'optimizer' && hasPermission('api_config:manage') && <SiteOptimizerPanel />}
          {tab === 'theme' && hasPermission('api_config:manage') && <AdminThemePanel />}
          {tab === 'database' && hasPermission('admins:manage') && <AdminDatabasePanel />}
          {tab === 'nin-mods' && hasPermission('verifications:read') && (
            <AdminNinModificationsPanel
              canManagePricing={hasPermission('pricing:manage')}
              initialSubTab={ninModInitialSubTab}
              focusReference={ninModFocusReference}
              onFocusHandled={() => setNinModFocusReference(null)}
              onRequestActioned={handleWorkOrderActioned}
              onCountsChange={setNinModCounts}
              onPricingSaved={async () => {
                await Promise.all([loadServices(), onRefreshPublicServices()]);
              }}
            />
          )}
          {tab === 'admins' && hasPermission('admins:manage') && (
            <AdminTeamPanel
              currentUserId={user.id}
              currentUserPermissions={
                user.admin?.roleName === 'Super Admin' && !adminPerms.includes('admins:manage')
                  ? [...adminPerms, 'admins:manage']
                  : adminPerms
              }
            />
          )}

          {/* OVERVIEW */}
          {tab === 'overview' && hasPermission('overview:read') && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl bg-[#083D1F] text-white p-4">
                  <p className="text-xs text-slate-400">Verification Revenue</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">{formatNaira(overview.revenueKobo)}</p>
                  <p className="mt-1 text-xs text-slate-400">Verified checks settled</p>
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Registered Customers</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-[#083D1F] tabular-nums">{overview.totalCustomers}</p>
                  <p className="mt-1 text-xs text-slate-500">{overview.activeCustomers} active · {overview.suspendedCustomers} suspended</p>
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Verified Wallet Funding</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">{formatNaira(overview.totalFundedKobo)}</p>
                  <p className="mt-1 text-xs text-slate-500">Liability: {formatNaira(overview.totalWalletLiabilityKobo)}</p>
                </div>
              </div>

              {/* Clickable Verification Status Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setVerStatus('all');
                    navigateTab('verifications');
                  }}
                  className="rounded-xl bg-white border border-slate-200 hover:border-[#0D5C2F] hover:shadow-sm p-4 text-left transition-all"
                >
                  <p className="text-xs font-medium text-slate-500">Total Verifications</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-[#083D1F] tabular-nums">{overview.totalVerifications}</p>
                  <p className="mt-1 text-[11px] font-semibold text-[#0D5C2F]">View all →</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVerStatus('pending');
                    navigateTab('verifications');
                  }}
                  className="rounded-xl bg-white border border-slate-200 hover:border-amber-500 hover:shadow-sm p-4 text-left transition-all"
                >
                  <p className="text-xs font-medium text-slate-500">Pending Verifications</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-amber-700 tabular-nums">{overview.pending}</p>
                  <p className="mt-1 text-[11px] font-semibold text-amber-700">Review &amp; approve →</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVerStatus('succeeded');
                    navigateTab('verifications');
                  }}
                  className="rounded-xl bg-white border border-slate-200 hover:border-emerald-600 hover:shadow-sm p-4 text-left transition-all"
                >
                  <p className="text-xs font-medium text-slate-500">Successful Verifications</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">{overview.succeeded}</p>
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700">View passed →</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVerStatus('failed');
                    navigateTab('verifications');
                  }}
                  className="rounded-xl bg-white border border-slate-200 hover:border-red-400 hover:shadow-sm p-4 text-left transition-all"
                >
                  <p className="text-xs font-medium text-slate-500">Failed Verifications</p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-red-700 tabular-nums">{overview.failed}</p>
                  <p className="mt-1 text-[11px] font-semibold text-red-700">View failed →</p>
                </button>
                <div
                  className="col-span-2 lg:col-span-1 rounded-xl bg-white border border-slate-200 hover:border-violet-500 hover:shadow-sm p-4 text-left transition-all"
                >
                  <button type="button" onClick={() => navigateTab('nin-mods')} className="block w-full text-left">
                    <p className="text-xs font-medium text-slate-500">NIN Modification Requests</p>
                    <p className="mt-1.5 font-mono text-2xl font-semibold text-violet-700 tabular-nums">{ninModCounts.total}</p>
                  </button>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {([
                      { key: 'pending', label: 'Pending', value: ninModCounts.pending, tone: 'text-amber-700', border: 'hover:border-amber-400' },
                      { key: 'processing', label: 'Processing', value: ninModCounts.processing, tone: 'text-sky-700', border: 'hover:border-sky-400' },
                      { key: 'successful', label: 'Successful', value: ninModCounts.successful, tone: 'text-emerald-700', border: 'hover:border-emerald-400' },
                      { key: 'failed', label: 'Failed', value: ninModCounts.failed, tone: 'text-red-700', border: 'hover:border-red-400' },
                      { key: 'rejected', label: 'Rejected', value: ninModCounts.rejected, tone: 'text-rose-700', border: 'hover:border-rose-400' },
                      { key: 'deleted', label: 'Deleted', value: ninModCounts.deleted, tone: 'text-slate-600', border: 'hover:border-slate-400' },
                    ] as const).map((item) => (
                      <button key={item.key} type="button" onClick={(event) => { event.stopPropagation(); navigateTab('nin-mods'); }} className={`min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-left transition-colors ${item.border}`}>
                        <span className="block break-words text-[10px] leading-tight font-semibold text-slate-500">{item.label}</span>
                        <span className={`mt-0.5 block font-mono text-lg font-bold tabular-nums ${item.tone}`}>{item.value}</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-violet-700">Tap a status to open the modification workspace →</p>
                </div>
              </div>

              {/* Admin workspace shortcuts: every permitted area is visible without opening the hamburger menu. */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#083D1F]">Admin Workspace</h2>
                    <p className="mt-1 text-xs text-slate-500">Open any service, request queue, account, or management tool directly from this grid.</p>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">{navItems.length} accessible sections</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                  {navItems.filter((item) => item.id !== 'overview').map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTab(item.id)}
                      className="group min-h-[108px] rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-700 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
                    >
                      <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-[#0D5C2F] group-hover:bg-[#083D1F] group-hover:text-white">
                        {item.icon}
                      </span>
                      <span className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-900">{item.label}{item.id === 'nin-mods' && <span title={`${ninModCounts.pending} pending modification requests`} className="inline-flex min-w-6 items-center justify-center rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-800">{ninModCounts.pending}</span>}</span>
                      <span className="mt-1 block text-[11px] text-slate-500">Open workspace →</span>
                    </button>
                  ))}
                </div>
              </section>

              {hasPermission('verifications:read') && (
                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#083D1F]">Recent Service Requests</h2>
                      <p className="mt-1 text-xs text-slate-500">Review and resolve verification requests without leaving the overview.</p>
                    </div>
                    <button type="button" onClick={() => navigateTab('verifications')} className="rounded-lg border border-emerald-800 px-3 py-2 text-xs font-semibold text-[#083D1F] hover:bg-emerald-50">View all requests</button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Request / Customer</th>
                          <th className="px-4 py-3 font-semibold">Service</th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                          <th className="px-4 py-3 text-right font-semibold">Fee</th>
                          <th className="px-4 py-3 text-right font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {verifications.filter((v) => !/modification|dob gap|attestation/i.test(`${v.serviceCode || ''} ${v.serviceName || ''}`)).slice(0, 8).length === 0 ? (
                          <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No non-modification service requests found yet.</td></tr>
                        ) : verifications.filter((v) => !/modification|dob gap|attestation/i.test(`${v.serviceCode || ''} ${v.serviceName || ''}`)).slice(0, 8).map((v) => {
                          const isPending = v.status === 'pending' || v.status === 'processing' || v.status === 'needs_reconciliation';
                          return (
                            <tr key={v.reference} className="hover:bg-slate-50">
                              <td className="px-4 py-3">
                                <p className="font-mono font-semibold text-slate-800">{v.reference}</p>
                                <p className="mt-1 text-slate-500">{v.customerEmail}</p>
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-semibold text-slate-900">{v.serviceName}</p>
                                <p className="mt-1 font-mono text-[10px] text-slate-500">{v.maskedIdentifier}</p>
                              </td>
                              <td className="px-4 py-3"><StatusText status={v.status} /></td>
                              <td className="px-4 py-3 text-right font-mono font-semibold whitespace-nowrap">{formatNaira(v.amountChargedKobo)}</td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {isPending ? (
                                  <span className="inline-flex gap-1.5">
                                    <button type="button" onClick={() => void handleResolveVerification(v.reference, 'approve')} className="rounded-md bg-[#0D5C2F] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#083D1F]">Approve</button>
                                    <button type="button" onClick={() => void handleResolveVerification(v.reference, 'fail')} className="rounded-md border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100">Fail</button>
                                  </span>
                                ) : <span className="text-[11px] text-slate-400">Settled</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {hasPermission('verifications:read') && (
                <section className="space-y-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#083D1F]">NIN Modification Requests</h2>
                    <p className="mt-1 text-xs text-slate-500">Review, update status, upload result files, and manage modification requests from the overview.</p>
                  </div>
                  <AdminNinModificationsPanel
                    canManagePricing={hasPermission('pricing:manage')}
                    initialSubTab="orders"
                    focusReference={ninModFocusReference}
                    onFocusHandled={() => setNinModFocusReference(null)}
                    onRequestActioned={handleWorkOrderActioned}
                    onCountsChange={setNinModCounts}
                    onPricingSaved={async () => {
                      await Promise.all([loadServices(), onRefreshPublicServices()]);
                    }}
                  />
                </section>
              )}

              <div className="rounded-xl bg-white border border-slate-200 p-6">
                <h2 className="font-display text-base font-semibold text-[#083D1F]">Daily Verification Activity (Last 14 Days)</h2>
                <div className="h-72 mt-4">
                  {dailySeries.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-slate-500">
                      Activity chart populates once verification requests are processed.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dailySeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Area type="monotone" dataKey="total" name="Total Requests" stroke="#083D1F" fill="#083D1F" fillOpacity={0.08} />
                        <Area type="monotone" dataKey="succeeded" name="Succeeded" stroke="#059669" fill="#059669" fillOpacity={0.18} />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ACCOUNTS & COIN BALANCES */}
          {tab === 'customers' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search name, email, or phone…"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/80 text-xs font-semibold">
                  {([
                    { id: 'all', label: 'All Accounts' },
                    { id: 'customer', label: 'Customers' },
                    { id: 'admin', label: 'Admins' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCustomerRoleFilter(opt.id)}
                      className={`px-3 py-1.5 rounded-md transition-colors ${
                        customerRoleFilter === opt.id ? 'bg-white text-[#083D1F] shadow-sm' : 'text-slate-600 hover:text-[#083D1F]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Account Holder</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Coin / Wallet Balance</th>
                      <th className="py-3 px-4 text-right">Total Spent</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.length === 0 ? (
                      <tr><td colSpan={6} className="py-8 text-center text-slate-500">No matching accounts found.</td></tr>
                    ) : customers.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{c.fullName}</p>
                          <p className="text-xs text-slate-500">{c.email}{c.phone ? ` · ${c.phone}` : ''}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-block text-[11px] font-semibold uppercase tracking-wide ${c.accountRole === 'admin' ? 'text-[#0D5C2F]' : 'text-slate-600'}`}>
                            {c.accountRole === 'admin' ? 'Admin' : 'Customer'}
                          </span>
                        </td>
                        <td className="py-3 px-4"><StatusText status={c.accountStatus} /></td>
                        <td className="py-3 px-4 text-right font-mono text-sm font-semibold text-[#083D1F] tabular-nums">
                          {formatNaira(c.balanceKobo)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {formatNaira(c.totalSpentKobo)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => openBalanceEditor(c)}
                            className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] text-white text-xs font-semibold"
                          >
                            Edit Balance
                          </button>
                          <button type="button" onClick={() => handleViewCustomerTx(c)} className="text-xs font-medium text-slate-700 hover:underline">
                            History
                          </button>
                          {c.accountRole !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => handleToggleCustomerStatus(c)}
                              className={`text-xs font-medium hover:underline ${c.accountStatus === 'active' ? 'text-red-700' : 'text-emerald-700'}`}
                            >
                              {c.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Send Admin Message to Customer Notification Bell */}
              <form onSubmit={handleSendAdminMessage} className="rounded-xl bg-white border border-slate-200 p-5 space-y-3.5">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#083D1F]">Send Message to Customer Bell</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Messages sent here appear directly inside customers&apos; Notification Bell alongside deposit notifications.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-slate-700">Recipient</span>
                    <select
                      value={adminMsgForm.target}
                      onChange={(e) => setAdminMsgForm((p) => ({ ...p, target: e.target.value as 'all' | 'single' }))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="all">All Customers</option>
                      <option value="single">Single Customer</option>
                    </select>
                  </label>
                  {adminMsgForm.target === 'single' ? (
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-slate-700">Select Customer</span>
                      <select
                        required
                        value={adminMsgForm.userId}
                        onChange={(e) => setAdminMsgForm((p) => ({ ...p, userId: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Choose account…</option>
                        {customers.filter((c) => c.accountRole === 'customer').map((c) => (
                          <option key={c.id} value={String(c.id)}>
                            {c.fullName} ({c.email})
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-slate-700">Notice Style</span>
                      <select
                        value={adminMsgForm.type}
                        onChange={(e) => setAdminMsgForm((p) => ({ ...p, type: e.target.value as 'info' | 'success' | 'warning' }))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="info">Announcement (Info)</option>
                        <option value="success">Good News (Success)</option>
                        <option value="warning">Important (Warning)</option>
                      </select>
                    </label>
                  )}
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-slate-700">Title</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      placeholder="e.g. Weekend Maintenance Notice"
                      value={adminMsgForm.title}
                      onChange={(e) => setAdminMsgForm((p) => ({ ...p, title: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                </div>
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-slate-700">Message</span>
                  <textarea
                    required
                    minLength={4}
                    maxLength={600}
                    rows={2}
                    placeholder="Write the message customers should see when they open their notification bell…"
                    value={adminMsgForm.message}
                    onChange={(e) => setAdminMsgForm((p) => ({ ...p, message: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <div>
                  <button
                    type="submit"
                    disabled={sendingAdminMsg}
                    className="rounded-lg bg-[#0D5C2F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#083D1F] disabled:opacity-60"
                  >
                    {sendingAdminMsg ? 'Sending…' : 'Send Message'}
                  </button>
                </div>
              </form>

              {editingBalanceTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
                  <form onSubmit={handleSaveBalanceAdjust} className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
                    <div className="bg-[#083D1F] px-5 py-4 text-white flex items-center justify-between">
                      <div>
                        <h3 className="font-display text-base font-bold">Edit Wallet Balance</h3>
                        <p className="text-xs text-emerald-200 truncate">{editingBalanceTarget.email}</p>
                      </div>
                      <button type="button" onClick={() => setEditingBalanceTarget(null)} aria-label="Close" className="p-1 text-emerald-100 hover:text-white">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-5 space-y-4">
                      <div className="rounded-xl bg-[#EEF6F1] border border-[#C6E0D0] px-4 py-3 flex items-center justify-between">
                        <span className="text-xs font-medium text-[#083D1F]">Current Balance</span>
                        <span className="font-mono text-lg font-bold text-[#0D5C2F] tabular-nums">
                          {formatNaira(editingBalanceTarget.balanceKobo)}
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Action</label>
                        <div className="grid grid-cols-3 gap-2">
                          {([
                            { id: 'credit', label: 'Add (+)' },
                            { id: 'debit', label: 'Deduct (−)' },
                            { id: 'set', label: 'Set Exact' },
                          ] as const).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setBalanceForm((p) => ({ ...p, mode: m.id }))}
                              className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                                balanceForm.mode === m.id
                                  ? 'bg-[#0D5C2F] text-white border-[#0D5C2F]'
                                  : 'bg-white text-slate-700 border-slate-300 hover:border-[#0D5C2F]'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {balanceForm.mode === 'set' ? 'New Exact Balance (₦)' : 'Amount (₦)'}
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          max={50000000}
                          step="0.01"
                          placeholder="e.g. 5000"
                          value={balanceForm.amountNaira}
                          onChange={(e) => setBalanceForm((p) => ({ ...p, amountNaira: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Reason (Saved in Audit Log)</label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={200}
                          placeholder="e.g. Manual bank transfer credit"
                          value={balanceForm.reason}
                          onChange={(e) => setBalanceForm((p) => ({ ...p, reason: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D5C2F] focus:outline-none"
                        />
                      </div>

                      {balanceForm.amountNaira !== '' && Number.isFinite(Number(balanceForm.amountNaira)) && (
                        <p className="text-xs text-slate-600">
                          New balance preview:{' '}
                          <span className="font-mono font-bold text-[#083D1F] tabular-nums">
                            {formatNaira(
                              balanceForm.mode === 'credit'
                                ? editingBalanceTarget.balanceKobo + Math.round(Number(balanceForm.amountNaira) * 100)
                                : balanceForm.mode === 'debit'
                                  ? Math.max(0, editingBalanceTarget.balanceKobo - Math.round(Number(balanceForm.amountNaira) * 100))
                                  : Math.round(Number(balanceForm.amountNaira) * 100),
                            )}
                          </span>
                        </p>
                      )}

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setEditingBalanceTarget(null)}
                          className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingBalance}
                          className="px-5 py-2 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-xs font-semibold text-white"
                        >
                          {savingBalance ? 'Saving…' : 'Update Balance'}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {selectedCustomerTx && (
                <div className="rounded-xl bg-white border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-display text-sm font-semibold">Transactions · {selectedCustomerTx.email}</h3>
                    <button type="button" onClick={() => setSelectedCustomerTx(null)} className="text-xs text-slate-500 hover:text-slate-900">Close</button>
                  </div>
                  {selectedCustomerTx.items.length === 0 ? (
                    <p className="text-xs text-slate-500">No transactions yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {selectedCustomerTx.items.map((t) => (
                        <div key={t.reference} className="py-2 flex justify-between gap-4">
                          <span>{t.description} <span className="font-mono text-slate-400">({t.reference})</span></span>
                          <span className="font-mono font-semibold tabular-nums">{t.type === 'debit' ? '−' : '+'}{formatNaira(t.amountKobo)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VERIFICATIONS */}
          {tab === 'verifications' && (
            <div className="space-y-4">
              <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Manual NIN Validation queue</h3>
                    <p className="text-xs text-slate-600">These requests are handled inside VerifyPlus. They are not sent to Hubbu.</p>
                  </div>
                  <button type="button" onClick={() => void loadVerifications()} className="rounded-md border border-emerald-700 px-3 py-1.5 text-xs font-semibold text-emerald-800">Refresh queue</button>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full min-w-[900px] text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500"><tr><th className="p-2">Reference / Customer</th><th className="p-2">NIN</th><th className="p-2">Validation type</th><th className="p-2">Status</th><th className="p-2 text-right">Paid</th><th className="p-2">Admin actions</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {manualNinQueue.length === 0 ? <tr><td colSpan={6} className="p-5 text-center text-slate-500">No manual NIN Validation requests yet.</td></tr> : manualNinQueue.map((item) => (
                        <tr key={item.reference}>
                          <td className="p-2"><p className="font-mono font-semibold">{item.reference}</p><p>{item.customerEmail}</p><p className="text-slate-400">{new Date(item.createdAt).toLocaleString()}</p></td>
                          <td className="p-2 font-mono font-semibold">{item.nin || item.maskedNin}</td>
                          <td className="p-2">{item.validationType}</td>
                          <td className="p-2">{item.status}</td>
                          <td className="p-2 text-right font-mono">{formatNaira(item.amountKobo)}</td>
                          <td className="p-2"><div className="flex flex-wrap gap-1">
                            {item.status !== 'succeeded' && item.status !== 'failed' && <button type="button" onClick={() => void handleUpdateManualNin(item, 'processing')} className="rounded bg-slate-100 px-2 py-1 font-semibold">Processing</button>}
                            {item.status !== 'succeeded' && item.status !== 'failed' && <button type="button" onClick={() => void handleUpdateManualNin(item, 'succeeded')} className="rounded bg-emerald-700 px-2 py-1 font-semibold text-white">Complete</button>}
                            {item.status !== 'failed' && item.status !== 'succeeded' && <button type="button" onClick={() => void handleUpdateManualNin(item, 'failed')} className="rounded bg-red-50 px-2 py-1 font-semibold text-red-700">Reject & refund</button>}
                            {item.status !== 'succeeded' && item.status !== 'failed' && <button type="button" onClick={() => void handleUpdateManualNin(item, 'needs_reconciliation')} className="rounded bg-amber-50 px-2 py-1 font-semibold text-amber-800">Needs review</button>}
                          </div>{item.adminNote && <p className="mt-1 max-w-[220px] text-slate-500">{item.adminNote}</p>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <div className="flex flex-wrap gap-3">
                <input
                  type="text"
                  value={verSearch}
                  onChange={(e) => setVerSearch(e.target.value)}
                  placeholder="Search reference or customer email…"
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm min-w-[220px]"
                />
                <select value={verCategory} onChange={(e) => setVerCategory(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="ALL">All Categories</option>
                  <option value="NIN">NIN</option>
                  <option value="BVN">BVN</option>
                  <option value="CAC">CAC</option>
                  <option value="MODIFICATION">Modifications</option>
                </select>
                <select value={verStatus} onChange={(e) => setVerStatus(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending / Needs Review</option>
                  <option value="succeeded">Verified / Succeeded</option>
                  <option value="failed">Failed</option>
                  <option value="needs_reconciliation">Needs Status Check</option>
                </select>
                <button type="button" onClick={loadVerifications} className="px-4 py-2 rounded-lg bg-[#083D1F] text-white text-xs font-semibold">
                  Apply
                </button>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Service</th>
                      <th className="py-3 px-4">Masked ID</th>
                      <th className="py-3 px-4">Provider Status</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Fee</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {verifications.length === 0 ? (
                      <tr><td colSpan={8} className="py-8 text-center text-slate-500">No matching verification requests.</td></tr>
                    ) : verifications.map((v) => {
                      const isPending = v.status === 'pending' || v.status === 'processing' || v.status === 'needs_reconciliation';
                      return (
                        <tr key={v.reference} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            <p>{v.reference}</p>
                            <button type="button" onClick={() => void handleViewVerificationDetails(v.reference)} className="mt-1 text-[11px] font-semibold text-[#0D5C2F] hover:underline">View full details</button>
                          </td>
                          <td className="py-3 px-4">{v.customerEmail}</td>
                          <td className="py-3 px-4 font-medium text-slate-900">{v.serviceName}</td>
                          <td className="py-3 px-4 font-mono tabular-nums">{v.maskedIdentifier}</td>
                          <td className="py-3 px-4 font-mono text-slate-600">{v.providerStatus || '—'}</td>
                          <td className="py-3 px-4"><StatusText status={v.status} /></td>
                          <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">{formatNaira(v.amountChargedKobo)}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {isPending ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleResolveVerification(v.reference, 'approve')}
                                    className="rounded-md bg-[#0D5C2F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#083D1F]"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleResolveVerification(v.reference, 'fail')}
                                    className="rounded-md border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                                  >
                                    Fail
                                  </button>
                                </>
                              ) : (
                                <span className="text-[11px] text-slate-400">Settled</span>
                              )}
                              {v.status === 'succeeded' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={loadingVerificationPreview === v.reference}
                                    onClick={() => void handlePreviewVerificationPdf(v.reference)}
                                    className="rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#0D5C2F] disabled:opacity-60"
                                  >
                                    {loadingVerificationPreview === v.reference ? 'Loading preview…' : 'Preview PDF'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDownloadVerificationPdf(v.reference)}
                                    className="rounded-md border border-[#0D5C2F] px-2.5 py-1 text-[11px] font-semibold text-[#0D5C2F] hover:bg-emerald-50"
                                  >
                                    Download PDF
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleArchiveHistory('verification_request', v.reference)}
                                className="rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-red-300 hover:text-red-700"
                                title="Hide from normal history; preserve audit and financial records"
                              >
                                Delete history
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PRICING */}
          {tab === 'pricing' && (
            <div className="space-y-8">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                Enable or disable each verification service independently. Turning off one service does not turn off other NIN or BVN services.
              </div>
              {[
                { title: 'NIN Services', category: 'NIN' },
                { title: 'BVN Services', category: 'BVN' },
                { title: 'Other Verification Services', category: 'OTHER' },
              ].map((group) => {
                const groupServices = services.filter((svc) =>
                  group.category === 'OTHER'
                    ? !['NIN', 'BVN'].includes((svc.category || '').toUpperCase())
                    : (svc.category || '').toUpperCase() === group.category
                );
                if (!groupServices.length) return null;
                return (
                  <section key={group.category} className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="font-display text-lg font-bold text-[#083D1F]">{group.title}</h2>
                      <span className="text-xs text-slate-500">{groupServices.filter((svc) => svc.isEnabled).length} of {groupServices.length} enabled</span>
                    </div>
                    <div className="space-y-3">
                      {groupServices.map((svc) => (
                        <ServicePriceEditor
                          key={svc.id}
                          service={svc}
                          onSave={handleUpdateService}
                          onOpenNinModPricing={
                            svc.code === 'nin_modification' && hasPermission('verifications:read')
                              ? () => {
                                  setNinModInitialSubTab('pricing');
                                  navigateTab('nin-mods');
                                }
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {/* API MANAGEMENT: Identity Provider API + Paystack Payments */}
          {tab === 'api' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={handleSaveApiConfig} className="lg:col-span-8 space-y-6">
                {apiConfig && apiConfig.configuredEnvironment !== 'mock' && !apiConfig.hasApiKey && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-950 space-y-1">
                    <p className="font-bold text-amber-950">{apiConfig.providerName || 'Provider'} API Key Missing in {apiConfig.configuredEnvironment.toUpperCase()} Mode</p>
                    <p>
                      No active provider API key is currently stored. Live submissions will not reach the provider until you paste and save its key below.
                    </p>
                  </div>
                )}

                {apiConfig && (apiConfig.paystackKeyNeedsResave || apiConfig.apiKeyNeedsResave || apiConfig.encryptionKeyConfigured === false) && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-900 space-y-1.5">
                    <p className="font-bold text-red-950">Action Required: Keep API &amp; Paystack Keys Permanent Across Restarts</p>
                    {apiConfig.encryptionKeyConfigured === false && (
                      <p>
                        <span className="font-mono font-semibold">ENCRYPTION_KEY</span> is missing on your <strong>backend server</strong> (set it in <strong>Google AI Studio → Settings → Secrets</strong>, or your server&apos;s environment variables). Without it, encrypted Hubbu and Paystack keys saved here reset on every server restart.
                      </p>
                    )}
                    {(apiConfig.paystackKeyNeedsResave || apiConfig.apiKeyNeedsResave) && (
                      <p>
                        After setting a permanent 64-character hex <span className="font-mono font-semibold">ENCRYPTION_KEY</span> on the backend and restarting, re-paste{' '}
                        {apiConfig.paystackKeyNeedsResave ? <strong>your Paystack Secret Key</strong> : null}
                        {apiConfig.paystackKeyNeedsResave && apiConfig.apiKeyNeedsResave ? ' and ' : null}
                        {apiConfig.apiKeyNeedsResave ? <strong>your {apiConfig.providerName || 'provider'} API Key</strong> : null} below and click Save (or set <span className="font-mono font-semibold">PAYSTACK_SECRET_KEY</span> / <span className="font-mono font-semibold">API_SECRET_KEY</span> in backend Secrets).
                      </p>
                    )}
                  </div>
                )}

                {/* 1. Hubbu Verification API */}
                <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
                  <div className="pb-3 border-b border-slate-200">
                    <h2 className="font-display text-lg font-bold text-[#083D1F]">1. Identity Verification Provider</h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Configure the provider used by the existing NIN, BVN, Personalisation and IPE services. API keys are encrypted with AES-256-GCM and never shown again after saving.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Provider</label>
                      <select value={apiForm.providerName} onChange={(e) => {
                        const providerName = e.target.value;
                        const isZainverify = providerName.toLowerCase() === 'zainverify';
                        setApiForm((p) => ({
                          ...p,
                          providerName,
                          baseUrl: isZainverify ? 'https://zainverify.com.ng' : 'https://hubbu.com.ng',
                          environment: isZainverify && p.environment === 'sandbox' ? 'mock' : p.environment,
                          endpointMappings: { ...(isZainverify ? ZAINVERIFY_DOCUMENTED_MAPPINGS : HUBBU_DOCUMENTED_MAPPINGS) },
                          authHeaderType: 'bearer',
                          authHeaderName: 'Authorization',
                        }));
                        setRouteProbeResults({});
                        setProbeMessage(null);
                      }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800">
                        <option value="Hubbu">Hubbu</option>
                        <option value="Zainverify">Zainverify</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Environment</label>
                      <select value={apiForm.environment} onChange={(e) => setApiForm((p) => ({ ...p, environment: e.target.value as 'mock' | 'sandbox' | 'live' }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                        <option value="mock">Mock Testing Mode</option>
                        <option value="sandbox" disabled={apiForm.providerName.trim().toLowerCase() === 'zainverify'}>Sandbox (Hubbu only)</option>
                        <option value="live">Live Production</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">{apiForm.providerName} API Base URL (HTTPS only)</label>
                    <input type="url" placeholder={apiForm.providerName.toLowerCase() === 'zainverify' ? 'https://zainverify.com.ng' : 'https://hubbu.com.ng'} value={apiForm.baseUrl} onChange={(e) => setApiForm((p) => ({ ...p, baseUrl: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {apiForm.providerName} API Key
                      {apiConfig && apiForm.providerName.trim().toLowerCase() === (apiConfig.providerName || '').trim().toLowerCase() ? (
                        <> (Stored: <span className="font-mono">{apiConfig.apiKeyMasked || 'Not configured'}</span>)</>
                      ) : (
                        <> (a previously saved key for this provider is retained; otherwise enter its key)</>
                      )}
                    </label>
                    <input type="password" placeholder={`Paste your ${apiForm.providerName} API key (leave blank to keep saved key)`} value={apiForm.apiSecretKey} onChange={(e) => setApiForm((p) => ({ ...p, apiSecretKey: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Authentication Header Format</label>
                      <select
                        value={apiForm.authHeaderType}
                        onChange={(e) =>
                          setApiForm((p) => ({
                            ...p,
                            authHeaderType: e.target.value as 'bearer' | 'x-api-key' | 'api-key' | 'custom',
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                      >
                        <option value="bearer">Authorization: Bearer &lt;key&gt;</option>
                        <option value="x-api-key">X-API-KEY: &lt;key&gt;</option>
                        <option value="api-key">api-key: &lt;key&gt;</option>
                        <option value="custom">Custom Header Name</option>
                      </select>
                    </div>
                    {apiForm.authHeaderType === 'custom' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Custom Header Name</label>
                        <input
                          type="text"
                          placeholder="e.g. X-Hubbu-Key"
                          value={apiForm.authHeaderName}
                          onChange={(e) => setApiForm((p) => ({ ...p, authHeaderName: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="max-w-xl">
                        <h3 className="font-display text-sm font-semibold text-[#083D1F]">Hubbu Service Routing Paths</h3>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Use paths and methods from Hubbu&apos;s OpenAPI document. Use the base URL <span className="font-mono">https://hubbu.com.ng</span> and include <span className="font-mono">/api/v1</span> in every documented endpoint path. Unlisted services must stay unmapped until Hubbu documents them.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleApplyDocumentedHubbuMappings}
                        className="px-3.5 py-2 rounded-lg border border-amber-500 text-xs font-semibold text-amber-900 hover:bg-amber-50 whitespace-nowrap"
                      >
                        Load Documented Mappings
                      </button>
                      {apiForm.providerName.trim().toLowerCase() === 'zainverify' && (
                        <button
                          type="button"
                          disabled={loadingZainverifyCatalog || apiForm.environment !== 'live'}
                          onClick={() => void handleSyncZainverifyCatalog()}
                          className="px-3.5 py-2 rounded-lg border border-[#0D5C2F] text-xs font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] disabled:opacity-60 whitespace-nowrap"
                        >
                          {loadingZainverifyCatalog ? 'Loading Services…' : 'Sync Lookup Services'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={probingRoutes}
                        onClick={() => void handleProbeRoutes()}
                        className="px-3.5 py-2 rounded-lg border border-[#0D5C2F] text-xs font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] disabled:opacity-60 whitespace-nowrap"
                      >
                        {probingRoutes ? 'Checking Paths…' : 'Check Mapped Paths'}
                      </button>
                      </div>
                    </div>
                    {zainverifyCatalog.length > 0 && apiForm.providerName.trim().toLowerCase() === 'zainverify' && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#083D1F]">Zainverify lookup catalogue ({zainverifyCatalog.length})</p>
                          <span className="text-[10px] text-slate-500">Imported services remain disabled</span>
                        </div>
                        <div className="max-h-64 overflow-y-auto divide-y divide-slate-200">
                          {zainverifyCatalog.map((item) => (
                            <div key={item.service} className="py-2 flex items-start justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800">{item.label}</p>
                                <p className="text-[10px] text-slate-500">{item.category} · {item.service} · {item.fields.length} input fields</p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-mono font-semibold">₦{item.price.toFixed(2)}</p>
                                <p className={item.available ? 'text-emerald-700' : 'text-red-700'}>{item.available ? 'Provider available' : 'Provider unavailable'}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-600">Open Service Pricing to set your customer price and enable each service when ready. Existing prices and enablement settings are preserved on future syncs.</p>
                      </div>
                    )}
                    {probeMessage && (
                      <div
                        className={`rounded-lg border px-3 py-2 text-xs ${
                          probeMessage.kind === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : probeMessage.kind === 'warning'
                              ? 'bg-amber-50 border-amber-200 text-amber-950'
                              : 'bg-red-50 border-red-200 text-red-900'
                        }`}
                      >
                        {probeMessage.text}
                      </div>
                    )}
                    <div className="space-y-2.5">
                      {MAPPABLE_OPERATIONS.map((op) => {
                        const current = apiForm.endpointMappings[op.key] || { path: '', method: op.key === 'hubbu.balance' || op.key === 'slips.download' ? 'GET' as const : 'POST' as const };
                        const isMapped = Boolean(current.path?.trim().startsWith('/'));
                        const probe = routeProbeResults[op.key];
                        return (
                          <div key={op.key} className="space-y-1">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                              <div className="sm:col-span-4 min-w-0">
                                <p className="text-xs font-medium text-slate-900 truncate flex items-center gap-1.5">
                                  <span
                                    className={`inline-block h-2 w-2 rounded-full shrink-0 ${
                                      probe?.state === 'not_found' || probe?.state === 'error'
                                        ? 'bg-red-500'
                                        : probe?.state === 'reachable' || isMapped
                                          ? 'bg-emerald-600'
                                          : 'bg-amber-400'
                                    }`}
                                  />
                                  <span className="truncate">{op.label}</span>
                                </p>
                                <p className="font-mono text-[11px] text-slate-500 pl-3.5 flex flex-wrap items-center gap-1.5">
                                  <span>{op.key}</span>
                                  {probe ? (
                                    <span
                                      className={`font-sans font-semibold text-[10px] ${
                                        probe.state === 'reachable'
                                          ? 'text-emerald-700'
                                          : probe.state === 'not_found'
                                            ? 'text-red-700'
                                            : 'text-amber-700'
                                      }`}
                                    >
                                      · {probe.state === 'reachable' ? 'Reachable' : probe.state === 'not_found' ? '404 Not Found' : 'Error'}
                                    </span>
                                  ) : !isMapped ? (
                                    <span>· unmapped</span>
                                  ) : null}
                                </p>
                              </div>
                              <div className="sm:col-span-2">
                                <select
                                  aria-label={`${op.label} HTTP method`}
                                  value={current.method || 'POST'}
                                  onChange={(e) =>
                                    setApiForm((p) => ({
                                      ...p,
                                      endpointMappings: {
                                        ...p.endpointMappings,
                                        [op.key]: {
                                          ...current,
                                          method: e.target.value === 'GET' ? 'GET' : 'POST',
                                        },
                                      },
                                    }))
                                  }
                                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs bg-white"
                                >
                                  <option value="POST">POST</option>
                                  <option value="GET">GET</option>
                                </select>
                              </div>
                              <div className="sm:col-span-6">
                                <input
                                  type="text"
                                  aria-label={`${op.label} endpoint path`}
                                  placeholder={op.hint}
                                  value={current.path || ''}
                                  onChange={(e) =>
                                    setApiForm((p) => ({
                                      ...p,
                                      endpointMappings: {
                                        ...p.endpointMappings,
                                        [op.key]: {
                                          ...current,
                                          method: current.method || 'POST',
                                          path: e.target.value,
                                        },
                                      },
                                    }))
                                  }
                                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                                />
                              </div>
                            </div>
                            {probe && (
                              <p
                                className={`text-[11px] pl-3.5 ${
                                  probe.state === 'reachable'
                                    ? 'text-emerald-700'
                                    : probe.state === 'not_found'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {probe.note}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Request Timeout (ms)</label>
                      <input type="number" min={3000} max={30000} value={apiForm.timeoutMs} onChange={(e) => setApiForm((p) => ({ ...p, timeoutMs: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Safe Retries</label>
                      <input type="number" min={0} max={2} value={apiForm.maxRetries} onChange={(e) => setApiForm((p) => ({ ...p, maxRetries: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" checked={apiForm.isEnabled} onChange={(e) => setApiForm((p) => ({ ...p, isEnabled: e.target.checked }))} />
                    Enable Hubbu verification services for customers
                  </label>
                </div>

                {/* 2. Paystack Payments */}
                <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
                  <div className="pb-3 border-b border-slate-200">
                    <h2 className="font-display text-lg font-bold text-[#083D1F]">2. Paystack Wallet Payments</h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Paystack is the sole payment gateway for funding customer NGN wallets. Paste your Paystack Secret Key (<span className="font-mono">sk_test_...</span> or <span className="font-mono">sk_live_...</span>) to enable real checkout and automatic HMAC-SHA512 webhook verification.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Paystack Secret Key (Stored: <span className="font-mono">{apiConfig?.paystackKeyMasked || 'Not configured'}</span>)
                    </label>
                    <input
                      type="password"
                      placeholder="sk_live_... or sk_test_... (leave blank to keep saved key)"
                      value={apiForm.paystackSecretKey}
                      onChange={(e) => setApiForm((p) => ({ ...p, paystackSecretKey: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Paystack Webhook URL (Paste in Paystack Dashboard)</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={apiConfig?.paystackWebhookUrl || `${window.location.origin}/api/webhooks/payments`}
                        className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const url = apiConfig?.paystackWebhookUrl || `${window.location.origin}/api/webhooks/payments`;
                          navigator.clipboard?.writeText(url);
                          setFeedback({ kind: 'success', text: 'Paystack webhook URL copied.' });
                        }}
                        className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Copy URL
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-xs font-semibold text-white">
                    Save Hubbu &amp; Paystack Settings
                  </button>
                  <button type="button" onClick={handleRunHealthCheck} className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50">
                    Run Health Check
                  </button>
                </div>
              </form>

              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-[#083D1F]">Hubbu Connection</h3>
                    <button
                      type="button"
                      disabled={checkingBalance}
                      onClick={loadHubbuBalance}
                      className="px-2.5 py-1 rounded-md border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      {checkingBalance ? 'Checking…' : 'Check Balance'}
                    </button>
                  </div>
                  <p className="font-mono font-semibold text-slate-900">{apiConfig?.lastHealthStatus || 'mock_mode'}</p>
                  {hubbuBalance && (
                    <div
                      className={`rounded-lg p-3 border text-xs ${
                        !hubbuBalance.ok
                          ? 'bg-red-50 border-red-200 text-red-900'
                          : hubbuBalance.balance !== null && hubbuBalance.balance < 200
                            ? 'bg-amber-50 border-amber-200 text-amber-950'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      <p className="font-semibold">
                        Live Hubbu Wallet:{' '}
                        <span className="font-mono">
                          {hubbuBalance.balance !== null
                            ? `${hubbuBalance.currency} ${hubbuBalance.balance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`
                            : hubbuBalance.ok
                              ? `Connected (HTTP ${hubbuBalance.httpStatus})`
                              : 'Unavailable'}
                        </span>
                      </p>
                      <p className="mt-1 leading-snug opacity-90">{hubbuBalance.message}</p>
                    </div>
                  )}
                  <p className="text-slate-600 leading-relaxed">{apiConfig?.lastHealthMessage}</p>
                  <p className="pt-2 border-t border-slate-100 text-slate-500">
                    Mapped Hubbu paths: <span className="font-mono font-semibold text-slate-900">{Object.values(apiConfig?.endpointMappings || {}).filter((m) => m?.path?.trim()).length} / {MAPPABLE_OPERATIONS.length}</span>
                  </p>
                  <p className="text-slate-500">
                    Total API logs: <span className="font-mono font-semibold">{apiStats.totalCalls}</span> · Errors: <span className="font-mono font-semibold text-red-700">{apiStats.errorCalls}</span>
                  </p>
                </div>

                <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-2 text-xs">
                  <h3 className="font-display text-sm font-semibold text-[#083D1F]">Paystack Status</h3>
                  <p className="font-mono font-semibold text-slate-900">
                    {apiConfig?.paystackMode === 'live_configured'
                      ? 'Configured (Live Checkout)'
                      : apiConfig?.hasPaystackKey
                        ? 'Test Mode (sk_test_ Key — Live Key Needed)'
                        : 'Sandbox Mode (Key Needed)'}
                  </p>
                  <p className="text-slate-600 leading-relaxed">
                    {apiConfig?.paystackMode === 'live_configured'
                      ? 'Customer deposits initialize real Paystack Checkout sessions and verify both via webhook and server-side API check.'
                      : apiConfig?.hasPaystackKey
                        ? 'A Paystack test key is currently saved. Replace it with a live secret key (sk_live_...) in API Management or your backend secrets (PAYSTACK_SECRET_KEY) to enable real NGN wallet funding.'
                        : 'Enter your live Paystack Secret Key (sk_live_...) in API Management or set PAYSTACK_SECRET_KEY in your backend secrets to enable real NGN wallet funding.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* FINANCE */}
          {tab === 'finance' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-base font-semibold text-[#083D1F]">Financial Ledger &amp; Refunds</h2>
                <button type="button" onClick={handleExportCsv} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#083D1F] text-white text-xs font-semibold hover:bg-[#0D5C2F]">
                  <Download className="w-3.5 h-3.5" />
                  Export CSV Report
                </button>
              </div>

              <form onSubmit={handleRefund} className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row gap-3 items-end">
                <div className="flex-1 w-full">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Verification Reference</label>
                  <input type="text" required placeholder="NT-VER-..." value={refundForm.verificationReference} onChange={(e) => setRefundForm((p) => ({ ...p, verificationReference: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                </div>
                <div className="flex-1 w-full">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Refund Reason</label>
                  <input type="text" required placeholder="e.g. Provider outage adjustment" value={refundForm.reason} onChange={(e) => setRefundForm((p) => ({ ...p, reason: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <button type="submit" className="px-5 py-2 rounded-lg bg-[#059669] text-white text-xs font-semibold whitespace-nowrap">
                  Issue Refund
                </button>
              </form>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
                  <div className="px-5 py-3.5 border-b border-slate-200 font-display text-sm font-semibold">Wallet Transactions</div>
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100">
                      {financeTx.map((tx) => (
                        <tr key={tx.reference}>
                          <td className="py-2.5 px-4">
                            <p className="font-medium text-slate-900">{tx.customerEmail}</p>
                            <p className="font-mono text-[11px] text-slate-500">{tx.reference} · {tx.category}</p>
                            <details className="mt-1 text-[11px] text-slate-500">
                              <summary className="cursor-pointer font-semibold text-[#0D5C2F]">View details</summary>
                              <p className="mt-1 break-words">{tx.description}</p>
                              <p>Type: {tx.type} · Status: {tx.status}</p>
                              <p>Created: {formatDateTime(tx.createdAt)}</p>
                              <p>Amount: {formatNaira(tx.amountKobo)}</p>
                            </details>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <p className={`font-mono font-semibold tabular-nums whitespace-nowrap ${tx.type === 'debit' ? 'text-slate-900' : 'text-emerald-700'}`}>
                              {tx.type === 'debit' ? '−' : '+'}{formatNaira(tx.amountKobo)}
                            </p>
                            <button type="button" onClick={() => void handleArchiveHistory('wallet_transaction', tx.reference)} className="mt-1 text-[11px] font-semibold text-red-700 hover:underline">Delete history</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
                  <div className="px-5 py-3.5 border-b border-slate-200 font-display text-sm font-semibold">Payment Deposits</div>
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100">
                      {financePayments.map((p) => (
                        <tr key={p.reference}>
                          <td className="py-2.5 px-4">
                            <p className="font-medium text-slate-900">{p.customerEmail}</p>
                            <p className="font-mono text-[11px] text-slate-500">{p.reference} · {p.gateway}</p>
                            <details className="mt-1 text-[11px] text-slate-500">
                              <summary className="cursor-pointer font-semibold text-[#0D5C2F]">View details</summary>
                              <p className="mt-1">Currency: {p.currency} · Gateway verified: {p.webhookVerified ? 'Yes' : 'No'}</p>
                              <p>Status: {p.status} · Created: {formatDateTime(p.createdAt)}</p>
                              <p>Verified at: {p.verifiedAt ? formatDateTime(p.verifiedAt) : 'Not verified'}</p>
                              <p>Amount: {formatNaira(p.amountKobo)}</p>
                            </details>
                          </td>
                          <td className="py-2.5 px-4"><StatusText status={p.status} /></td>
                          <td className="py-2.5 px-4 text-right">
                            <p className="font-mono font-semibold tabular-nums">{formatNaira(p.amountKobo)}</p>
                            <button type="button" onClick={() => void handleArchiveHistory('payment_transaction', p.reference)} className="mt-1 text-[11px] font-semibold text-red-700 hover:underline">Delete history</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* AUDIT & API LOGS */}
          {tab === 'logs' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 font-display text-sm font-semibold">Audit Trail</div>
                <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto text-xs">
                  {auditLogs.map((l) => (
                    <div key={l.id} className="px-4 py-3">
                      <div className="flex justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">{l.action}</span>
                        <span className="text-slate-400">{formatDateTime(l.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-slate-500">{l.actorRole} · {l.resourceType} {l.resourceId}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 font-display text-sm font-semibold">Redacted API Request Logs</div>
                <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto text-xs">
                  {apiLogs.map((l) => (
                    <div key={l.id} className="px-4 py-3">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">{l.httpMethod} {l.endpointPath}</span>
                        <span className={`font-mono ${l.httpStatus === null || l.errorCode ? 'text-red-700' : 'text-slate-500'}`}>{l.httpStatus ?? 'ERR'} · {l.durationMs}ms</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500">
                        <span>{formatDateTime(l.createdAt)}</span>
                        <span>Environment: {l.environment}</span>
                        {l.errorCode && <span className="font-mono font-semibold text-red-700">Error: {l.errorCode}</span>}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-500 break-all">{l.responseRedacted}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
        {verificationPdfPreview && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Verification PDF preview">
            <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#083D1F]">{verificationPdfPreview.source === 'official' ? 'Official Hubbu PDF Preview' : 'Verify Plus Result Summary Preview'}</h2>
                  <p className="mt-1 break-all font-mono text-[11px] text-slate-500">{verificationPdfPreview.reference}</p>
                </div>
                <button type="button" onClick={() => setVerificationPdfPreview(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Close</button>
              </div>
              {verificationPdfPreview.note && (
                <p className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">{verificationPdfPreview.note}</p>
              )}
              <iframe title="Verification PDF document" src={verificationPdfPreview.url} className="min-h-[65vh] flex-1 bg-slate-100" />
            </div>
          </div>
        )}
        {selectedVerificationDetail && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Verification details">
            <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
              <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[#083D1F]">Verification Details</h2>
                  <p className="mt-1 break-all font-mono text-xs text-slate-500">{String(selectedVerificationDetail.verification.reference || '')}</p>
                </div>
                <button type="button" onClick={() => setSelectedVerificationDetail(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Close</button>
              </div>
              <div className="space-y-4 p-5 text-sm">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {Object.entries(selectedVerificationDetail.verification).map(([key, value]) => (
                    <div key={key} className="rounded-lg border border-slate-200 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{key.replace(/([A-Z])/g, ' $1')}</p>
                      <p className="mt-1 break-words text-xs text-slate-900">{value === null || value === undefined || value === '' ? '—' : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="font-semibold text-[#083D1F]">Authorized result data</h3>
                  {selectedVerificationDetail.result ? (
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {Object.entries(selectedVerificationDetail.result).map(([key, value]) => (
                        <div key={key} className="rounded-md bg-slate-50 p-2">
                          <p className="text-[10px] font-semibold uppercase text-slate-500">{key.replace(/([A-Z])/g, ' $1')}</p>
                          <p className="mt-1 break-words text-xs text-slate-800">{value === null || value === undefined || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value)}</p>
                        </div>
                      ))}
                    </div>
                  ) : <p className="mt-2 text-xs text-slate-500">No decryptable result data is available for this request.</p>}
                </div>
                {selectedVerificationDetail.verification.status === 'succeeded' && (
                  <button type="button" onClick={() => void handleDownloadVerificationPdf(String(selectedVerificationDetail.verification.reference || ''))} className="rounded-lg bg-[#083D1F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0D5C2F]">Download official PDF</button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const DEFAULT_NIN_VALIDATION_PRICES_NAIRA: Record<string, number> = {
  'No Record Found': 950,
  'SIM Validation': 950,
  'vNIN Validation': 1200,
  'Update Records Validation': 950,
  'Bank Validation': 950,
  'Modification Validation': 950,
  'Photographic Error': 950,
};

const ServicePriceEditor: React.FC<{
  service: VerificationServiceItem;
  onSave: (svc: VerificationServiceItem, patch: { baseCostNaira?: number; priceNaira?: number; isEnabled?: boolean; validationPricesNaira?: Record<string, number> }) => Promise<boolean>;
  onOpenNinModPricing?: () => void;
}> = ({ service, onSave, onOpenNinModPricing }) => {
  const [baseCost, setBaseCost] = useState(String((service.baseCostKobo || 0) / 100));
  const [price, setPrice] = useState(String(service.priceKobo / 100));
  const [enabled, setEnabled] = useState(service.isEnabled);
  const [savingToggle, setSavingToggle] = useState(false);
  const [validationPrices, setValidationPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).map(([key, fallback]) => [key, String((service.validationPricesJson?.[key] ?? fallback * 100) / 100)])),
  );
  const [savingValidationPrices, setSavingValidationPrices] = useState(false);

  useEffect(() => {
    setBaseCost(String((service.baseCostKobo || 0) / 100));
    setPrice(String(service.priceKobo / 100));
    setEnabled(service.isEnabled);
    setValidationPrices(Object.fromEntries(Object.entries(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).map(([key, fallback]) => [key, String((service.validationPricesJson?.[key] ?? fallback * 100) / 100)])));
  }, [service.id, service.baseCostKobo, service.priceKobo, service.isEnabled, service.validationPricesJson]);

  const margin = Number(baseCost) > 0 ? Math.round(((Number(price) - Number(baseCost)) / Number(baseCost)) * 100) : 0;

  const toggleService = async () => {
    if (savingToggle) return;
    setSavingToggle(true);
    const nextEnabled = !enabled;
    const success = await onSave(service, { isEnabled: nextEnabled });
    if (success) setEnabled(nextEnabled);
    setSavingToggle(false);
  };

  return (
    <div className={`rounded-xl bg-white border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${enabled ? 'border-slate-200' : 'border-red-200 bg-red-50/40'}`}>
      <div className="max-w-md">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-slate-500">{service.category} · <span className="font-mono">{service.code}</span></p>
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
            {enabled ? 'ENABLED' : 'DISABLED'}
          </span>
        </div>
        <h3 className="font-display text-base font-semibold text-[#083D1F]">{service.name}</h3>
        <p className="mt-1 text-xs text-slate-600">{service.description}</p>
        {service.code === 'nin_validation' && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-xs font-bold text-[#083D1F]">NIN Validation option prices (₦)</p>
            <p className="mt-1 text-[11px] leading-5 text-slate-600">These seven option prices are the amounts shown to customers and charged from their wallets. Set them here; the general service price field does not apply to these options.</p>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.keys(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).map((option) => (
                <label key={option} className="text-[11px] text-slate-600">
                  <span className="mb-1 block">{option}</span>
                  <input type="number" min={0} step={1} value={validationPrices[option] ?? ''} onChange={(e) => setValidationPrices((current) => ({ ...current, [option]: e.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs" />
                </label>
              ))}
            </div>
            <button type="button" disabled={savingValidationPrices} onClick={async () => {
              const invalid = Object.keys(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).some((key) => validationPrices[key] === undefined || validationPrices[key].trim() === '' || !Number.isFinite(Number(validationPrices[key])) || Number(validationPrices[key]) < 0 || Number(validationPrices[key]) > 500000);
              if (invalid) return;
              setSavingValidationPrices(true);
              await onSave(service, { validationPricesNaira: Object.fromEntries(Object.keys(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).map((key) => [key, Number(validationPrices[key])])) });
              setSavingValidationPrices(false);
            }} className="mt-3 rounded-lg bg-[#083D1F] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {savingValidationPrices ? 'Saving option prices…' : 'Save NIN Validation Prices'}
            </button>
          </div>
        )}
        {service.code === 'nin_modification' && onOpenNinModPricing && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] leading-5 text-slate-700">
              Edit prices for all 24 NIN modification types (Name, DOB, Phone, Address, Gender, 6–35 yrs DOB Gaps, Attestation Form, Delink Issue, Self-Service Unlinking &amp; Affidavit fee).
            </p>
            <button
              type="button"
              onClick={onOpenNinModPricing}
              className="rounded-lg bg-[#083D1F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D5C2F] shrink-0"
            >
              Edit All Modification Prices
            </button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Provider Cost (₦)</label>
          <input type="number" min={0} step={10} value={baseCost} onChange={(e) => setBaseCost(e.target.value)} className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs" />
        </div>
        {service.code !== 'nin_validation' && service.code !== 'nin_modification' && (
          <>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Customer Price (₦)</label>
              <input type="number" min={0} step={10} value={price} onChange={(e) => setPrice(e.target.value)} className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs" />
            </div>
            <div className="pb-1.5 text-xs font-mono text-slate-600 w-20">{margin}% margin</div>
          </>
        )}
        <button
          type="button"
          onClick={toggleService}
          disabled={savingToggle}
          aria-label={`${enabled ? 'Disable' : 'Enable'} ${service.name} only`}
          className={`min-w-32 rounded-lg px-4 py-2 text-xs font-bold text-white disabled:opacity-60 ${enabled ? 'bg-red-700 hover:bg-red-800' : 'bg-emerald-700 hover:bg-emerald-800'}`}
        >
          {savingToggle ? 'Updating…' : enabled ? 'Disable this service' : 'Enable this service'}
        </button>
        <button
          type="button"
          onClick={() => onSave(service, { baseCostNaira: Number(baseCost), ...(service.code === 'nin_validation' || service.code === 'nin_modification' ? {} : { priceNaira: Number(price) }) })}
          className="px-4 py-2 rounded-lg bg-[#083D1F] text-white text-xs font-semibold hover:bg-[#0D5C2F]"
        >
          {service.code === 'nin_validation' || service.code === 'nin_modification' ? 'Save provider cost' : 'Save pricing'}
        </button>
      </div>
    </div>
  );
};
