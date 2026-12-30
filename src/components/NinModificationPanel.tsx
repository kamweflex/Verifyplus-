import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Fingerprint,
  Loader2,
  SearchCheck,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  apiRequest,
  downloadAuthenticatedFile,
  formatDateTime,
  formatNaira,
  generateIdempotencyKey,
} from '../lib/api.ts';
import { showToast } from '../lib/buttonActivity.ts';
import {
  ALLOWED_DOC_ACCEPT,
  MAX_NIN_MOD_FILE_BYTES,
  NIN_MOD_ATTESTATION_OPTION,
  NIN_MOD_DELINK_OPTIONS,
  NIN_MOD_DOB_GAP_OPTIONS,
  NIN_MOD_STANDARD_OPTIONS,
  NIN_MOD_UNLINK_OPTIONS,
  findNinModOption,
  formatDobWithMonthInWords,
  formatNinModPrice,
  type NinModMode,
  type NinModRecordDetail,
  type NinModRecordSummary,
} from '../lib/ninModification.ts';
import { StatusText } from './StatusText.tsx';

interface NinModificationPanelProps {
  initialMode?: NinModMode;
  walletBalanceKobo: number;
  hasTransactionPin: boolean;
  ninVerifyPriceKobo: number;
  initialPricesKobo?: Record<string, number>;
  onRefreshWallet: () => Promise<void>;
  onGoToWallet: () => void;
  onGoToAccountPin: () => void;
  onGoToNinValidation: () => void;
  onBack: () => void;
}

