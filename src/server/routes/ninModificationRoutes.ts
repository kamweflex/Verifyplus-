import { Router, type Response } from 'express';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  notifications,
  users,
  verificationRequests,
  verificationResults,
  verificationServices,
  wallets,
  walletTransactions,
} from '../../db/schema.ts';
import { ensureSystemSeeded } from '../../db/seed.ts';
import { requireAdmin, requireAuth, type AuthRequest } from '../auth.ts';
import { createNotification, writeAuditLog } from '../audit.ts';
import { sendEmail } from '../mailer.ts';
import {
  decryptSecret,
  encryptSecret,
  generateReference,
  hmacIdentifier,
  maskIdentifier,
  verifyPassword,
} from '../crypto.ts';
import { createRateLimiter } from '../rateLimit.ts';
import {
  ALL_NIN_MOD_OPTIONS,
  MAX_NIN_MOD_TOTAL_BYTES,
  findNinModOption,
  type NinModMode,
  type NinModRecordDetail,
  type NinModRecordSummary,
} from '../../lib/ninModification.ts';
import {
  loadNinModPricing,
  ninModPricingUpdateSchema,
  saveNinModPricing,
  validateUploadedDocument,
  type ValidatedDocument,
} from '../ninModificationConfig.ts';

interface StoredNinModPayload {
  recordKind: 'nin_modification';
  mode: NinModMode;
  serviceKey: string;
  serviceLabel: string;
  nin: string;
  fields: Record<string, string>;
  requestAffidavitAssistance: boolean;
  trackingId: string;
  resultNote: string;
  attachments: ValidatedDocument[];
  resultFile: ValidatedDocument | null;
}

interface WalletMetaNinMod {
  mode: NinModMode;
  serviceKey: string;
  serviceLabel: string;
  trackingId?: string;
  hasAttachments?: boolean;
  attachmentCount?: number;
  hasResultFile?: boolean;
  resultFileName?: string | null;
  resultNote?: string;
  requestAffidavitAssistance?: boolean;
}

const ninModSubmitLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  message: 'Too many submission attempts. Please pause briefly and try again.',
});

const ninModPinLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  maxRequests: 10,
  keyFn: (req) => `ninmod-pin:${(req as AuthRequest).authUser?.id ?? req.ip}`,
  message: 'Too many incorrect PIN attempts. Please wait 5 minutes before trying again.',
});

const uploadFileInputSchema = z.object({
  fieldLabel: z.string().trim().min(1).max(80).default('Supporting Document'),
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().max(100).optional(),
  dataBase64: z.string().min(16),
});

const submitNinModSchema = z.object({
  mode: z.enum(['standard', 'dob_gap', 'attestation', 'delink_mod', 'self_unlinking']),
  serviceKey: z.string().trim().min(1).max(40),
  nin: z.string().trim().regex(/^\d{11}$/, 'Enter a valid 11-digit NIN number.'),
  fields: z.record(z.string().max(60), z.string().max(400)).default({}),
  agreeNoExistingSelfService: z.boolean().optional().default(false),
  requestAffidavitAssistance: z.boolean().optional().default(false),
  attachments: z.array(uploadFileInputSchema).max(2, 'You can upload up to 2 files per request.').default([]),
  transactionPin: z.string().trim().regex(/^\d{4}$/, 'Enter your 4-digit Transaction PIN.'),
  idempotencyKey: z.string().trim().min(8).max(120),
});

function sanitizeFields(raw: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const cleanKey = k.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 50);
    if (!cleanKey) continue;
    out[cleanKey] = String(v ?? '').trim().slice(0, 400);
  }
  return out;
}

function requireField(fields: Record<string, string>, key: string, label: string): string | null {
  const val = (fields[key] || '').trim();
  return val.length >= 1 ? null : `${label} is required.`;
}

function validateModeFields(
  mode: NinModMode,
  serviceKey: string,
  fields: Record<string, string>,
  agreeNoExistingSelfService: boolean,
  requestAffidavitAssistance: boolean,
  attachments: ValidatedDocument[],
): string | null {
  const opt = findNinModOption(serviceKey);
  if (!opt || opt.mode !== mode) {
    return 'Selected modification type is invalid.';
  }

  if (mode === 'standard' || mode === 'delink_mod') {
    if (mode === 'standard' && !agreeNoExistingSelfService) {
      return 'Please confirm that this submission does not already have an existing account on self service.';
    }
    if (opt.hasDob) {
      const err = requireField(fields, 'newDob', 'New Date of Birth');
      if (err) return err;
      if (attachments.length === 0) {
        return 'Please upload your Attestation Certificate (PDF, JPG, PNG, or another image format).';
      }
    }
    if (opt.hasName) {
      const sErr = requireField(fields, 'newSurname', 'New Surname');
      if (sErr) return sErr;
      const fErr = requireField(fields, 'newFirstName', 'New First Name');
      if (fErr) return fErr;
    }
    if (opt.hasPhone) {
      const phone = (fields['newPhone'] || '').replace(/\D/g, '');
      if (phone.length < 10 || phone.length > 14) {
        return 'Enter a valid new phone number.';
      }
      fields['newPhone'] = phone;
    }
    if (opt.hasAddress) {
      for (const [k, label] of [
        ['newAddress', 'New Address'],
        ['newState', 'New State'],
        ['newLga', 'New LGA'],
        ['newTown', 'New Town'],
        ['newCity', 'New City'],
        ['newPostalCode', 'New Postal Code'],
      ] as const) {
        const err = requireField(fields, k, label);
        if (err) return err;
      }
    }
    if (opt.hasGender) {
      const gender = (fields['newGender'] || '').trim();
      if (!['Male', 'Female'].includes(gender)) {
        return 'Please select a new gender (Male or Female).';
      }
    }
  } else if (mode === 'dob_gap') {
    for (const [k, label] of [
      ['fullName', 'Full Name'],
      ['wrongDob', 'Wrong DOB'],
      ['correctDob', 'Correct DOB'],
      ['lga', 'LGA'],
      ['placeOfBirth', 'Place of Birth / Village'],
      ['motherFullName', "Customer Mother's Full Name"],
      ['fatherFullName', "Customer Father's Full Name"],
    ] as const) {
      const err = requireField(fields, k, label);
      if (err) return err;
    }
  } else if (mode === 'attestation') {
    for (const [k, label] of [
      ['firstName', 'Firstname'],
      ['surname', 'Surname'],
      ['newDob', 'New DOB'],
      ['stateOfOrigin', 'State of Origin'],
      ['lgaOfOrigin', 'LGA of Origin'],
      ['townOfOrigin', 'Town of Origin'],
      ['stateOfBirth', 'State of Birth'],
      ['lgaOfBirth', 'LGA of Birth'],
      ['placeOfBirth', 'Place of Birth'],
      ['stateOfResidence', 'State of Residence'],
      ['lgaOfResidence', 'LGA of Residence'],
      ['townOfResidence', 'Town of Residence'],
      ['residenceAddress', 'Residence Address'],
      ['maritalStatus', 'Marital Status'],
      ['educationLevel', 'Highest Level of Education'],
      ['occupation', 'Occupation'],
      ['religion', 'Religion'],
      ['fatherSurname', "Father's Surname"],
      ['fatherFirstName', "Father's First Name"],
      ['fatherStateOfOrigin', "Father's State of Origin"],
      ['fatherLgaOfOrigin', "Father's LGA of Origin"],
      ['fatherTownOfOrigin', "Father's Town of Origin"],
      ['motherSurname', "Mother's Surname"],
      ['motherFirstName', "Mother's First Name"],
      ['motherMaidenName', "Mother's Maiden Name"],
      ['motherStateOfOrigin', "Mother's State of Origin"],
      ['motherLgaOfOrigin', "Mother's LGA of Origin"],
      ['motherTownOfOrigin', "Mother's Town of Origin"],
    ] as const) {
      const err = requireField(fields, k, label);
      if (err) return err;
    }
    if (!requestAffidavitAssistance && attachments.length === 0) {
      return 'Please upload your Age Declaration / Court Affidavit, or tick the box to request assistance for ₦2,000.';
    }
  } else if (mode === 'self_unlinking') {
    const email = (fields['email'] || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'Enter a valid email address for delinking or recovery.';
    }
    fields['email'] = email.toLowerCase();
  }

  return null;
}

