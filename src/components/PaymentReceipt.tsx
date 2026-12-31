import React, { useState } from 'react';
import { Download, FileImage, FileText, Share2, X } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import type { PaymentTransactionItem } from '../lib/types.ts';
import { formatNaira, formatDateTime } from '../lib/api.ts';

interface PaymentReceiptProps {
  payment: PaymentTransactionItem;
  customerName: string;
  customerEmail: string;
  onClose: () => void;
}

const isPaid = (status: string) => ['verified', 'success', 'succeeded', 'completed'].includes(status.toLowerCase());

function drawReceipt(payment: PaymentTransactionItem, customerName: string, customerEmail: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 1260;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser cannot create a receipt image.');
  const paid = isPaid(payment.status);
  ctx.fillStyle = '#f3f7f4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(48, 48, 904, 1164);
  ctx.fillStyle = '#0d5c2f';
  ctx.fillRect(48, 48, 904, 180);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Arial, sans-serif';
  ctx.fillText('VERIFY PLUS', 88, 116);
  ctx.font = '24px Arial, sans-serif';
  ctx.fillText(paid ? 'Wallet Funding Receipt' : 'Wallet Funding Record', 88, 166);
  ctx.fillStyle = paid ? '#0d5c2f' : '#92400e';
  ctx.font = 'bold 25px Arial, sans-serif';
  ctx.fillText(paid ? 'PAYMENT VERIFIED' : `STATUS: ${payment.status.toUpperCase()}`, 88, 292);
  ctx.fillStyle = '#083d1f';
  ctx.font = 'bold 56px Arial, sans-serif';
  ctx.fillText(formatNaira(payment.amountKobo), 88, 372);
  ctx.fillStyle = '#64748b';
  ctx.font = '22px Arial, sans-serif';
  ctx.fillText('Wallet deposit amount', 88, 412);
  const lines: Array<[string, string]> = [
    ['Transaction reference', payment.reference || 'Reference unavailable'],
    ['Gateway', payment.gateway || 'Paystack'],
    ['Gateway reference', payment.gatewayReference || 'Not provided'],
    ['Customer', customerName || 'Verify Plus customer'],
    ['Email', customerEmail || payment.customerEmail || 'Not provided'],
    ['Transaction date', payment.createdAt ? formatDateTime(payment.createdAt) : 'Not provided'],
    ['Verification date', payment.verifiedAt ? formatDateTime(payment.verifiedAt) : 'Not yet verified'],
    ['Currency', payment.currency || 'NGN'],
    ['Transaction status', payment.status],
  ];
  let y = 500;
  for (const [label, value] of lines) {
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(88, y + 25);
    ctx.lineTo(912, y + 25);
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.font = '21px Arial, sans-serif';
    ctx.fillText(label, 88, y);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px Arial, sans-serif';
    const safeValue = value.length > 48 ? value.slice(0, 45) + '...' : value;
    ctx.fillText(safeValue, 480, y);
    y += 66;
  }
  ctx.fillStyle = '#64748b';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('https://verifyplus.com.ng', 88, 1120);
  if (!paid) {
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 17px Arial, sans-serif';
    ctx.fillText('This record is not proof of payment. Payment is not verified yet.', 88, 1155);
  } else {
    ctx.fillStyle = '#0d5c2f';
    ctx.font = '18px Arial, sans-serif';
    ctx.fillText('Keep this receipt for your records.', 88, 1155);
  }
  return canvas;
}

async function canvasBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not generate the receipt image.')), type, 0.95);
  });
}

async function makeReceiptFile(payment: PaymentTransactionItem, customerName: string, customerEmail: string, format: 'pdf' | 'png' | 'jpg'): Promise<File> {
  const canvas = drawReceipt(payment, customerName, customerEmail);
  const reference = (payment.reference || 'transaction').replace(/[^A-Za-z0-9_-]/g, '_');
  if (format === 'pdf') {
    const png = await canvasBlob(canvas, 'image/png');
    const bytes = await png.arrayBuffer();
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([500, 630]);
    const image = await pdf.embedPng(bytes);
    page.drawImage(image, { x: 0, y: 0, width: 500, height: 630 });
    const pdfBytes = await pdf.save();
    const pdfBuffer = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer;
    const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
    return new File([blob], `VerifyPlus-${reference}-receipt.pdf`, { type: 'application/pdf' });
  }
  const blob = await canvasBlob(canvas, format === 'png' ? 'image/png' : 'image/jpeg');
  return new File([blob], `VerifyPlus-${reference}-receipt.${format}`, { type: blob.type });
}

