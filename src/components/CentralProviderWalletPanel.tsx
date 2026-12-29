import React from 'react';
import { Eye, EyeOff, History, RefreshCw, Wallet } from 'lucide-react';
import { formatNaira } from '../lib/api.ts';

interface CentralProviderWalletPanelProps {
  showProviders?: boolean;
  walletBalanceKobo: number;
  hideBalance: boolean;
  onToggleHideBalance: () => void;
  onFundWallet: () => void;
  onFundingHistory: () => void;
  onRefreshWallet: () => Promise<void> | void;
  loadingWallet?: boolean;
}

export const CentralProviderWalletPanel: React.FC<CentralProviderWalletPanelProps> = ({
  walletBalanceKobo,
  hideBalance,
  onToggleHideBalance,
  onFundWallet,
  onFundingHistory,
  onRefreshWallet,
  loadingWallet = false,
}) => {
  return (
    <div className="rounded-2xl bg-[#083D1F] text-white p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-xs text-emerald-200/90 font-medium">
          <Wallet className="w-4 h-4" />
          <span>Available Wallet Balance</span>
          <button
            type="button"
            onClick={onToggleHideBalance}
            aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
            className="p-1 rounded hover:bg-white/10 text-emerald-100"
          >
            {hideBalance ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
        </div>
        <p className="font-mono text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
          {hideBalance ? '••••••' : formatNaira(walletBalanceKobo)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onFundWallet}
          className="rounded-lg bg-white text-[#0D5C2F] hover:bg-emerald-50 px-4 py-2 text-xs font-bold transition-colors"
        >
          Fund Wallet
        </button>
        <button
          type="button"
          onClick={onFundingHistory}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
        >
          <History className="w-3.5 h-3.5" />
          History
        </button>
        <button
          type="button"
          onClick={() => void onRefreshWallet()}
          disabled={loadingWallet}
          aria-label="Refresh wallet balance"
          className="inline-flex items-center justify-center rounded-lg border border-white/25 bg-white/10 hover:bg-white/15 p-2 text-white disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingWallet ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  );
};