function extractNinModMeta(metaJson: unknown): WalletMetaNinMod | null {
  if (!metaJson || typeof metaJson !== 'object' || Array.isArray(metaJson)) return null;
  const obj = metaJson as Record<string, unknown>;
  const inner = obj['ninMod'];
  if (!inner || typeof inner !== 'object' || Array.isArray(inner)) return null;
  const m = inner as Record<string, unknown>;
  const mode: NinModMode =
    m['mode'] === 'dob_gap' ||
    m['mode'] === 'attestation' ||
    m['mode'] === 'delink_mod' ||
    m['mode'] === 'self_unlinking'
      ? m['mode']
      : 'standard';
  return {
    mode,
    serviceKey: typeof m['serviceKey'] === 'string' ? m['serviceKey'] : '',
    serviceLabel: typeof m['serviceLabel'] === 'string' ? m['serviceLabel'] : 'NIN Modification',
    trackingId: typeof m['trackingId'] === 'string' ? m['trackingId'] : '',
    hasAttachments: Boolean(m['hasAttachments']),
    attachmentCount: Number(m['attachmentCount'] || 0),
    hasResultFile: Boolean(m['hasResultFile']),
    resultFileName: typeof m['resultFileName'] === 'string' ? m['resultFileName'] : null,
    resultNote: typeof m['resultNote'] === 'string' ? m['resultNote'] : '',
    requestAffidavitAssistance: Boolean(m['requestAffidavitAssistance']),
  };
}

function computeOutcomeLabel(
  status: string,
  providerStatus: string | null | undefined,
): 'Pending' | 'Processing' | 'Successful' | 'Failed' | 'Rejected' {
  const s = (status || '').toLowerCase();
  const ps = (providerStatus || '').toUpperCase();
  if (s === 'succeeded') return 'Successful';
  if (s === 'processing') return 'Processing';
  if (s === 'failed') {
    return ps === 'FAILED' ? 'Failed' : 'Rejected';
  }
  return 'Pending';
}

function mapSummaryRow(row: {
  id: number;
  reference: string;
  customerEmail?: string;
  customerName?: string;
  maskedIdentifier: string;
  slipType: string | null;
  verificationMethod: string | null;
  amountChargedKobo: number;
  status: string;
  providerStatus?: string | null;
  providerReference: string | null;
  errorMessage: string | null;
  metadataJson: unknown;
  isRefunded: boolean;
  createdAt: Date;
  completedAt: Date | null;
}): NinModRecordSummary {
  const meta = extractNinModMeta(row.metadataJson);
  const opt = findNinModOption(meta?.serviceKey || row.slipType || '');
  const mode: NinModMode =
    meta?.mode ||
    (row.verificationMethod === 'dob_gap' ||
    row.verificationMethod === 'attestation' ||
    row.verificationMethod === 'delink_mod' ||
    row.verificationMethod === 'self_unlinking'
      ? row.verificationMethod
      : 'standard');

  return {
    id: row.id,
    reference: row.reference,
    customerEmail: row.customerEmail,
    customerName: row.customerName,
    maskedNin: row.maskedIdentifier,
    mode,
    serviceKey: meta?.serviceKey || row.slipType || '',
    serviceType: meta?.serviceLabel || opt?.label || 'NIN Modification',
    trackingId: meta?.trackingId || row.providerReference || `NMT-${row.reference.replace(/^NT-VER-/, '')}`,
    amountChargedKobo: row.amountChargedKobo,
    isRefunded: Boolean(row.isRefunded),
    status: row.status,
    providerStatus: row.providerStatus || undefined,
    outcomeLabel: computeOutcomeLabel(row.status, row.providerStatus),
    hasAttachments: Boolean(meta?.hasAttachments),
    attachmentCount: Number(meta?.attachmentCount || 0),
    hasResultFile: Boolean(meta?.hasResultFile),
    resultFileName: meta?.resultFileName || null,
    resultNote: meta?.resultNote || row.errorMessage || '',
    requestAffidavitAssistance: Boolean(meta?.requestAffidavitAssistance),
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

async function getNinModServiceRow() {
  await ensureSystemSeeded();
  const [svc] = await db
    .select()
    .from(verificationServices)
    .where(eq(verificationServices.code, 'nin_modification'))
    .limit(1);
  return svc ?? null;
}

function parseStoredPayload(encrypted: string | null | undefined): StoredNinModPayload | null {
  if (!encrypted) return null;
  const plain = decryptSecret(encrypted);
  if (!plain) return null;
  try {
    return JSON.parse(plain) as StoredNinModPayload;
  } catch {
    return null;
  }
}

const INLINE_PREVIEW_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
]);

