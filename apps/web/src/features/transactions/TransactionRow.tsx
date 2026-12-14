import { ArrowRightLeft, Trash2 } from 'lucide-react';
import type { TransactionView } from '@catetin/core';
import { IconTile, Money } from '../../components/kit';
import { iconByName } from '../../lib/icons';

export function TransactionRow({ tx, onDelete }: { tx: TransactionView; onDelete?: () => void }) {
  const title = tx.type === 'transfer' ? `${tx.walletName} ke ${tx.toWalletName}` : tx.categoryName ?? 'Belum berkategori';
  return (
    <li className="flex items-center gap-3 py-3" data-testid="tx-row">
      <IconTile icon={tx.type === 'transfer' ? ArrowRightLeft : iconByName(tx.categoryIcon)} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[tx.note, tx.type !== 'transfer' && tx.walletName, tx.createdByName].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="text-right">
        <p className="font-bold">
          {tx.type === 'transfer' ? <Money value={tx.amount} className="text-muted-foreground" /> : <Money value={tx.type === 'income' ? tx.amount : -tx.amount} tone={tx.type === 'income' ? 'income' : 'expense'} />}
        </p>
      </div>
      {onDelete && (
        <button aria-label={`Hapus transaksi ${title}`} onClick={onDelete} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:hover:bg-destructive/10 hover:text-destructive">
          <Trash2 size={16} />
        </button>
      )}
    </li>
  );
}