interface PendingUploadFile {
  fieldLabel: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function prettyFieldLabel(key: string): string {
  const map: Record<string, string> = {
    newDob: 'New Date of Birth',
    email: 'Email Address',
    newSurname: 'New Surname',
    newFirstName: 'New First Name',
    newMiddleName: 'New Middle Name',
    newPhone: 'New Phone Number',
    newAddress: 'New Address',
    newState: 'New State',
    newLga: 'New LGA',
    newTown: 'New Town',
    newCity: 'New City',
    newPostalCode: 'New Postal Code',
    newGender: 'New Gender',
    fullName: 'Full Name',
    wrongDob: 'Wrong DOB',
    correctDob: 'Correct DOB',
    lga: 'LGA',
    placeOfBirth: 'Place of Birth / Village',
    motherFullName: "Mother's Full Name",
    fatherFullName: "Father's Full Name",
    firstName: 'Firstname',
    middleName: 'Middlename',
    surname: 'Surname',
    stateOfOrigin: 'State of Origin',
    lgaOfOrigin: 'LGA of Origin',
    townOfOrigin: 'Town of Origin',
    stateOfBirth: 'State of Birth',
    lgaOfBirth: 'LGA of Birth',
    stateOfResidence: 'State of Residence',
    lgaOfResidence: 'LGA of Residence',
    townOfResidence: 'Town of Residence',
    residenceAddress: 'Residence Address',
    workAddress: 'Work Address',
    maritalStatus: 'Marital Status',
    educationLevel: 'Highest Level of Education',
    occupation: 'Occupation',
    religion: 'Religion',
    fatherSurname: "Father's Surname",
    fatherFirstName: "Father's First Name",
    fatherStateOfOrigin: "Father's State of Origin",
    fatherLgaOfOrigin: "Father's LGA of Origin",
    fatherTownOfOrigin: "Father's Town of Origin",
    motherSurname: "Mother's Surname",
    motherFirstName: "Mother's First Name",
    motherMaidenName: "Mother's Maiden Name",
    motherStateOfOrigin: "Mother's State of Origin",
    motherLgaOfOrigin: "Mother's LGA of Origin",
    motherTownOfOrigin: "Mother's Town of Origin",
  };
  return map[key] || key;
}

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D5C2F] focus:outline-none focus:ring-2 focus:ring-[#0D5C2F]/15';

function extractPricesMap(payload: unknown): {
  pricesKobo: Record<string, number>;
  affidavitFeeKobo: number | null;
} {
  if (!payload || typeof payload !== 'object') {
    return { pricesKobo: {}, affidavitFeeKobo: null };
  }
  const root = payload as Record<string, unknown>;
  const nested =
    (root['data'] && typeof root['data'] === 'object' ? (root['data'] as Record<string, unknown>) : null) ||
    (root['pricing'] && typeof root['pricing'] === 'object' ? (root['pricing'] as Record<string, unknown>) : null) ||
    (root['catalog'] && typeof root['catalog'] === 'object' ? (root['catalog'] as Record<string, unknown>) : null);
  const source = nested || root;
  const rawMap =
    (source['pricesKobo'] && typeof source['pricesKobo'] === 'object' ? source['pricesKobo'] : null) ||
    (root['pricesKobo'] && typeof root['pricesKobo'] === 'object' ? root['pricesKobo'] : null) ||
    (source['prices'] && typeof source['prices'] === 'object' ? source['prices'] : null);

  const normalized: Record<string, number> = {};
  if (rawMap && !Array.isArray(rawMap)) {
    for (const [k, v] of Object.entries(rawMap as Record<string, unknown>)) {
      const num = typeof v === 'string' ? Number(v.trim()) : Number(v);
      if (Number.isFinite(num) && num > 0) {
        normalized[k] = Math.round(num);
      }
    }
  }

  const rawFee = source['affidavitAssistanceFeeKobo'] ?? root['affidavitAssistanceFeeKobo'];
  const parsedFee = rawFee !== undefined && rawFee !== null ? Number(rawFee) : Number.NaN;
  const affidavitFeeKobo = Number.isFinite(parsedFee) && parsedFee >= 0 ? Math.round(parsedFee) : null;

  return { pricesKobo: normalized, affidavitFeeKobo };
}

export const NinModificationPanel: React.FC<NinModificationPanelProps> = ({
  initialMode = 'standard',
  walletBalanceKobo,
  hasTransactionPin,
  ninVerifyPriceKobo,
  initialPricesKobo,
  onRefreshWallet,
  onGoToWallet,
  onGoToAccountPin,
  onGoToNinValidation,
  onBack,
}) => {
  const [mode, setMode] = useState<NinModMode>(initialMode);
  const seedPrices = useMemo(() => {
    const out: Record<string, number> = {};
    if (initialPricesKobo) {
      for (const [k, v] of Object.entries(initialPricesKobo)) {
        const num = Number(v);
        if (Number.isFinite(num) && num > 0) out[k] = Math.round(num);
      }
    }
    return out;
  }, [initialPricesKobo]);
  const [pricesKobo, setPricesKobo] = useState<Record<string, number>>(seedPrices);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [affidavitFeeKobo, setAffidavitFeeKobo] = useState<number>(0);
  const catalogLoaded = catalogStatus === 'ready';
  const catalogRetryRef = useRef(false);

  const [standardKey, setStandardKey] = useState<string>('dob');
  const [dobGapKey, setDobGapKey] = useState<string>('dob_gap_6_9');
  const [delinkKey, setDelinkKey] = useState<string>('delink_dob');
  const [unlinkKey, setUnlinkKey] = useState<string>('delink_email');
  const [nin, setNin] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [agreeSelfService, setAgreeSelfService] = useState(false);
  const [requestAffidavitAssistance, setRequestAffidavitAssistance] = useState(false);
  const [uploadFile, setUploadFile] = useState<PendingUploadFile | null>(null);
  const [transactionPin, setTransactionPin] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [records, setRecords] = useState<NinModRecordSummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [previewRecord, setPreviewRecord] = useState<NinModRecordDetail | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Optional NIN pre-check (uses existing live NIN Verification endpoint & exact price)
  const [showNinCheckPrompt, setShowNinCheckPrompt] = useState(false);
  const [ninCheckPin, setNinCheckPin] = useState('');
  const [verifyingNin, setVerifyingNin] = useState(false);
  const [noRecordCount, setNoRecordCount] = useState(0);
  const [ninCheckState, setNinCheckState] = useState<
    | { kind: 'idle' }
    | { kind: 'valid'; nin: string; fullName: string; dateOfBirth: string; reference: string }
    | { kind: 'no_record'; nin: string; message: string; attempt: number }
    | { kind: 'error'; nin: string; message: string }
  >({ kind: 'idle' });

  const loadCatalog = useCallback(async (isRetry = false) => {
    if (!isRetry) {
      setCatalogStatus((prev) => (prev === 'ready' ? 'ready' : 'loading'));
    }
    try {
      const res = await apiRequest<Record<string, unknown>>('/api/customer/nin-modification/catalog');
      const extracted = extractPricesMap(res);
      if (Object.keys(extracted.pricesKobo).length === 0) {
        throw new Error('Saved NIN modification prices are unavailable.');
      }
      setPricesKobo(extracted.pricesKobo);
      if (extracted.affidavitFeeKobo !== null) {
        setAffidavitFeeKobo(extracted.affidavitFeeKobo);
      }
      catalogRetryRef.current = false;
      setCatalogStatus('ready');
      setCatalogError(null);
      setErrorMsg((current) =>
        current === 'Unable to load current NIN modification prices. Refresh and try again.' ? null : current,
      );
    } catch (err) {
      // Auto-retry once on a transient error before surfacing the failure state.
      if (!isRetry && !catalogRetryRef.current) {
        catalogRetryRef.current = true;
        window.setTimeout(() => {
          void loadCatalog(true);
        }, 1200);
        return;
      }
      const message =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to load current NIN modification prices. Please retry.';
      setCatalogStatus('error');
      setCatalogError(message);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await apiRequest<{ ok: boolean; records: NinModRecordSummary[] }>(
        `/api/customer/nin-modification/history?mode=${encodeURIComponent(mode)}`,
      );
      setRecords(res.records || []);
    } catch {
      // Keep UI usable
    } finally {
      setLoadingHistory(false);
    }
  }, [mode]);

  useEffect(() => {
    void loadCatalog();
    const onFocus = () => {
      void loadCatalog();
    };
    // Keep customer-visible prices synchronized while the page remains open.
    const refreshId = window.setInterval(() => void loadCatalog(), 30000);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(refreshId);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadCatalog]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const getPriceKobo = useCallback(
    (key: string): number => {
      const savedPrice = pricesKobo[key];
      if (typeof savedPrice === 'number' && savedPrice > 0) return savedPrice;
      return 0;
    },
    [pricesKobo],
  );

  const getMinPositivePrice = useCallback(
    (keys: string[]): number | null => {
      const valid = keys.map((k) => getPriceKobo(k)).filter((p) => p > 0);
      return valid.length > 0 ? Math.min(...valid) : null;
    },
    [getPriceKobo],
  );

  const formatSavedPrice = useCallback(
    (key: string): string => {
      const price = getPriceKobo(key);
      if (price > 0) return formatNinModPrice(price);
      if (catalogStatus === 'error') return 'Unavailable';
      return 'Loading…';
    },
    [catalogStatus, getPriceKobo],
  );

  const activeServiceKey =
    mode === 'standard'
      ? standardKey
      : mode === 'dob_gap'
        ? dobGapKey
        : mode === 'delink_mod'
          ? delinkKey
          : mode === 'self_unlinking'
            ? unlinkKey
            : NIN_MOD_ATTESTATION_OPTION.key;
  const activeOption = useMemo(() => findNinModOption(activeServiceKey), [activeServiceKey]);

  const totalChargeKobo = useMemo(() => {
    const base = getPriceKobo(activeServiceKey);
    if (mode === 'attestation' && requestAffidavitAssistance) {
      return base + affidavitFeeKobo;
    }
    return base;
  }, [activeServiceKey, affidavitFeeKobo, getPriceKobo, mode, requestAffidavitAssistance]);

  const switchMode = (next: NinModMode) => {
    setMode(next);
    setFields({});
    setUploadFile(null);
    setAgreeSelfService(false);
    setRequestAffidavitAssistance(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    void loadCatalog();
  };

  const setField = (key: string, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, fieldLabel: string) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) {
      setUploadFile(null);
      return;
    }
    if (file.size > MAX_NIN_MOD_FILE_BYTES) {
      setErrorMsg('File is too large. Maximum allowed size is 900 KB.');
      e.target.value = '';
      setUploadFile(null);
      return;
    }
    try {
      const dataBase64 = await readFileAsBase64(file);
      setUploadFile({
        fieldLabel,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataBase64,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read selected file.');
      setUploadFile(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!/^\d{11}$/.test(nin)) {
      setErrorMsg('Enter a valid 11-digit NIN number.');
      return;
    }
    if (mode === 'standard' && !agreeSelfService) {
      setErrorMsg('Please toggle the agreement that this submission does not have an existing account on self service.');
      return;
    }
    if ((mode === 'standard' || mode === 'delink_mod') && activeOption?.requiresAttestationFile && !uploadFile) {
      setErrorMsg('Please attach your Attestation Certificate (PDF, JPG, PNG, or another image format).');
      return;
    }
    if (mode === 'self_unlinking') {
      const email = (fields['email'] || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setErrorMsg('Enter a valid email address for delinking or recovery.');
        return;
      }
    }
    if (mode === 'attestation' && !requestAffidavitAssistance && !uploadFile) {
      setErrorMsg(`Please upload your Age Declaration / Court Affidavit, or tick the box to request assistance for ${(catalogLoaded ? formatNinModPrice(affidavitFeeKobo) : 'Loading…')}.`);
      return;
    }
    if (!hasTransactionPin) {
      setErrorMsg('Set up your 4-digit Transaction PIN in Account & PIN before submitting.');
      return;
    }
    if (!/^\d{4}$/.test(transactionPin)) {
      setErrorMsg('Enter your 4-digit Transaction PIN.');
      return;
    }
    if (walletBalanceKobo < totalChargeKobo) {
      setErrorMsg(`Insufficient wallet balance. You need ${formatNaira(totalChargeKobo)}. Please fund your wallet first.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        reference: string;
        trackingId: string;
        message: string;
      }>('/api/customer/nin-modification/submit', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          serviceKey: activeServiceKey,
          nin,
          fields,
          agreeNoExistingSelfService: agreeSelfService,
          requestAffidavitAssistance: mode === 'attestation' && requestAffidavitAssistance,
          attachments: uploadFile ? [uploadFile] : [],
          transactionPin,
          idempotencyKey: generateIdempotencyKey('ninmod'),
        }),
      });
      const resolvedTrackingId = res.trackingId?.trim() || (res.reference ? `NMT-${res.reference.replace(/^NT-VER-/, '')}` : '');
      const confirmation = `${res.message} Tracking ID: ${resolvedTrackingId || 'please check NIN Modification History'}.`;
      setSuccessMsg(confirmation);
      showToast({ kind: 'success', text: confirmation });
      setNin('');
      setFields({});
      setUploadFile(null);
      setAgreeSelfService(false);
      setRequestAffidavitAssistance(false);
      setTransactionPin('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await Promise.all([onRefreshWallet(), loadHistory()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit request. Please try again.';
      setErrorMsg(msg);
      showToast({ kind: 'error', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleNinInputChange = (rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, '').slice(0, 11);
    setNin(cleaned);
    if (ninCheckState.kind !== 'idle' && ninCheckState.nin !== cleaned) {
      setNinCheckState({ kind: 'idle' });
    }
  };

  const handleOpenNinCheck = () => {
    if (!/^\d{11}$/.test(nin)) {
      showToast({ kind: 'error', text: 'Enter a valid 11-digit NIN number first before verifying.' });
      return;
    }
    if (!hasTransactionPin) {
      showToast({ kind: 'error', text: 'Set up your 4-digit Transaction PIN in Account & PIN to verify a NIN.' });
      return;
    }
    setNinCheckPin((prev) => prev || transactionPin);
    setShowNinCheckPrompt((prev) => !prev);
  };

  const handleRunNinPrecheck = async () => {
    if (!/^\d{11}$/.test(nin)) {
      showToast({ kind: 'error', text: 'Enter a valid 11-digit NIN number.' });
      return;
    }
    if (!/^\d{4}$/.test(ninCheckPin)) {
      showToast({ kind: 'error', text: 'Enter your 4-digit Transaction PIN to authorize verification.' });
      return;
    }
    if (walletBalanceKobo < ninVerifyPriceKobo) {
      showToast({
        kind: 'error',
        text: `Insufficient wallet balance. You need ${formatNaira(ninVerifyPriceKobo)} for NIN verification.`,
      });
      return;
    }

    setVerifyingNin(true);
    try {
      const res = await apiRequest<{
        reference: string;
        status: string;
        authorizedData?: Record<string, string | boolean>;
        errorMessage?: string;
        error?: string;
      }>('/api/customer/verifications', {
        method: 'POST',
        body: JSON.stringify({
          serviceCode: 'nin_verify',
          fields: { nin },
          consentAccepted: true,
          consentPurpose: 'Optional NIN pre-check prior to modification submission',
          slipType: 'regular',
          verificationMethod: 'nin',
          transactionPin: ninCheckPin,
          idempotencyKey: generateIdempotencyKey('ninpre'),
        }),
      });

      await onRefreshWallet();

      if (res.status === 'succeeded') {
        const d = res.authorizedData || {};
        const pick = (...keys: string[]) => {
          for (const k of keys) {
            const v = d[k];
            if (typeof v === 'string' && v.trim()) return v.trim();
          }
          return '';
        };
        const fullName =
          pick('fullName', 'full_name') ||
          [pick('surname', 'lastName', 'last_name'), pick('firstname', 'firstName', 'first_name'), pick('middlename', 'middleName', 'middle_name')]
            .filter(Boolean)
            .join(' ') ||
          'Name returned on slip';
        const dateOfBirth = pick('dateOfBirth', 'date_of_birth', 'birthdate') || 'Not returned';
        setNoRecordCount(0);
        setShowNinCheckPrompt(false);
        setNinCheckPin('');
        setNinCheckState({
          kind: 'valid',
          nin,
          fullName,
          dateOfBirth,
          reference: res.reference,
        });
        showToast({ kind: 'success', text: 'NIN verified! Confirm the name and date of birth below.' });
      } else {
        const msg = res.errorMessage || res.error || 'Verification is awaiting confirmation. Check History before retrying.';
        setNinCheckState({ kind: 'error', nin, message: msg });
        setShowNinCheckPrompt(false);
      }
    } catch (err) {
      await onRefreshWallet();
      const msg = err instanceof Error ? err.message : 'Unable to verify NIN right now.';
      const looksLikeNoRecord = /no record|not found|does not exist|invalid nin|no match|no data/i.test(msg);
      if (looksLikeNoRecord) {
        const nextAttempt = noRecordCount + 1;
        setNoRecordCount(nextAttempt);
        setNinCheckState({ kind: 'no_record', nin, message: msg, attempt: nextAttempt });
      } else {
        setNinCheckState({ kind: 'error', nin, message: msg });
      }
      setShowNinCheckPrompt(false);
      setNinCheckPin('');
    } finally {
      setVerifyingNin(false);
    }
  };

  const renderNinPrecheckButton = () => (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <button
        type="button"
        onClick={handleOpenNinCheck}
        disabled={verifyingNin}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D5C2F]/35 bg-[#EEF6F1] hover:bg-[#DFEFE5] px-3 py-1.5 text-xs font-semibold text-[#083D1F] transition-colors disabled:opacity-60"
      >
        {verifyingNin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <SearchCheck className="w-3.5 h-3.5 text-[#0D5C2F]" />}
        Verify NIN (Optional · {formatNaira(ninVerifyPriceKobo)})
      </button>
      <span className="text-[11px] text-slate-500">
        Optional check for valid name, DOB &amp; record status before submitting.
      </span>
    </div>
  );

  const renderNinPrecheckDetails = () => (
    <>
      {showNinCheckPrompt && (
        <div className="rounded-xl border border-[#C6E0D0] bg-[#F4FAF6] p-3.5 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold text-[#083D1F]">
              Verify NIN <span className="font-mono">{nin}</span> for{' '}
              <span className="font-mono text-[#0D5C2F]">{formatNaira(ninVerifyPriceKobo)}</span>
            </p>
            <button
              type="button"
              onClick={() => setShowNinCheckPrompt(false)}
              aria-label="Close NIN verification prompt"
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-slate-600">
            Exact NIN Verification fee will be charged only if the record is found. Enter your 4-digit Transaction PIN to confirm:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={ninCheckPin}
              onChange={(e) => setNinCheckPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="4-digit PIN"
              aria-label="Transaction PIN for NIN verification"
              className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm tracking-[0.25em] text-center focus:border-[#0D5C2F] focus:outline-none"
            />
            <button
              type="button"
              disabled={verifyingNin || !/^\d{4}$/.test(ninCheckPin)}
              onClick={() => void handleRunNinPrecheck()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {verifyingNin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              {verifyingNin ? 'Checking…' : `Confirm & Verify (${formatNaira(ninVerifyPriceKobo)})`}
            </button>
            <button
              type="button"
              onClick={() => setShowNinCheckPrompt(false)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {ninCheckState.kind === 'valid' && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              NIN Valid — Ready to Continue
            </span>
            <span className="font-mono text-[10px] text-emerald-700">Ref: {ninCheckState.reference}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <div className="rounded-lg bg-white/80 border border-emerald-200 px-3 py-2">
              <span className="block text-[10px] uppercase tracking-wide text-slate-500">Full Name</span>
              <strong className="text-slate-900">{ninCheckState.fullName}</strong>
            </div>
            <div className="rounded-lg bg-white/80 border border-emerald-200 px-3 py-2">
              <span className="block text-[10px] uppercase tracking-wide text-slate-500">Date of Birth</span>
              <strong className="font-mono text-slate-900">{ninCheckState.dateOfBirth}</strong>
            </div>
          </div>
        </div>
      )}

      {ninCheckState.kind === 'no_record' && ninCheckState.attempt === 1 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            No Record Found for this NIN
          </p>
          <p className="leading-relaxed">
            Please carefully recheck the 11-digit NIN number and enter it again to retry verification. Your wallet was not charged for this failed lookup.
          </p>
        </div>
      )}

      {ninCheckState.kind === 'no_record' && ninCheckState.attempt >= 2 && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-950 space-y-2">
          <p className="font-bold flex items-center gap-1.5">
            <XCircle className="w-4 h-4 text-red-600 shrink-0" />
            No Record Found Again — NIN Validation Required
          </p>
          <p className="leading-relaxed">
            This NIN returned <strong>No Record Found</strong> again. Please pay and submit it for <strong>NIN Validation</strong> on SmartVarfy before submitting this modification request.
          </p>
          <button
            type="button"
            onClick={onGoToNinValidation}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-3.5 py-2 text-xs font-semibold text-white"
          >
            <SearchCheck className="w-3.5 h-3.5" />
            Go to NIN Validation
          </button>
        </div>
      )}

      {ninCheckState.kind === 'error' && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 space-y-1.5">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            NIN Check Issue
          </p>
          <p className="leading-relaxed">{ninCheckState.message}</p>
          <button
            type="button"
            onClick={onGoToNinValidation}
            className="inline-flex items-center gap-1 font-semibold text-[#0D5C2F] underline"
          >
            Need to fix a suspended or invalid NIN? Submit for NIN Validation →
          </button>
        </div>
      )}
    </>
  );

  const openPreview = async (reference: string) => {
    setLoadingPreview(true);
    try {
      const res = await apiRequest<{ ok: boolean; record: NinModRecordDetail }>(
        `/api/customer/nin-modification/records/${encodeURIComponent(reference)}`,
      );
      setPreviewRecord(res.record);
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to load record preview.' });
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDownloadFile = async (url: string, fallbackName: string) => {
    try {
      await downloadAuthenticatedFile(url, fallbackName);
    } catch (err) {
      showToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to download file.' });
    }
  };

  const renderDobFields = () => (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-red-600 leading-5">
        *You are required to submit the details below for Change of Date Of Birth on Your National ID Card
      </p>
      <input
        type="date"
        required
        aria-label="Enter New Date of Birth"
        value={fields['newDob'] || ''}
        onChange={(e) => setField('newDob', e.target.value)}
        placeholder="Enter New Date of Birth"
        className={inputCls}
      />
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-slate-700">
          Add Attestation Certificate (PDF, JPG, PNG, or image) <span className="text-red-600">*</span>
        </label>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_DOC_ACCEPT}
            onChange={(e) => void handleFileChange(e, 'Attestation Certificate')}
            className="text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0A4B26] max-w-full"
          />
          {uploadFile && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <FileText className="w-3.5 h-3.5" />
              {uploadFile.fileName} ({formatFileSize(uploadFile.sizeBytes)})
              <button
                type="button"
                onClick={() => {
                  setUploadFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                aria-label="Remove file"
                className="text-slate-500 hover:text-red-600 ml-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500">Accepted formats: PDF, JPG, JPEG, PNG, WebP, GIF, BMP, TIFF, HEIC (max 900 KB).</p>
      </div>
    </div>
  );

  const renderNameFields = () => (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-red-600 leading-5">
        *You are required to submit the details below for Change of First Name, Last Name or Middle Name on Your National ID Card
      </p>
      <input
        type="text"
        required
        value={fields['newSurname'] || ''}
        onChange={(e) => setField('newSurname', e.target.value)}
        placeholder="Enter New SurName"
        className={inputCls}
      />
      <input
        type="text"
        required
        value={fields['newFirstName'] || ''}
        onChange={(e) => setField('newFirstName', e.target.value)}
        placeholder="Enter New First Name"
        className={inputCls}
      />
      <input
        type="text"
        value={fields['newMiddleName'] || ''}
        onChange={(e) => setField('newMiddleName', e.target.value)}
        placeholder="Enter New Middle Name optional"
        className={inputCls}
      />
    </div>
  );

  const renderPhoneFields = () => (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-red-600 leading-5">
        *You are required to submit the details below for Change of Phone Number on Your National ID Card
      </p>
      <input
        type="tel"
        required
        inputMode="numeric"
        maxLength={14}
        value={fields['newPhone'] || ''}
        onChange={(e) => setField('newPhone', e.target.value.replace(/\D/g, '').slice(0, 14))}
        placeholder="Enter New Phone"
        className={inputCls}
      />
    </div>
  );

  const renderAddressFields = () => (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-red-600 leading-5">
        *You are required to submit the details below for Change of Address on Your National ID Card
      </p>
      <input
        type="text"
        required
        value={fields['newAddress'] || ''}
        onChange={(e) => setField('newAddress', e.target.value)}
        placeholder="Enter New Address"
        className={inputCls}
      />
      <input
        type="text"
        required
        value={fields['newState'] || ''}
        onChange={(e) => setField('newState', e.target.value)}
        placeholder="Enter New State"
        className={inputCls}
      />
      <input
        type="text"
        required
        value={fields['newLga'] || ''}
        onChange={(e) => setField('newLga', e.target.value)}
        placeholder="Enter New LGA"
        className={inputCls}
      />
      <input
        type="text"
        required
        value={fields['newTown'] || ''}
        onChange={(e) => setField('newTown', e.target.value)}
        placeholder="Enter New Town"
        className={inputCls}
      />
      <input
        type="text"
        required
        value={fields['newCity'] || ''}
        onChange={(e) => setField('newCity', e.target.value)}
        placeholder="Enter New City"
        className={inputCls}
      />
      <input
        type="text"
        required
        value={fields['newPostalCode'] || ''}
        onChange={(e) => setField('newPostalCode', e.target.value)}
        placeholder="Enter New Postal Code"
        className={inputCls}
      />
    </div>
  );

  const renderGenderFields = () => (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-red-600 leading-5">
        *You are required to submit the details below for Change of Gender on Your National ID Card
      </p>
      <select
        required
        value={fields['newGender'] || ''}
        onChange={(e) => setField('newGender', e.target.value)}
        className={inputCls}
      >
        <option value="">Select New Gender</option>
        <option value="Male">Male</option>
        <option value="Female">Female</option>
      </select>
    </div>
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
        </button>
        <p className="text-xs text-slate-500">
          Home <span className="mx-1">»</span> <strong className="text-slate-700">NIN Modification</strong>
        </p>
      </div>

      {/* Mode Switcher Tabs (replaces external hamburger menu) */}
      <div
        role="tablist"
        aria-label="NIN modification categories"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 rounded-2xl bg-slate-100/80 border border-slate-200 p-2"
      >
        {([
          { id: 'standard', label: 'NIN Modification', sub: 'Name, DOB, Phone, Address' },
          { id: 'dob_gap', label: 'DOB Mod (5+ yrs)', sub: '6 to 35 Years Gap' },
          {
            id: 'delink_mod',
            label: 'Mod w/ Delink Issue',
            sub: (() => {
              const min = getMinPositivePrice(NIN_MOD_DELINK_OPTIONS.map((o) => o.key));
              if (min !== null) return `From ${formatNinModPrice(min)}`;
              return catalogStatus === 'error' ? 'Price unavailable' : 'Loading…';
            })(),
          },
          {
            id: 'self_unlinking',
            label: 'Self-Service Unlink',
            sub: (() => {
              const min = getMinPositivePrice(NIN_MOD_UNLINK_OPTIONS.map((o) => o.key));
              if (min !== null) return `From ${formatNinModPrice(min)}`;
              return catalogStatus === 'error' ? 'Price unavailable' : 'Loading…';
            })(),
          },
          { id: 'attestation', label: 'Attestation Form', sub: formatSavedPrice('attestation_form') },
        ] as const).map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchMode(item.id)}
              className={`group cursor-pointer rounded-xl border px-3 py-2.5 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C2F] focus-visible:ring-offset-1 ${
                active
                  ? 'border-[#083D1F] bg-[#0D5C2F] text-white shadow-md ring-2 ring-[#0D5C2F]/25'
                  : 'border-slate-300 bg-white text-slate-800 shadow-sm hover:-translate-y-0.5 hover:border-[#0D5C2F] hover:bg-[#EEF6F1] hover:shadow-md active:translate-y-0'
              }`}
            >
              <span className="flex items-center justify-between gap-1.5 text-xs font-bold leading-tight">
                <span>{item.label}</span>
                <span
                  aria-hidden="true"
                  className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                    active ? 'bg-emerald-300' : 'bg-slate-300 group-hover:bg-[#0D5C2F]'
                  }`}
                />
              </span>
              <span className={`block text-[10px] mt-1 leading-tight font-medium ${active ? 'text-emerald-100' : 'text-slate-500 group-hover:text-[#083D1F]'}`}>
                {item.sub}
              </span>
            </button>
          );
        })}
      </div>

      {catalogStatus === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              Live prices could not be loaded right now{catalogError ? ` (${catalogError})` : ''}. Submitting is paused until live pricing is confirmed.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              catalogRetryRef.current = false;
              setCatalogStatus('loading');
              void loadCatalog(true);
            }}
            className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100"
          >
            Retry Prices
          </button>
        </div>
      )}

      {/* Main Form Card */}
      <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 space-y-5 shadow-sm">
        {/* ================= STANDARD NIN MODIFICATION ================= */}
        {mode === 'standard' && (
          <>
            <p className="text-center text-xs font-semibold text-slate-800 leading-relaxed max-w-2xl mx-auto">
              *You cannot submit the same modification request to another platform while we process it. Violating this policy will result in no refund, as we incur costs for the modifications. Make sure you have not tried DOB MOD before.
            </p>

            <div className="space-y-4">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                NIN Modification
              </h2>

              <select
                aria-label="Select Modification Type"
                value={standardKey}
                onChange={(e) => {
                  setStandardKey(e.target.value);
                  setFields({});
                  setUploadFile(null);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="w-full rounded-lg border-2 border-sky-400/70 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-[#0D5C2F] focus:outline-none"
              >
                {NIN_MOD_STANDARD_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label} ({formatSavedPrice(opt.key)})
                  </option>
                ))}
              </select>

              <input
                type="text"
                required
                inputMode="numeric"
                maxLength={11}
                pattern="\d{11}"
                value={nin}
                onChange={(e) => handleNinInputChange(e.target.value)}
                placeholder="Enter NIN Number"
                className={inputCls}
              />
              {renderNinPrecheckButton()}
              {renderNinPrecheckDetails()}

              {/* Render fields in exact order matching the uploaded screenshots */}
              {standardKey === 'dob' && renderDobFields()}
              {standardKey === 'name' && renderNameFields()}
              {standardKey === 'phone' && renderPhoneFields()}
              {standardKey === 'address' && renderAddressFields()}
              {standardKey === 'name_dob' && (
                <div className="space-y-5">
                  {renderDobFields()}
                  {renderNameFields()}
                </div>
              )}
              {standardKey === 'dob_phone' && (
                <div className="space-y-5">
                  {renderDobFields()}
                  {renderPhoneFields()}
                </div>
              )}
              {standardKey === 'dob_address' && (
                <div className="space-y-5">
                  {renderDobFields()}
                  {renderAddressFields()}
                </div>
              )}
              {standardKey === 'name_phone' && (
                <div className="space-y-5">
                  {renderNameFields()}
                  {renderPhoneFields()}
                </div>
              )}
              {standardKey === 'name_address' && (
                <div className="space-y-5">
                  {renderNameFields()}
                  {renderAddressFields()}
                </div>
              )}
              {standardKey === 'address_phone' && (
                <div className="space-y-5">
                  {renderPhoneFields()}
                  {renderAddressFields()}
                </div>
              )}
              {standardKey === 'gender' && renderGenderFields()}

              {/* Self-service toggle agreement */}
              <div className="pt-2 space-y-2.5">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={agreeSelfService}
                    onClick={() => setAgreeSelfService((v) => !v)}
                    className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors ${
                      agreeSelfService ? 'bg-[#0D5C2F] border-[#0D5C2F]' : 'bg-slate-200 border-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        agreeSelfService ? 'translate-x-5' : 'translate-x-0.5'
                      } mt-[1px]`}
                    />
                  </button>
                  <span className="text-sm font-medium text-slate-800 leading-snug">
                    I agree that this submission does not have already existing account on self service.
                  </span>
                </label>

                <p className="text-xs sm:text-sm font-medium text-red-600 leading-relaxed flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>
                    <strong>WARNING:</strong> ₦500 will be debited from your account if this submission already exists on modification server. Dear user, kindly use the Unlinking Option on your dashboard to delink the Existing Account, after delinking, kindly send a message to the admin before submission.
                  </span>
                </p>
              </div>
            </div>
          </>
        )}

        {/* ================= NIN DOB MODIFICATION (5+ YEARS GAP) ================= */}
        {mode === 'dob_gap' && (
          <div className="space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              NIN DOB Modification
            </h2>

            <select
              aria-label="Select DOB Gap Range"
              value={dobGapKey}
              onChange={(e) => {
                setDobGapKey(e.target.value);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="w-full rounded-lg border-2 border-sky-400/70 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-[#0D5C2F] focus:outline-none"
            >
              {NIN_MOD_DOB_GAP_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label} ({formatSavedPrice(opt.key)})
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              inputMode="numeric"
              maxLength={11}
              pattern="\d{11}"
              value={nin}
              onChange={(e) => handleNinInputChange(e.target.value)}
              placeholder="Enter NIN Number"
              className={inputCls}
            />
            {renderNinPrecheckButton()}
            {renderNinPrecheckDetails()}

            <p className="text-xs font-semibold text-red-600 leading-5">
              *You are required to submit the details below for Change of Date Of Birth on Your National ID Card
            </p>

            <div className="space-y-3">
              <input
                type="text"
                required
                value={fields['fullName'] || ''}
                onChange={(e) => setField('fullName', e.target.value)}
                placeholder="Enter FullName"
                className={inputCls}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Enter Wrong DOB</label>
                  <input
                    type="date"
                    required
                    value={fields['wrongDob'] || ''}
                    onChange={(e) => setField('wrongDob', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Enter Correct DOB</label>
                  <input
                    type="date"
                    required
                    value={fields['correctDob'] || ''}
                    onChange={(e) => setField('correctDob', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
              <input
                type="text"
                required
                value={fields['lga'] || ''}
                onChange={(e) => setField('lga', e.target.value)}
                placeholder="Enter LGA"
                className={inputCls}
              />
              <input
                type="text"
                required
                value={fields['placeOfBirth'] || ''}
                onChange={(e) => setField('placeOfBirth', e.target.value)}
                placeholder="Enter Place of Birth/Village"
                className={inputCls}
              />
              <input
                type="text"
                required
                value={fields['motherFullName'] || ''}
                onChange={(e) => setField('motherFullName', e.target.value)}
                placeholder="Enter Customer Mother FullName"
                className={inputCls}
              />
              <input
                type="text"
                required
                value={fields['fatherFullName'] || ''}
                onChange={(e) => setField('fatherFullName', e.target.value)}
                placeholder="Enter Customer Father FullName"
                className={inputCls}
              />

              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Supporting Document (Optional — PDF, JPG, PNG, or image)
                </label>
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ALLOWED_DOC_ACCEPT}
                    onChange={(e) => void handleFileChange(e, 'Supporting Document')}
                    className="text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0A4B26] max-w-full"
                  />
                  {uploadFile && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                      <FileText className="w-3.5 h-3.5" />
                      {uploadFile.fileName} ({formatFileSize(uploadFile.sizeBytes)})
                      <button
                        type="button"
                        onClick={() => {
                          setUploadFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        aria-label="Remove file"
                        className="text-slate-500 hover:text-red-600 ml-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= ATTESTATION FORM ================= */}
        {mode === 'attestation' && (
          <div className="space-y-6">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 text-center">
              Attestation Form {formatSavedPrice('attestation_form')}
            </h2>

            {/* Applicant Details */}
            <div className="space-y-3">
              <h3 className="font-display text-sm font-bold text-[#083D1F] border-b border-slate-200 pb-1.5">
                Applicant Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NIN</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={11}
                    pattern="\d{11}"
                    value={nin}
                    onChange={(e) => handleNinInputChange(e.target.value)}
                    className={inputCls}
                  />
                  {renderNinPrecheckButton()}
                </div>
                {(showNinCheckPrompt || ninCheckState.kind !== 'idle') && (
                  <div className="sm:col-span-2 lg:col-span-3 space-y-2">
                    {renderNinPrecheckDetails()}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Firstname</label>
                  <input
                    type="text"
                    required
                    value={fields['firstName'] || ''}
                    onChange={(e) => setField('firstName', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Middlename</label>
                  <input
                    type="text"
                    value={fields['middleName'] || ''}
                    onChange={(e) => setField('middleName', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Surname</label>
                  <input
                    type="text"
                    required
                    value={fields['surname'] || ''}
                    onChange={(e) => setField('surname', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">New DOB (Month in words)</label>
                  <input
                    type="date"
                    required
                    value={fields['newDob'] || ''}
                    onChange={(e) => setField('newDob', e.target.value)}
                    className={inputCls}
                  />
                  {fields['newDob'] && (
                    <p className="text-[11px] text-[#0D5C2F] font-medium mt-0.5">
                      {formatDobWithMonthInWords(fields['newDob'])}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State of Origin</label>
                  <input
                    type="text"
                    required
                    value={fields['stateOfOrigin'] || ''}
                    onChange={(e) => setField('stateOfOrigin', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">LGA of Origin</label>
                  <input
                    type="text"
                    required
                    value={fields['lgaOfOrigin'] || ''}
                    onChange={(e) => setField('lgaOfOrigin', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Town of Origin</label>
                  <input
                    type="text"
                    required
                    value={fields['townOfOrigin'] || ''}
                    onChange={(e) => setField('townOfOrigin', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State of Birth</label>
                  <input
                    type="text"
                    required
                    value={fields['stateOfBirth'] || ''}
                    onChange={(e) => setField('stateOfBirth', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">LGA of Birth</label>
                  <input
                    type="text"
                    required
                    value={fields['lgaOfBirth'] || ''}
                    onChange={(e) => setField('lgaOfBirth', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Place of Birth</label>
                  <input
                    type="text"
                    required
                    value={fields['placeOfBirth'] || ''}
                    onChange={(e) => setField('placeOfBirth', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State of Residence</label>
                  <input
                    type="text"
                    required
                    value={fields['stateOfResidence'] || ''}
                    onChange={(e) => setField('stateOfResidence', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">LGA of Residence</label>
                  <input
                    type="text"
                    required
                    value={fields['lgaOfResidence'] || ''}
                    onChange={(e) => setField('lgaOfResidence', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Town of Residence</label>
                  <input
                    type="text"
                    required
                    value={fields['townOfResidence'] || ''}
                    onChange={(e) => setField('townOfResidence', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Residence Address</label>
                  <input
                    type="text"
                    required
                    value={fields['residenceAddress'] || ''}
                    onChange={(e) => setField('residenceAddress', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Work Address</label>
                  <input
                    type="text"
                    value={fields['workAddress'] || ''}
                    onChange={(e) => setField('workAddress', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Marital Status</label>
                  <select
                    required
                    value={fields['maritalStatus'] || ''}
                    onChange={(e) => setField('maritalStatus', e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Choose...</option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Divorced">Divorced</option>
                    <option value="Widowed">Widowed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Highest Level of Education</label>
                  <input
                    type="text"
                    required
                    value={fields['educationLevel'] || ''}
                    onChange={(e) => setField('educationLevel', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Occupation</label>
                  <input
                    type="text"
                    required
                    value={fields['occupation'] || ''}
                    onChange={(e) => setField('occupation', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Religion</label>
                  <input
                    type="text"
                    required
                    value={fields['religion'] || ''}
                    onChange={(e) => setField('religion', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Parent Details */}
            <div className="space-y-4">
              <h3 className="font-display text-sm font-bold text-[#083D1F] border-b border-slate-200 pb-1.5">
                Parent Details
              </h3>

              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-700">Father Information</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Surname</label>
                    <input type="text" required value={fields['fatherSurname'] || ''} onChange={(e) => setField('fatherSurname', e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">First Name</label>
                    <input type="text" required value={fields['fatherFirstName'] || ''} onChange={(e) => setField('fatherFirstName', e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">State of Origin</label>
                    <input type="text" required value={fields['fatherStateOfOrigin'] || ''} onChange={(e) => setField('fatherStateOfOrigin', e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">LGA of Origin</label>
                    <input type="text" required value={fields['fatherLgaOfOrigin'] || ''} onChange={(e) => setField('fatherLgaOfOrigin', e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Town of Origin</label>
                    <input type="text" required value={fields['fatherTownOfOrigin'] || ''} onChange={(e) => setField('fatherTownOfOrigin', e.target.value)} className={inputCls} />
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <p className="text-xs font-bold text-slate-700">Mother Information</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Surname</label>
                    <input type="text" required value={fields['motherSurname'] || ''} onChange={(e) => setField('motherSurname', e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">First Name</label>
                    <input type="text" required value={fields['motherFirstName'] || ''} onChange={(e) => setField('motherFirstName', e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Maiden Name</label>
                    <input type="text" required value={fields['motherMaidenName'] || ''} onChange={(e) => setField('motherMaidenName', e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">State of Origin</label>
                    <input type="text" required value={fields['motherStateOfOrigin'] || ''} onChange={(e) => setField('motherStateOfOrigin', e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">LGA of Origin</label>
                    <input type="text" required value={fields['motherLgaOfOrigin'] || ''} onChange={(e) => setField('motherLgaOfOrigin', e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Town of Origin</label>
                    <input type="text" required value={fields['motherTownOfOrigin'] || ''} onChange={(e) => setField('motherTownOfOrigin', e.target.value)} className={inputCls} />
                  </div>
                </div>
              </div>
            </div>

            {/* Age Declaration / Affidavit Section */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3 text-xs text-slate-700">
              <p className="font-medium leading-relaxed">
                Please note that an Age Declaration or Court Affidavit of Age is required to process your Birth Attestation.
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>If you already have the document, kindly upload and proceed.</li>
                <li>If you do not have it, we can assist you in securing one at a fee of {formatNinModPrice(affidavitFeeKobo)}.</li>
              </ul>

              <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={requestAffidavitAssistance}
                  onChange={(e) => setRequestAffidavitAssistance(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0D5C2F]"
                />
                <span className="font-medium text-slate-800">
                  If you do not have Declaration of Age document, kindly request by ticking the button
                </span>
              </label>

              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-semibold text-slate-800">
                  Upload Affidavit {!requestAffidavitAssistance && <span className="text-red-600">*</span>}
                </label>
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ALLOWED_DOC_ACCEPT}
                    onChange={(e) => void handleFileChange(e, 'Age Declaration / Court Affidavit')}
                    className="text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0A4B26] max-w-full"
                  />
                  {uploadFile && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadFile.fileName} ({formatFileSize(uploadFile.sizeBytes)})
                      <button
                        type="button"
                        onClick={() => {
                          setUploadFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        aria-label="Remove file"
                        className="text-slate-500 hover:text-red-600 ml-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">PDF, JPG, JPEG, PNG, WebP, GIF, BMP, TIFF, or HEIC (max 900 KB).</p>
              </div>

              <p className="text-sm font-bold text-slate-900 pt-1">
                Total Price:{' '}
                <span className="font-mono text-[#0D5C2F]">
                  {catalogLoaded && totalChargeKobo > 0
                    ? formatNinModPrice(totalChargeKobo)
                    : catalogStatus === 'error'
                      ? 'Unavailable'
                      : 'Loading saved price…'}
                </span>
              </p>
            </div>
          </div>
        )}

        {/* ================= NIN MODIFICATION WITH DELINK ISSUE ================= */}
        {mode === 'delink_mod' && (
          <div className="space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              NIN Modification With Delink Issue
            </h2>

            <select
              aria-label="Select Modification Type"
              value={delinkKey}
              onChange={(e) => {
                setDelinkKey(e.target.value);
                setFields({});
                setUploadFile(null);
                setErrorMsg(null);
                setSuccessMsg(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="w-full rounded-lg border-2 border-sky-400/70 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-[#0D5C2F] focus:outline-none"
            >
              {NIN_MOD_DELINK_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label.replace(' (Delink Issue)', '')} ({formatSavedPrice(opt.key)})
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              inputMode="numeric"
              maxLength={11}
              pattern="\d{11}"
              value={nin}
              onChange={(e) => handleNinInputChange(e.target.value)}
              placeholder="Enter NIN Number"
              className={inputCls}
            />
            {renderNinPrecheckButton()}
            {renderNinPrecheckDetails()}

            {delinkKey === 'delink_dob' && renderDobFields()}
            {delinkKey === 'delink_name' && renderNameFields()}
            {delinkKey === 'delink_phone' && renderPhoneFields()}
            {delinkKey === 'delink_address' && renderAddressFields()}
          </div>
        )}

        {/* ================= SELF SERVICES DEVICE UNLINKING ================= */}
        {mode === 'self_unlinking' && (
          <div className="space-y-4">
            <p className="text-center text-sm font-bold text-slate-900 leading-relaxed max-w-md mx-auto">
              Submit your NIN Number and Email for {unlinkKey === 'recover_email' ? 'Email Recovery' : 'Delink'}. costs{' '}
              <span className="text-[#0D5C2F] font-mono">{formatSavedPrice(unlinkKey)}</span>
            </p>

            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Self Services Device Unlinking
            </h2>

            <select
              aria-label="Select Email Type"
              value={unlinkKey}
              onChange={(e) => {
                setUnlinkKey(e.target.value);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="w-full rounded-lg border-2 border-sky-400/70 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-[#0D5C2F] focus:outline-none"
            >
              {NIN_MOD_UNLINK_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label} ({formatSavedPrice(opt.key)})
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              inputMode="numeric"
              maxLength={11}
              pattern="\d{11}"
              value={nin}
              onChange={(e) => handleNinInputChange(e.target.value)}
              placeholder="Enter NIN"
              className={inputCls}
            />
            {renderNinPrecheckButton()}
            {renderNinPrecheckDetails()}

            <input
              type="email"
              required
              value={fields['email'] || ''}
              onChange={(e) => setField('email', e.target.value)}
              placeholder="Enter Email Address"
              className={inputCls}
            />

            <div className="space-y-1.5 pt-1">
              <label className="block text-xs font-semibold text-slate-700">
                Supporting Screenshot / Document (Optional — PDF, JPG, PNG, or image)
              </label>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_DOC_ACCEPT}
                  onChange={(e) => void handleFileChange(e, 'Supporting Document')}
                  className="text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0A4B26] max-w-full"
                />
                {uploadFile && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                    <FileText className="w-3.5 h-3.5" />
                    {uploadFile.fileName} ({formatFileSize(uploadFile.sizeBytes)})
                    <button
                      type="button"
                      onClick={() => {
                        setUploadFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      aria-label="Remove file"
                      className="text-slate-500 hover:text-red-600 ml-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= AUTHORIZATION & SUBMIT ================= */}
        <div className="rounded-xl border border-[#C6E0D0] bg-[#EEF6F1] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#083D1F]">
              Total Charge:{' '}
              <strong className="font-mono text-base text-[#0D5C2F] ml-1">
                {catalogLoaded && totalChargeKobo > 0
                  ? formatNaira(totalChargeKobo)
                  : catalogStatus === 'error'
                    ? 'Unavailable'
                    : 'Loading saved price…'}
              </strong>
            </span>
            <span className="text-slate-600">
              Wallet Balance: <strong className="font-mono text-[#083D1F]">{formatNaira(walletBalanceKobo)}</strong>
              {walletBalanceKobo < totalChargeKobo && (
                <button
                  type="button"
                  onClick={onGoToWallet}
                  className="ml-2 font-semibold text-[#0D5C2F] underline"
                >
                  Fund Wallet
                </button>
              )}
            </span>
          </div>

          {hasTransactionPin ? (
            <div className="max-w-xs">
              <label className="block text-xs font-semibold text-slate-700 mb-1">4-digit Transaction PIN</label>
              <input
                type="password"
                required
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                value={transactionPin}
                onChange={(e) => setTransactionPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm tracking-[0.4em] text-center focus:border-[#0D5C2F] focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <span>You need a 4-digit Transaction PIN before submitting modification work.</span>
              <button type="button" onClick={onGoToAccountPin} className="font-bold underline">
                Set PIN Now
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className={mode === 'attestation' ? 'flex justify-center' : 'flex justify-start'}>
          <button
            type="submit"
            disabled={submitting || !catalogLoaded || totalChargeKobo <= 0}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-6 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-60 min-w-[140px]"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Submitting…
              </>
            ) : (
              <>
                {mode !== 'attestation' && <Fingerprint className="w-4 h-4" />}
                {catalogLoaded && totalChargeKobo > 0
                  ? 'Submit'
                  : catalogStatus === 'error'
                    ? 'Prices unavailable'
                    : 'Loading price…'}
              </>
            )}
          </button>
        </div>
      </form>

      {/* ================= ALL RECENT SERVICE PERFORM TABLE ================= */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900">All Recent Service Perform</h3>
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="text-xs font-semibold text-[#0D5C2F] hover:underline"
          >
            Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-800 whitespace-nowrap">
                <th className="py-2.5 px-3">#</th>
                <th className="py-2.5 px-3">ServiceNo</th>
                <th className="py-2.5 px-3">NIN</th>
                {mode !== 'attestation' && <th className="py-2.5 px-3">ServiceType</th>}
                {mode !== 'attestation' && <th className="py-2.5 px-3">TrackingID</th>}
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Preview</th>
                <th className="py-2.5 px-3">Result</th>
                <th className="py-2.5 px-3">Status</th>
                {mode === 'attestation' && <th className="py-2.5 px-3">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingHistory ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-500">
                    Loading records…
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-6 px-4 text-slate-600 font-medium">
                    NO Record
                  </td>
                </tr>
              ) : (
                records.map((rec, idx) => (
                  <tr key={rec.reference} className="hover:bg-slate-50 whitespace-nowrap">
                    <td className="py-2.5 px-3 text-slate-500">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">{rec.reference}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{rec.maskedNin}</td>
                    {mode !== 'attestation' && <td className="py-2.5 px-3 text-slate-800">{rec.serviceType}</td>}
                    {mode !== 'attestation' && (
                      <td className="py-2.5 px-3 font-mono text-slate-700">{rec.trackingId || '—'}</td>
                    )}
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#083D1F]">
                      {formatNaira(rec.amountChargedKobo)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{formatDateTime(rec.createdAt)}</td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => void openPreview(rec.reference)}
                        className="inline-flex items-center gap-1 text-[#0D5C2F] font-semibold hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      {rec.hasResultFile ? (
                        <button
                          type="button"
                          onClick={() =>
                            void handleDownloadFile(
                              `/api/customer/nin-modification/records/${encodeURIComponent(rec.reference)}/result-file`,
                              rec.resultFileName || `${rec.reference}-result.pdf`,
                            )
                          }
                          className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </button>
                      ) : rec.resultNote ? (
                        <span className="max-w-[160px] truncate inline-block text-slate-700" title={rec.resultNote}>
                          {rec.resultNote}
                        </span>
                      ) : (
                        <span className="text-slate-400">Pending</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusText status={rec.outcomeLabel || (rec.status === 'succeeded' ? 'Successful' : rec.status)} />
                    </td>
                    {mode === 'attestation' && (
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => void openPreview(rec.reference)}
                          className="rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Details
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer note matching screenshot with SmartVarfy branding */}
      <div className="rounded-xl bg-[#27272A] px-5 py-4 text-center text-white text-xs space-y-1">
        <p className="font-medium">For any inquiry Message Admin on WhatsApp</p>
        <p className="text-slate-300">Copyright © 2026 SmartVarfy. All rights reserved.</p>
      </div>

      {/* Detail Preview Modal */}
      {(loadingPreview || previewRecord) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-[#083D1F] px-5 py-4 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display text-base font-bold">
                  {previewRecord?.serviceType || 'Loading submission…'}
                </h3>
                {previewRecord && (
                  <p className="text-xs font-mono text-white/80">{previewRecord.reference}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                aria-label="Close preview"
                className="p-1 text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {loadingPreview && !previewRecord ? (
                <div className="py-10 text-center text-slate-500">Loading details…</div>
              ) : previewRecord ? (
                <>
                  <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#EEF6F1] border border-[#C6E0D0] p-3">
                    <div>
                      <span className="block text-[11px] text-slate-500">Status</span>
                      <StatusText status={previewRecord.outcomeLabel || (previewRecord.status === 'succeeded' ? 'Successful' : previewRecord.status)} />
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">Amount</span>
                      <strong className="font-mono text-[#083D1F]">{formatNaira(previewRecord.amountChargedKobo)}</strong>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">NIN</span>
                      <span className="font-mono text-slate-800">{previewRecord.maskedNin}</span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">Tracking ID</span>
                      <span className="font-mono text-slate-800">{previewRecord.trackingId || 'Not assigned yet'}</span>
                    </div>
                  </div>

                  {previewRecord.resultNote && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                      <p className="font-bold text-[11px] uppercase tracking-wide">Admin Result Note</p>
                      <p className="mt-1">{previewRecord.resultNote}</p>
                    </div>
                  )}

                  {previewRecord.hasResultFile && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleDownloadFile(
                          `/api/customer/nin-modification/records/${encodeURIComponent(previewRecord.reference)}/result-file`,
                          previewRecord.resultFileName || `${previewRecord.reference}-result.pdf`,
                        )
                      }
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0D5C2F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0A4B26]"
                    >
                      <Download className="w-4 h-4" />
                      Download Result Document ({previewRecord.resultFileName || 'file'})
                    </button>
                  )}

                  <div className="space-y-1.5">
                    <p className="font-bold text-slate-800">Submitted Details</p>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {Object.entries(previewRecord.fields).map(([k, v]) =>
                        v ? (
                          <div key={k} className="px-3 py-2 flex justify-between gap-4">
                            <span className="text-slate-500">{prettyFieldLabel(k)}</span>
                            <span className="font-medium text-slate-900 text-right">{v}</span>
                          </div>
                        ) : null,
                      )}
                      {previewRecord.requestAffidavitAssistance && (
                        <div className="px-3 py-2 flex justify-between gap-4 bg-amber-50/70">
                          <span className="text-amber-800">Declaration of Age Assistance</span>
                          <span className="font-semibold text-amber-900">Requested (+{formatNinModPrice(affidavitFeeKobo)})</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {previewRecord.attachments.length > 0 && (
                    <div className="space-y-2">
                      <p className="font-bold text-slate-800">Your Uploaded Documents</p>
                      {previewRecord.attachments.map((att) => (
                        <button
                          key={att.index}
                          type="button"
                          onClick={() =>
                            void handleDownloadFile(
                              `/api/customer/nin-modification/records/${encodeURIComponent(previewRecord.reference)}/files/${att.index}`,
                              att.fileName,
                            )
                          }
                          className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{att.fileName}</p>
                            <p className="text-[11px] text-slate-500">{att.fieldLabel} · {formatFileSize(att.sizeBytes)}</p>
                          </div>
                          <Download className="w-4 h-4 text-[#0D5C2F] shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