function sendSafeDocumentDownload(res: Response, doc: ValidatedDocument, inline = false) {
  const buffer = Buffer.from(doc.base64Data, 'base64');
  const safeInline = inline && INLINE_PREVIEW_MIMES.has(doc.mimeType);
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader(
    'Content-Disposition',
    `${safeInline ? 'inline' : 'attachment'}; filename="${doc.fileName.replace(/["\r\n]/g, '')}"`,
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Length', String(buffer.length));
  res.send(buffer);
}

// ======================= CUSTOMER ROUTER =======================
export const ninModCustomerRouter = Router();

ninModCustomerRouter.get('/catalog', requireAuth, async (_req, res) => {
  try {
    const pricing = await loadNinModPricing();
    res.json({
      ok: true,
      pricesKobo: pricing.pricesKobo,
      affidavitAssistanceFeeKobo: pricing.affidavitAssistanceFeeKobo,
      updatedAt: pricing.updatedAt,
    });
  } catch (error) {
    console.error('NIN mod catalog error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to load NIN modification pricing.' });
  }
});

ninModCustomerRouter.get('/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const svc = await getNinModServiceRow();
    if (!svc) {
      res.json({ ok: true, records: [] });
      return;
    }
    const modeFilter = String(req.query.mode || 'all').trim();
    const rows = await db
      .select({
        id: verificationRequests.id,
        reference: verificationRequests.reference,
        maskedIdentifier: verificationRequests.maskedIdentifier,
        slipType: verificationRequests.slipType,
        verificationMethod: verificationRequests.verificationMethod,
        amountChargedKobo: verificationRequests.amountChargedKobo,
        status: verificationRequests.status,
        providerStatus: verificationRequests.providerStatus,
        providerReference: verificationRequests.providerReference,
        errorMessage: verificationRequests.errorMessage,
        metadataJson: walletTransactions.metadataJson,
        isRefunded: sql<boolean>`exists (select 1 from wallet_transactions wt where wt.idempotency_key = 'admin-refund:' || ${verificationRequests.reference} or wt.idempotency_key = 'ninmod-refund:' || ${verificationRequests.reference})`,
        createdAt: verificationRequests.createdAt,
        completedAt: verificationRequests.completedAt,
      })
      .from(verificationRequests)
      .leftJoin(walletTransactions, eq(verificationRequests.walletTransactionId, walletTransactions.id))
      .where(
        and(
          eq(verificationRequests.userId, req.authUser!.id),
          eq(verificationRequests.serviceId, svc.id),
        ),
      )
      .orderBy(desc(verificationRequests.createdAt))
      .limit(100);

    const mapped = rows
      .map(mapSummaryRow)
      .filter((r) => modeFilter === 'all' || r.mode === modeFilter);

    res.json({ ok: true, records: mapped });
  } catch (error) {
    console.error('NIN mod customer history error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to load modification history.' });
  }
});

ninModCustomerRouter.get('/records/:reference', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reference = String(req.params.reference || '').trim();
    const svc = await getNinModServiceRow();
    if (!svc || !reference) {
      res.status(404).json({ error: 'Modification record not found.' });
      return;
    }

    const [row] = await db
      .select({
        id: verificationRequests.id,
        reference: verificationRequests.reference,
        maskedIdentifier: verificationRequests.maskedIdentifier,
        slipType: verificationRequests.slipType,
        verificationMethod: verificationRequests.verificationMethod,
        amountChargedKobo: verificationRequests.amountChargedKobo,
        status: verificationRequests.status,
        providerStatus: verificationRequests.providerStatus,
        providerReference: verificationRequests.providerReference,
        errorMessage: verificationRequests.errorMessage,
        metadataJson: walletTransactions.metadataJson,
        isRefunded: sql<boolean>`exists (select 1 from wallet_transactions wt where wt.idempotency_key = 'admin-refund:' || ${verificationRequests.reference} or wt.idempotency_key = 'ninmod-refund:' || ${verificationRequests.reference})`,
        authorizedDataEncrypted: verificationResults.authorizedDataEncrypted,
        createdAt: verificationRequests.createdAt,
        completedAt: verificationRequests.completedAt,
      })
      .from(verificationRequests)
      .leftJoin(walletTransactions, eq(verificationRequests.walletTransactionId, walletTransactions.id))
      .leftJoin(verificationResults, eq(verificationRequests.id, verificationResults.requestId))
      .where(
        and(
          eq(verificationRequests.reference, reference),
          eq(verificationRequests.userId, req.authUser!.id),
          eq(verificationRequests.serviceId, svc.id),
        ),
      )
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Modification record not found.' });
      return;
    }

    const summary = mapSummaryRow(row);
    const decrypted = parseStoredPayload(row.authorizedDataEncrypted);

    const detail: NinModRecordDetail = {
      ...summary,
      nin: summary.maskedNin, // Customer history view keeps NIN masked for privacy
      fields: decrypted?.fields || {},
      attachments: (decrypted?.attachments || []).map((a, idx) => ({
        index: idx,
        fieldLabel: a.fieldLabel,
        fileName: a.fileName,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
      })),
      resultFileMime: decrypted?.resultFile?.mimeType || null,
      resultFileSizeBytes: decrypted?.resultFile?.sizeBytes || null,
    };

    res.json({ ok: true, record: detail });
  } catch (error) {
    console.error('NIN mod customer detail error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to load modification details.' });
  }
});

ninModCustomerRouter.get('/records/:reference/files/:fileIndex', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reference = String(req.params.reference || '').trim();
    const fileIndex = Number(req.params.fileIndex);
    if (!Number.isInteger(fileIndex) || fileIndex < 0) {
      res.status(400).json({ error: 'Invalid file index.' });
      return;
    }
    const svc = await getNinModServiceRow();
    if (!svc) {
      res.status(404).json({ error: 'Record not found.' });
      return;
    }

    const [row] = await db
      .select({ authorizedDataEncrypted: verificationResults.authorizedDataEncrypted })
      .from(verificationRequests)
      .innerJoin(verificationResults, eq(verificationRequests.id, verificationResults.requestId))
      .where(
        and(
          eq(verificationRequests.reference, reference),
          eq(verificationRequests.userId, req.authUser!.id),
          eq(verificationRequests.serviceId, svc.id),
        ),
      )
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const decrypted = parseStoredPayload(row.authorizedDataEncrypted);
    const doc = decrypted?.attachments?.[fileIndex];
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    sendSafeDocumentDownload(res, doc, req.query.inline === '1');
  } catch (error) {
    console.error('NIN mod customer file download error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to download document.' });
  }
});

ninModCustomerRouter.get('/records/:reference/result-file', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reference = String(req.params.reference || '').trim();
    const svc = await getNinModServiceRow();
    if (!svc) {
      res.status(404).json({ error: 'Result file not found.' });
      return;
    }

    const [row] = await db
      .select({ authorizedDataEncrypted: verificationResults.authorizedDataEncrypted })
      .from(verificationRequests)
      .innerJoin(verificationResults, eq(verificationRequests.id, verificationResults.requestId))
      .where(
        and(
          eq(verificationRequests.reference, reference),
          eq(verificationRequests.userId, req.authUser!.id),
          eq(verificationRequests.serviceId, svc.id),
        ),
      )
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Result file not found.' });
      return;
    }

    const decrypted = parseStoredPayload(row.authorizedDataEncrypted);
    if (!decrypted?.resultFile) {
      res.status(404).json({ error: 'No result file uploaded for this order yet.' });
      return;
    }

    sendSafeDocumentDownload(res, decrypted.resultFile, req.query.inline === '1');
  } catch (error) {
    console.error('NIN mod customer result download error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to download result file.' });
  }
});