export const PaymentReceipt: React.FC<PaymentReceiptProps> = ({ payment, customerName, customerEmail, onClose }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const paid = isPaid(payment.status);

  const exportReceipt = async (format: 'pdf' | 'png' | 'jpg') => {
    setBusy(format);
    setMessage('');
    try {
      const file = await makeReceiptFile(payment, customerName, customerEmail, format);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setMessage(`${format.toUpperCase()} receipt downloaded.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create receipt.');
    } finally {
      setBusy(null);
    }
  };

  const shareReceipt = async (format: 'pdf' | 'png' | 'jpg') => {
    setBusy(`share-${format}`);
    setMessage('');
    try {
      const file = await makeReceiptFile(payment, customerName, customerEmail, format);
      if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ title: paid ? 'Verify Plus wallet receipt' : 'Verify Plus wallet transaction record', text: `Reference: ${payment.reference}. Status: ${payment.status}.`, files: [file] });
        setMessage(`${format.toUpperCase()} receipt shared.`);
      } else {
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = file.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        setMessage(`File sharing is not supported here, so the ${format.toUpperCase()} file was downloaded for you to share.`);
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        setMessage('Sharing cancelled.');
      } else {
        setMessage(error instanceof Error ? error.message : 'Unable to share receipt.');
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Wallet transaction receipt">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 bg-[#0D5C2F] px-5 py-4 text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest">Verify Plus</p>
            <h2 className="mt-1 text-lg font-bold">{paid ? 'Wallet Funding Receipt' : 'Wallet Transaction Record'}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close receipt" className="rounded-lg p-2 hover:bg-white/10"><X size={20} /></button>
        </div>
        <div className="space-y-4 p-5">
          <div className={`rounded-xl border p-4 ${paid ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
            <p className="text-xs text-slate-600">Deposit amount</p>
            <p className="mt-1 text-3xl font-bold text-[#083D1F]">{formatNaira(payment.amountKobo)}</p>
            <p className={`mt-2 text-xs font-bold uppercase ${paid ? 'text-emerald-800' : 'text-amber-800'}`}>{payment.status}</p>
            {!paid && <p className="mt-2 text-xs text-amber-900">This is not proof of payment. The deposit has not been verified and credited yet.</p>}
          </div>
          <dl className="space-y-3 text-sm">
            <div><dt className="text-xs text-slate-500">Transaction reference</dt><dd className="mt-1 break-all font-mono font-semibold text-slate-900">{payment.reference || 'Reference unavailable'}</dd></div>
            <div><dt className="text-xs text-slate-500">Gateway reference</dt><dd className="mt-1 break-all font-mono text-slate-800">{payment.gatewayReference || 'Not provided'}</dd></div>
            <div className="grid grid-cols-2 gap-3"><div><dt className="text-xs text-slate-500">Gateway</dt><dd className="mt-1 capitalize">{payment.gateway || 'Paystack'}</dd></div><div><dt className="text-xs text-slate-500">Currency</dt><dd className="mt-1">{payment.currency || 'NGN'}</dd></div></div>
            <div><dt className="text-xs text-slate-500">Created</dt><dd className="mt-1">{payment.createdAt ? formatDateTime(payment.createdAt) : 'Not provided'}</dd></div>
            <div><dt className="text-xs text-slate-500">Verified</dt><dd className="mt-1">{payment.verifiedAt ? formatDateTime(payment.verifiedAt) : 'Not yet verified'}</dd></div>
          </dl>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button type="button" disabled={!!busy} onClick={() => exportReceipt('pdf')} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0D5C2F] px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><FileText size={15} /> Download PDF</button>
            <button type="button" disabled={!!busy} onClick={() => exportReceipt('png')} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700 disabled:opacity-50"><FileImage size={15} /> Download PNG</button>
            <button type="button" disabled={!!busy} onClick={() => exportReceipt('jpg')} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700 disabled:opacity-50"><Download size={15} /> Download JPG</button>
            <button type="button" disabled={!!busy} onClick={() => shareReceipt('pdf')} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700 disabled:opacity-50"><Share2 size={15} /> Share PDF</button>
            <button type="button" disabled={!!busy} onClick={() => shareReceipt('png')} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700 disabled:opacity-50"><Share2 size={15} /> Share PNG</button>
            <button type="button" disabled={!!busy} onClick={() => shareReceipt('jpg')} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700 disabled:opacity-50"><Share2 size={15} /> Share JPG</button>
          </div>>
          {busy && <p className="text-xs text-slate-500">Preparing {busy.startsWith('share-') ? 'share sheet' : busy.toUpperCase()}…</p>}
          {message && <p role="status" className="text-xs text-slate-600">{message}</p>}
          <p className="text-[11px] text-slate-500">Receipt details reflect the current transaction record. Keep the reference for support and reconciliation.</p>
        </div>
      </div>
    </div>
  );
};
