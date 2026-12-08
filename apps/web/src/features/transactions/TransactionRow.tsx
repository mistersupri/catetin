import { Trash2 } from 'lucide-react';
import type { TransactionView } from '@catetin/core';
import { Money } from '../../components/ui';

export function TransactionRow({ tx, onDelete }: { tx: TransactionView; onDelete?: () => void }) {
  const title = tx.type === 'transfer' ? `${tx.walletName} → ${tx.toWalletName}` : tx.categoryName;
  return (
    <li className="flex items-center gap-3 py-3" data-testid="tx-row">
      <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-canvas text-xl" aria-hidden>
        {tx.type === 'transfer' ? '🔁' : tx.categoryIcon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{title}</p>
        <p className="truncate text-xs text-muted">
          {[tx.note, tx.type !== 'transfer' && tx.walletName, tx.createdByName].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="text-right">
        <p className="font-bold">
          {tx.type === 'transfer' ? <Money value={tx.amount} className="text-muted" /> : <Money value={tx.type === 'income' ? tx.amount : -tx.amount} tone={tx.type === 'income' ? 'income' : 'expense'} />}
        </p>
      </div>
      {onDelete && (
        <button aria-label={`Hapus transaksi ${title}`} onClick={onDelete} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600">
          <Trash2 size={16} />
        </button>
      )}
    </li>
  );
}