ninModCustomerRouter.post('/submit', requireAuth, ninModSubmitLimiter, ninModPinLimiter, async (req: AuthRequest, res) => {
  const parsed = submitNinModSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid modification request.' });
    return;
  }

  try {
    const svc = await getNinModServiceRow();
    if (!svc || !svc.isEnabled) {
      res.status(400).json({ error: 'NIN Modification service is currently unavailable.' });
      return;
    }

    const {
      mode,
      serviceKey,
      nin,
      agreeNoExistingSelfService,
      requestAffidavitAssistance,
      transactionPin,
      idempotencyKey,
    } = parsed.data;
    const fields = sanitizeFields(parsed.data.fields);

    const opt = findNinModOption(serviceKey);
    if (!opt || opt.mode !== mode) {
      res.status(400).json({ error: 'Selected modification service is invalid.' });
      return;
    }

    // Validate uploaded files via magic-byte inspection
    const verifiedDocs: ValidatedDocument[] = [];
    let totalBytes = 0;
    for (const fileItem of parsed.data.attachments) {
      const check = validateUploadedDocument(fileItem);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      totalBytes += check.doc.sizeBytes;
      if (totalBytes > MAX_NIN_MOD_TOTAL_BYTES) {
        res.status(400).json({ error: 'Combined uploaded documents cannot exceed 8 MB.' });
        return;
      }
      verifiedDocs.push(check.doc);
    }

    const fieldError = validateModeFields(
      mode,
      serviceKey,
      fields,
      agreeNoExistingSelfService,
      requestAffidavitAssistance,
      verifiedDocs,
    );
    if (fieldError) {
      res.status(400).json({ error: fieldError });
      return;
    }

    // Verify customer's 4-digit Transaction PIN
    const [userRow] = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        accountStatus: users.accountStatus,
        transactionPinHash: users.transactionPinHash,
      })
      .from(users)
      .where(eq(users.id, req.authUser!.id))
      .limit(1);

    if (!userRow || userRow.accountStatus !== 'active') {
      res.status(403).json({ error: 'Account is not active.' });
      return;
    }
    if (!userRow.transactionPinHash) {
      res.status(400).json({
        error: 'Set up your 4-digit Transaction PIN under Account & PIN before submitting a modification request.',
      });
      return;
    }
    if (!verifyPassword(transactionPin, userRow.transactionPinHash)) {
      res.status(401).json({ error: 'Incorrect 4-digit Transaction PIN.' });
      return;
    }

    // Server-authoritative price calculation
    const pricing = await loadNinModPricing();
    const basePriceKobo = pricing.pricesKobo[opt.key] ?? opt.defaultPriceKobo;
    const extraFeeKobo =
      mode === 'attestation' && requestAffidavitAssistance ? pricing.affidavitAssistanceFeeKobo : 0;
    const totalChargeKobo = basePriceKobo + extraFeeKobo;
    const requestRef = generateReference('VER');
    const trackingId = `NMT-${requestRef.replace(/^NT-VER-/, '')}`;
    const walletRef = generateReference('WAL');
    const retentionExpiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000); // 180 days

    const payload: StoredNinModPayload = {
      recordKind: 'nin_modification',
      mode,
      serviceKey: opt.key,
      serviceLabel: opt.label,
      nin,
      fields,
      requestAffidavitAssistance: mode === 'attestation' && requestAffidavitAssistance,
      trackingId,
      resultNote: '',
      attachments: verifiedDocs,
      resultFile: null,
    };
    const encryptedPayload = encryptSecret(JSON.stringify(payload));
    const maskedNin = maskIdentifier(nin);
    const ninHash = hmacIdentifier(nin);
    const walletMeta: { ninMod: WalletMetaNinMod } = {
      ninMod: {
        mode,
        serviceKey: opt.key,
        serviceLabel: opt.label,
        trackingId,
        hasAttachments: verifiedDocs.length > 0,
        attachmentCount: verifiedDocs.length,
        hasResultFile: false,
        resultFileName: null,
        resultNote: '',
        requestAffidavitAssistance: mode === 'attestation' && requestAffidavitAssistance,
      },
    };

    const txResult = await db.transaction(async (tx) => {
      // Idempotency guard against duplicate taps/replays
      const [existing] = await tx
        .select({
          reference: verificationRequests.reference,
          status: verificationRequests.status,
          providerReference: verificationRequests.providerReference,
          amountChargedKobo: verificationRequests.amountChargedKobo,
        })
        .from(verificationRequests)
        .where(eq(verificationRequests.idempotencyKey, idempotencyKey))
        .limit(1);

      if (existing) {
        return { duplicate: true as const, reference: existing.reference, trackingId: existing.providerReference || `NMT-${existing.reference.replace(/^NT-VER-/, '')}`, status: existing.status, amountChargedKobo: existing.amountChargedKobo };
      }

      await tx
        .insert(wallets)
        .values({ userId: userRow.id, currency: 'NGN', balanceKobo: 0 })
        .onConflictDoNothing({ target: wallets.userId });

      const locked = await tx.execute(
        sql`SELECT id, balance_kobo, total_spent_kobo FROM wallets WHERE user_id = ${userRow.id} FOR UPDATE`,
      );
      const wRow = locked.rows[0] as { id: number; balance_kobo: number; total_spent_kobo: number };
      if (wRow.balance_kobo < totalChargeKobo) {
        return {
          insufficient: true as const,
          balanceKobo: wRow.balance_kobo,
          requiredKobo: totalChargeKobo,
        };
      }

      const afterKobo = wRow.balance_kobo - totalChargeKobo;
      await tx
        .update(wallets)
        .set({
          balanceKobo: afterKobo,
          totalSpentKobo: wRow.total_spent_kobo + totalChargeKobo,
          version: sql`${wallets.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.id, wRow.id));

      const [walletTx] = await tx
        .insert(walletTransactions)
        .values({
          walletId: wRow.id,
          userId: userRow.id,
          reference: walletRef,
          idempotencyKey: `ninmod:${idempotencyKey}`,
          type: 'debit',
          category: 'verification',
          amountKobo: totalChargeKobo,
          balanceBeforeKobo: wRow.balance_kobo,
          balanceAfterKobo: afterKobo,
          status: 'completed',
          description: `${opt.label} (${requestRef})`,
          metadataJson: walletMeta,
        })
        .returning({ id: walletTransactions.id });

      const [verReq] = await tx
        .insert(verificationRequests)
        .values({
          userId: userRow.id,
          serviceId: svc.id,
          reference: requestRef,
          idempotencyKey,
          walletTransactionId: walletTx.id,
          maskedIdentifier: maskedNin,
          identifierHash: ninHash,
          consentAccepted: true,
          consentPurpose: `${opt.label} (${mode})`,
          consentTimestamp: new Date(),
          slipType: opt.key,
          verificationMethod: mode,
          isRefundable: true,
          status: 'pending',
          environment: 'live',
          amountChargedKobo: totalChargeKobo,
          providerStatus: 'SUBMITTED_FOR_ADMIN',
          providerReference: trackingId,
        })
        .returning({ id: verificationRequests.id, reference: verificationRequests.reference });

      await tx.insert(verificationResults).values({
        requestId: verReq.id,
        userId: userRow.id,
        summaryStatus: 'pending',
        authorizedDataEncrypted: encryptedPayload,
        retentionExpiresAt,
      });

      return {
        duplicate: false as const,
        insufficient: false as const,
        reference: verReq.reference,
        trackingId,
        balanceAfterKobo: afterKobo,
      };
    });

    if ('insufficient' in txResult && txResult.insufficient) {
      res.status(400).json({
        error: `Insufficient wallet balance. You need ₦${(txResult.requiredKobo / 100).toLocaleString('en-NG')} (current balance: ₦${(txResult.balanceKobo / 100).toLocaleString('en-NG')}). Please fund your wallet first.`,
      });
      return;
    }

    if ('duplicate' in txResult && txResult.duplicate) {
      res.status(200).json({
        ok: true,
        duplicate: true,
        reference: txResult.reference,
        trackingId: txResult.trackingId,
        status: txResult.status,
        message: `Your request ${txResult.reference} was already submitted.`,
      });
      return;
    }

    // Notify customer & active admins
    await createNotification({
      userId: userRow.id,
      title: 'NIN Modification Submitted',
      message: `Your ${opt.label} request (${txResult.reference}) for ₦${(totalChargeKobo / 100).toLocaleString('en-NG')} has been received and is pending review.`,
      type: 'info',
    });

    try {
      const adminUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.accountRole, 'admin'));
      if (adminUsers.length > 0) {
        await db.insert(notifications).values(
          adminUsers.map((a) => ({
            userId: a.id,
            title: `New Work Order: ${opt.label}`,
            message: `${userRow.fullName} submitted ${txResult.reference} (₦${(totalChargeKobo / 100).toLocaleString('en-NG')}${verifiedDocs.length > 0 ? `, ${verifiedDocs.length} attachment(s)` : ''}).`,
            type: 'warning',
          })),
        );
      }
    } catch {
      // Non-fatal notification failure
    }

    await writeAuditLog({
      actorUserId: userRow.id,
      actorRole: 'customer',
      action: 'nin_modification.submitted',
      resourceType: 'verification_request',
      resourceId: txResult.reference,
      details: {
        mode,
        serviceKey: opt.key,
        amountChargedKobo: totalChargeKobo,
        attachmentCount: verifiedDocs.length,
        requestAffidavitAssistance: mode === 'attestation' && requestAffidavitAssistance,
      },
      req,
    });

    res.status(201).json({
      ok: true,
      reference: txResult.reference,
      trackingId: 'trackingId' in txResult ? txResult.trackingId : trackingId,
      status: 'pending',
      amountChargedKobo: totalChargeKobo,
      balanceAfterKobo: txResult.balanceAfterKobo,
      message: `${opt.label} submitted successfully (Ref: ${txResult.reference}). Admin will review and update your status and result.`,
    });
  } catch (error) {
    console.error('NIN mod submit error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to submit your modification request right now.' });
  }
});

// ======================= ADMIN ROUTER =======================
export const ninModAdminRouter = Router();

ninModAdminRouter.get('/pricing', requireAdmin('pricing:manage'), async (_req, res) => {
  try {
    const pricing = await loadNinModPricing();
    res.json({ ok: true, pricing, options: ALL_NIN_MOD_OPTIONS });
  } catch (error) {
    console.error('NIN mod admin pricing GET error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to load modification pricing.' });
  }
});

ninModAdminRouter.put('/pricing', requireAdmin('pricing:manage'), async (req: AuthRequest, res) => {
  const parsed = ninModPricingUpdateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid pricing input.' });
    return;
  }
  try {
    const pricing = await saveNinModPricing(parsed.data, req.authUser?.admin?.adminId ?? null);
    await writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.admin?.roleName || 'admin',
      action: 'nin_modification.pricing_updated',
      resourceType: 'nin_mod_pricing',
      resourceId: 'global',
      details: { updatedCount: Object.keys(parsed.data.pricesKobo).length, affidavitAssistanceFeeKobo: pricing.affidavitAssistanceFeeKobo },
      req,
    });
    res.json({ ok: true, pricing });
  } catch (error) {
    console.error('NIN mod admin pricing PUT error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to save modification pricing.' });
  }
});

ninModAdminRouter.get('/counts', requireAdmin('verifications:read'), async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const svc = await getNinModServiceRow();
    const [{ count: deletedCount } = { count: 0 }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(and(
        eq(auditLogs.action, 'nin_modification.deleted'),
        eq(auditLogs.resourceType, 'verification_request'),
      ));
    const deleted = Number(deletedCount || 0);
    const counts = { total: 0, pending: 0, processing: 0, successful: 0, failed: 0, rejected: 0, deleted };
    if (svc) {
      const rows = await db.select({ status: verificationRequests.status, providerStatus: verificationRequests.providerStatus, count: sql<number>`count(*)::int` })
        .from(verificationRequests).where(eq(verificationRequests.serviceId, svc.id))
        .groupBy(verificationRequests.status, verificationRequests.providerStatus);
      for (const row of rows) {
        const amount = Number(row.count || 0); counts.total += amount;
        if (row.status === 'pending' || row.status === 'needs_reconciliation') counts.pending += amount;
        else if (row.status === 'processing') counts.processing += amount;
        else if (row.status === 'succeeded') counts.successful += amount;
        else if (row.status === 'failed' && (row.providerStatus || '').toUpperCase() === 'REJECTED') counts.rejected += amount;
        else if (row.status === 'failed') counts.failed += amount;
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, counts });
  } catch (error) {
    console.error('NIN mod admin counts error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to load modification request counts.' });
  }
});
ninModAdminRouter.get('/', requireAdmin('verifications:read'), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  try {
    const svc = await getNinModServiceRow();
    if (!svc) {
      res.json({ ok: true, records: [] });
      return;
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
    const modeFilter = String(req.query.mode || 'all').trim().toLowerCase();

    const rows = await db
      .select({
        id: verificationRequests.id,
        reference: verificationRequests.reference,
        customerEmail: users.email,
        customerName: users.fullName,
        maskedIdentifier: verificationRequests.maskedIdentifier,
        slipType: verificationRequests.slipType,
        verificationMethod: verificationRequests.verificationMethod,
        amountChargedKobo: verificationRequests.amountChargedKobo,
        status: verificationRequests.status,
        providerStatus: verificationRequests.providerStatus,
        providerReference: verificationRequests.providerReference,
        errorMessage: verificationRequests.errorMessage,
        metadataJson: walletTransactions.metadataJson,
        isRefunded: sql<boolean>`exists (select 1 from wallet_transactions wt where wt.idempotency_key = 'admin-refund:' || ${verificationRequests.reference} or wt.idempotency_key = 'ninmod-refund:' || ${verificationRequests.reference})`,
        createdAt: verificationRequests.createdAt,
        completedAt: verificationRequests.completedAt,
      })
      .from(verificationRequests)
      .innerJoin(users, eq(verificationRequests.userId, users.id))
      .leftJoin(walletTransactions, eq(verificationRequests.walletTransactionId, walletTransactions.id))
      .where(eq(verificationRequests.serviceId, svc.id))
      .orderBy(desc(verificationRequests.createdAt))
      .limit(200);

    const mapped = rows
      .map(mapSummaryRow)
      .filter((r) => {
        if (modeFilter !== 'all' && r.mode !== modeFilter) return false;
        if (statusFilter === 'rejected' && !(r.status === 'failed' && r.outcomeLabel === 'Rejected')) return false;
        if (statusFilter === 'failed' && !(r.status === 'failed' && r.outcomeLabel === 'Failed')) return false;
        if (statusFilter !== 'all' && statusFilter !== 'failed' && statusFilter !== 'rejected' && r.status !== statusFilter) return false;
        if (q) {
          const hay = `${r.reference} ${r.customerEmail || ''} ${r.customerName || ''} ${r.serviceType} ${r.trackingId}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    res.json({ ok: true, records: mapped });
  } catch (error) {
    console.error('NIN mod admin list error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to load modification submissions.' });
  }
});

ninModAdminRouter.get('/:reference', requireAdmin('verifications:read'), async (req: AuthRequest, res) => {
  try {
    const reference = String(req.params.reference || '').trim();
    const svc = await getNinModServiceRow();
    if (!svc || !reference) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    const [row] = await db
      .select({
        id: verificationRequests.id,
        reference: verificationRequests.reference,
        customerEmail: users.email,
        customerName: users.fullName,
        maskedIdentifier: verificationRequests.maskedIdentifier,
        slipType: verificationRequests.slipType,
        verificationMethod: verificationRequests.verificationMethod,
        amountChargedKobo: verificationRequests.amountChargedKobo,
        status: verificationRequests.status,
        providerStatus: verificationRequests.providerStatus,
        providerReference: verificationRequests.providerReference,
        errorMessage: verificationRequests.errorMessage,
        metadataJson: walletTransactions.metadataJson,
        isRefunded: sql<boolean>`exists (select 1 from wallet_transactions wt where wt.idempotency_key = 'admin-refund:' || ${verificationRequests.reference} or wt.idempotency_key = 'ninmod-refund:' || ${verificationRequests.reference})`,
        authorizedDataEncrypted: verificationResults.authorizedDataEncrypted,
        createdAt: verificationRequests.createdAt,
        completedAt: verificationRequests.completedAt,
      })
      .from(verificationRequests)
      .innerJoin(users, eq(verificationRequests.userId, users.id))
      .leftJoin(walletTransactions, eq(verificationRequests.walletTransactionId, walletTransactions.id))
      .leftJoin(verificationResults, eq(verificationRequests.id, verificationResults.requestId))
      .where(and(eq(verificationRequests.reference, reference), eq(verificationRequests.serviceId, svc.id)))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    const summary = mapSummaryRow(row);
    const decrypted = parseStoredPayload(row.authorizedDataEncrypted);

    await writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.admin?.roleName || 'admin',
      action: 'nin_modification.viewed_detail',
      resourceType: 'verification_request',
      resourceId: reference,
      details: { hasAttachments: summary.hasAttachments },
      req,
    });

    const detail: NinModRecordDetail = {
      ...summary,
      nin: decrypted?.nin || summary.maskedNin,
      fields: decrypted?.fields || {},
      attachments: (decrypted?.attachments || []).map((a, idx) => ({
        index: idx,
        fieldLabel: a.fieldLabel,
        fileName: a.fileName,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
      })),
      resultFileMime: decrypted?.resultFile?.mimeType || null,
      resultFileSizeBytes: decrypted?.resultFile?.sizeBytes || null,
    };

    res.json({ ok: true, record: detail });
  } catch (error) {
    console.error('NIN mod admin detail error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to load submission details.' });
  }
});

ninModAdminRouter.get('/:reference/files/:fileIndex', requireAdmin('verifications:read'), async (req, res) => {
  try {
    const reference = String(req.params.reference || '').trim();
    const fileIndex = Number(req.params.fileIndex);
    if (!Number.isInteger(fileIndex) || fileIndex < 0) {
      res.status(400).json({ error: 'Invalid file index.' });
      return;
    }
    const svc = await getNinModServiceRow();
    if (!svc) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    const [row] = await db
      .select({ authorizedDataEncrypted: verificationResults.authorizedDataEncrypted })
      .from(verificationRequests)
      .innerJoin(verificationResults, eq(verificationRequests.id, verificationResults.requestId))
      .where(and(eq(verificationRequests.reference, reference), eq(verificationRequests.serviceId, svc.id)))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const decrypted = parseStoredPayload(row.authorizedDataEncrypted);
    const doc = decrypted?.attachments?.[fileIndex];
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    sendSafeDocumentDownload(res, doc, req.query.inline === '1');
  } catch (error) {
    console.error('NIN mod admin file download error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to download document.' });
  }
});

ninModAdminRouter.get('/:reference/result-file', requireAdmin('verifications:read'), async (req, res) => {
  try {
    const reference = String(req.params.reference || '').trim();
    const svc = await getNinModServiceRow();
    if (!svc) {
      res.status(404).json({ error: 'Result file not found.' });
      return;
    }

    const [row] = await db
      .select({ authorizedDataEncrypted: verificationResults.authorizedDataEncrypted })
      .from(verificationRequests)
      .innerJoin(verificationResults, eq(verificationRequests.id, verificationResults.requestId))
      .where(and(eq(verificationRequests.reference, reference), eq(verificationRequests.serviceId, svc.id)))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Result file not found.' });
      return;
    }

    const decrypted = parseStoredPayload(row.authorizedDataEncrypted);
    if (!decrypted?.resultFile) {
      res.status(404).json({ error: 'No result file attached.' });
      return;
    }

    sendSafeDocumentDownload(res, decrypted.resultFile, req.query.inline === '1');
  } catch (error) {
    console.error('NIN mod admin result download error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to download result file.' });
  }
});

const adminUpdateSchema = z.object({
  status: z.enum(['pending', 'processing', 'succeeded', 'failed']),
  outcome: z.enum(['successful', 'failed', 'rejected']).optional(),
  trackingId: z.string().trim().max(120).optional(),
  resultNote: z.string().trim().max(500).optional(),
  resultFile: uploadFileInputSchema.nullable().optional(),
  refundCustomer: z.boolean().optional().default(false),
  confirmStatusChange: z.boolean().optional().default(false),
});

ninModAdminRouter.patch('/:reference', requireAdmin('verifications:read'), async (req: AuthRequest, res) => {
  const parsed = adminUpdateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
    return;
  }

  try {
    const reference = String(req.params.reference || '').trim();
    const svc = await getNinModServiceRow();
    if (!svc || !reference) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    let validatedResultFile: ValidatedDocument | null | undefined = undefined;
    if (parsed.data.resultFile) {
      const check = validateUploadedDocument({
        fieldLabel: 'Result Document',
        fileName: parsed.data.resultFile.fileName,
        mimeType: parsed.data.resultFile.mimeType,
        dataBase64: parsed.data.resultFile.dataBase64,
      });
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      validatedResultFile = check.doc;
    }

    const [row] = await db
      .select({
        reqId: verificationRequests.id,
        userId: verificationRequests.userId,
        customerEmail: users.email,
        customerName: users.fullName,
        walletTxId: verificationRequests.walletTransactionId,
        amountChargedKobo: verificationRequests.amountChargedKobo,
        currentStatus: verificationRequests.status,
        currentTrackingId: verificationRequests.providerReference,
        currentNote: verificationRequests.errorMessage,
        metadataJson: walletTransactions.metadataJson,
        resultId: verificationResults.id,
        authorizedDataEncrypted: verificationResults.authorizedDataEncrypted,
      })
      .from(verificationRequests)
      .innerJoin(users, eq(verificationRequests.userId, users.id))
      .leftJoin(walletTransactions, eq(verificationRequests.walletTransactionId, walletTransactions.id))
      .leftJoin(verificationResults, eq(verificationRequests.id, verificationResults.requestId))
      .where(and(eq(verificationRequests.reference, reference), eq(verificationRequests.serviceId, svc.id)))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    if (row.currentStatus === 'succeeded' && parsed.data.status !== 'succeeded' && !parsed.data.confirmStatusChange) {
      res.status(409).json({ error: 'This request is already marked Successful. Confirm explicitly before changing its status.', confirmationRequired: true });
      return;
    }

    const nextTrackingId = parsed.data.trackingId !== undefined ? parsed.data.trackingId : (row.currentTrackingId || '');
    const nextResultNote = parsed.data.resultNote !== undefined ? parsed.data.resultNote : (row.currentNote || '');
    const nextProviderStatus =
      parsed.data.status === 'succeeded'
        ? 'SUCCESSFUL'
        : parsed.data.status === 'failed'
          ? parsed.data.outcome === 'failed'
            ? 'FAILED'
            : 'REJECTED'
          : parsed.data.status === 'processing'
            ? 'PROCESSING'
            : 'PENDING';

    let refunded = false;
    let serviceLabel = 'NIN Modification';

    await db.transaction(async (tx) => {
      let nextResultFileName: string | null = null;
      let hasResultFile = false;

      if (row.resultId && row.authorizedDataEncrypted) {
        const decrypted = parseStoredPayload(row.authorizedDataEncrypted);
        if (decrypted) {
          serviceLabel = decrypted.serviceLabel || serviceLabel;
          decrypted.trackingId = nextTrackingId;
          decrypted.resultNote = nextResultNote;
          if (validatedResultFile !== undefined) {
            decrypted.resultFile = validatedResultFile;
          }
          hasResultFile = Boolean(decrypted.resultFile);
          nextResultFileName = decrypted.resultFile?.fileName || null;

          await tx
            .update(verificationResults)
            .set({
              summaryStatus: parsed.data.status,
              authorizedDataEncrypted: encryptSecret(JSON.stringify(decrypted)),
            })
            .where(eq(verificationResults.id, row.resultId));
        }
      }

      const isTerminal = parsed.data.status === 'succeeded' || parsed.data.status === 'failed';
      await tx
        .update(verificationRequests)
        .set({
          status: parsed.data.status,
          providerReference: nextTrackingId || null,
          providerStatus: nextProviderStatus,
          errorMessage: nextResultNote || null,
          completedAt: isTerminal ? new Date() : null,
        })
        .where(eq(verificationRequests.id, row.reqId));

      if (row.walletTxId) {
        const existingMeta =
          row.metadataJson && typeof row.metadataJson === 'object' && !Array.isArray(row.metadataJson)
            ? (row.metadataJson as Record<string, unknown>)
            : {};
        const prevNinMod = extractNinModMeta(existingMeta);
        await tx
          .update(walletTransactions)
          .set({
            metadataJson: {
              ...existingMeta,
              ninMod: {
                ...(prevNinMod || { mode: 'standard', serviceKey: '', serviceLabel }),
                trackingId: nextTrackingId,
                resultNote: nextResultNote,
                hasResultFile:
                  validatedResultFile !== undefined
                    ? hasResultFile
                    : Boolean(prevNinMod?.hasResultFile || hasResultFile),
                resultFileName:
                  validatedResultFile !== undefined
                    ? nextResultFileName
                    : (nextResultFileName ?? prevNinMod?.resultFileName ?? null),
              },
            },
          })
          .where(eq(walletTransactions.id, row.walletTxId));
      }

      // Optional idempotent automatic refund when rejecting/failing a work order
      if (parsed.data.status === 'failed' && parsed.data.refundCustomer) {
        const idempKey = `ninmod-refund:${reference}`;
        const existingRefund = await tx
          .select({ id: walletTransactions.id })
          .from(walletTransactions)
          .where(or(
            eq(walletTransactions.idempotencyKey, idempKey),
            eq(walletTransactions.idempotencyKey, `admin-refund:${reference}`),
          ))
          .limit(1);

        if (existingRefund.length === 0) {
          await tx
            .insert(wallets)
            .values({ userId: row.userId, currency: 'NGN', balanceKobo: 0 })
            .onConflictDoNothing({ target: wallets.userId });
          const locked = await tx.execute(
            sql`SELECT id, balance_kobo, total_spent_kobo FROM wallets WHERE user_id = ${row.userId} FOR UPDATE`,
          );
          const wRow = locked.rows[0] as { id: number; balance_kobo: number; total_spent_kobo: number };
          const afterKobo = wRow.balance_kobo + row.amountChargedKobo;
          await tx
            .update(wallets)
            .set({
              balanceKobo: afterKobo,
              totalSpentKobo: Math.max(0, wRow.total_spent_kobo - row.amountChargedKobo),
              version: sql`${wallets.version} + 1`,
              updatedAt: new Date(),
            })
            .where(eq(wallets.id, wRow.id));

          await tx.insert(walletTransactions).values({
            walletId: wRow.id,
            userId: row.userId,
            reference: generateReference('REF'),
            idempotencyKey: idempKey,
            type: 'refund',
            category: 'refund',
            amountKobo: row.amountChargedKobo,
            balanceBeforeKobo: wRow.balance_kobo,
            balanceAfterKobo: afterKobo,
            status: 'completed',
            description: `Refund for ${serviceLabel} (${reference})`,
          });
          refunded = true;
        }
      }
    });

    const statusLabel = computeOutcomeLabel(parsed.data.status, nextProviderStatus);

    await createNotification({
      userId: row.userId,
      title: `Modification Update: ${statusLabel}`,
      message: `${serviceLabel} (${reference}) is now ${statusLabel}.${nextTrackingId ? ` Tracking ID: ${nextTrackingId}.` : ''}${nextResultNote ? ` Note: ${nextResultNote}` : ''}${refunded ? ` ₦${(row.amountChargedKobo / 100).toLocaleString('en-NG')} has been refunded to your wallet.` : ''}`,
      type: parsed.data.status === 'succeeded' ? 'success' : parsed.data.status === 'failed' ? 'warning' : 'info',
    });

    // Send a customer email only for terminal outcomes, and only when the status changes.
    if ((parsed.data.status === 'succeeded' || parsed.data.status === 'failed') && row.currentStatus !== parsed.data.status) {
      const email = (row.customerEmail || '').trim();
      if (email) {
        const safe = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        const isSuccessful = parsed.data.status === 'succeeded';
        const subject = `Verify Plus NIN Modification: ${statusLabel} (${reference})`;
        const lines = [
          `Hello ${row.customerName || 'Customer'},`,
          '',
          `Your ${serviceLabel} request has been marked ${statusLabel.toLowerCase()}.`,
          `Request reference: ${reference}`,
          `Tracking ID: ${nextTrackingId || 'Not provided'}`,
          ...(nextResultNote ? [`Admin note: ${nextResultNote}`] : []),
          ...(refunded ? [`Refund: ₦${(row.amountChargedKobo / 100).toLocaleString('en-NG')} has been returned to your Verify Plus wallet.`] : []),
          ...(isSuccessful ? ['Sign in to Verify Plus and open NIN Modification History to download your result document if one has been attached.'] : []),
          '',
          '— Verify Plus',
        ];
        const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0f172a;line-height:1.6"><div style="background:#083D1F;color:#fff;padding:18px 22px"><h2 style="margin:0">Verify Plus</h2></div><div style="padding:22px;border:1px solid #e2e8f0"><p>Hello ${safe(row.customerName || 'Customer')},</p><p>Your <strong>${safe(serviceLabel)}</strong> request has been marked <strong>${safe(statusLabel)}</strong>.</p><p>Request reference: <strong>${safe(reference)}</strong><br/>Tracking ID: <strong>${safe(nextTrackingId || 'Not provided')}</strong></p>${nextResultNote ? `<p>Admin note: ${safe(nextResultNote)}</p>` : ''}${refunded ? `<p>Refund: ₦${(row.amountChargedKobo / 100).toLocaleString('en-NG')} has been returned to your Verify Plus wallet.</p>` : ''}${isSuccessful ? '<p>Sign in to Verify Plus and open NIN Modification History to download your result document if one has been attached.</p>' : ''}<p>— Verify Plus</p></div></div>`;
        const sent = await sendEmail({ to: email, subject, text: lines.join('\n'), html });
        if (!sent.delivered) console.error('NIN modification customer email not delivered:', sent.reason || sent.provider);
      }
    }

    await writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.admin?.roleName || 'admin',
      action: 'nin_modification.updated',
      resourceType: 'verification_request',
      resourceId: reference,
      details: {
        status: parsed.data.status,
        outcome: statusLabel,
        hasTrackingId: Boolean(nextTrackingId),
        uploadedResultFile: Boolean(validatedResultFile),
        refunded,
      },
      req,
    });

    res.json({
      ok: true,
      refunded,
      status: parsed.data.status,
      providerStatus: nextProviderStatus,
      outcomeLabel: statusLabel,
      message: `Updated ${reference} to ${statusLabel}${refunded ? ' and refunded customer wallet.' : '.'}`,
    });
  } catch (error) {
    console.error('NIN mod admin update error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to update modification record.' });
  }
});

 
// Permanently delete a NIN Modification request. This does not issue a wallet refund.
const deleteNinModRequest = async (req: AuthRequest, res: Response) => {
  const reference = String(req.params.reference || '').trim();
  if (!reference || reference.length > 100) {
    res.status(400).json({ error: 'Invalid request reference.' });
    return;
  }
  try {
    const svc = await getNinModServiceRow();
    if (!svc) {
      res.status(404).json({ error: 'NIN Modification service was not found.' });
      return;
    }
    const [row] = await db
      .select({
        id: verificationRequests.id,
        reference: verificationRequests.reference,
      })
      .from(verificationRequests)
      .where(and(
        eq(verificationRequests.reference, reference),
        eq(verificationRequests.serviceId, svc.id),
      ))
      .limit(1);
    if (!row) {
      res.status(404).json({ error: 'NIN Modification request was not found.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx.delete(verificationResults).where(eq(verificationResults.requestId, row.id));
      await tx.delete(verificationRequests).where(eq(verificationRequests.id, row.id));
    });

    await writeAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.admin?.roleName || 'admin',
      action: 'nin_modification.deleted',
      resourceType: 'verification_request',
      resourceId: row.reference,
      details: { deleted: true, refundIssued: false },
      req,
    });

    res.json({
      ok: true,
      message: `Deleted NIN Modification request ${row.reference}. No wallet refund was issued.`,
    });
  } catch (error) {
    console.error('NIN mod admin delete error:', error instanceof Error ? error.message : 'unknown');
    res.status(500).json({ error: 'Unable to delete NIN Modification request.' });
  }
};
ninModAdminRouter.delete('/:reference', requireAdmin('verifications:read'), deleteNinModRequest);
// POST alias for environments/proxies that do not preserve DELETE reliably.
ninModAdminRouter.post('/:reference/delete', requireAdmin('verifications:read'), deleteNinModRequest);
