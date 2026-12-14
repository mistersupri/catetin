import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { TransactionView } from '@catetin/core';
import { Button, Card, EmptyState, ErrorNote, Money, Spinner, cx } from '../components/kit';
import { api } from '../lib/api';
import { dateLabel, formatRupiah } from '../lib/format';
import { iconByName } from '../lib/icons';
import { useSession } from '../lib/session';

export function CategorizePage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['uncategorized', space.id], queryFn: () => api.uncategorized(space.id) });
  const cats = useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id) });
  const [picked, setPicked] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: ({ id, categoryId }: { id: string; categoryId: string }) => api.setCategory(space.id, id, categoryId),
    onSuccess: () => qc.invalidateQueries(),
  });
  const d = q.data;
  const forType = (t: TransactionView) => (cats.data?.categories ?? []).filter((c) => c.type === t.type);

  return (
    <div className="space-y-4">
      <Link to="/akun" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden />Akun</Link>
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Beri kategori</h1>
      {!d ? <Spinner /> : d.count === 0 ? (
        <Card><EmptyState icon={Check} title="Semua sudah berkategori" text="Transaksi dari impor data yang belum berkategori akan muncul di sini." action={<Link to="/impor"><Button variant="secondary">Impor data</Button></Link>} /></Card>
      ) : (
        <>
          <div className="rounded-2xl bg-warning/10 p-4" data-testid="uncategorized-summary">
            <p className="text-lg font-extrabold">{d.count} transaksi perlu kategori</p>
            <p className="mt-1 text-sm text-muted-foreground">Belum masuk laporan dan anggaran. Pilih kategorinya langsung di sini.</p>
            <p className="num mt-2 rounded-xl bg-background px-3 py-2 font-bold">{formatRupiah(d.total)} <span className="text-sm font-medium text-muted-foreground">belum dihitung</span></p>
          </div>
          <ErrorNote error={save.error} />
          <ul className="space-y-3" aria-label="Perlu kategori">
            {d.items.map((t) => {
              const sel = picked[t.id];
              return (
                <li key={t.id}>
                  <Card data-testid="uncategorized-row">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1"><p className="truncate font-bold">{t.note || (t.type === 'income' ? 'Pemasukan' : 'Pengeluaran')}</p><p className="text-xs text-muted-foreground">{dateLabel(t.date)} · {t.walletName}</p></div>
                      <Money value={t.type === 'income' ? t.amount : -t.amount} tone={t.type === 'income' ? 'income' : 'expense'} className="font-bold" />
                    </div>
                    <p className="mb-2 mt-3 text-sm font-semibold">{t.type === 'income' ? 'Uang masuk ini dari apa?' : 'Uang keluar ini untuk apa?'}</p>
                    <div className="flex flex-wrap gap-2" role="group" aria-label={`Kategori untuk ${t.note || 'transaksi'}`}>
                      {forType(t).map((c) => {
                        const I = iconByName(c.icon);
                        return (
                          <button key={c.id} type="button" aria-pressed={sel === c.id} onClick={() => setPicked({ ...picked, [t.id]: c.id })} className={cx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold', sel === c.id ? 'border-primary bg-secondary text-primary' : 'border-border hover:bg-accent/50')}>
                            <I className="size-4" aria-hidden />{c.name}
                          </button>
                        );
                      })}
                    </div>
                    <Button className="mt-3 w-full" shape="pill" disabled={!sel || save.isPending} onClick={() => save.mutate({ id: t.id, categoryId: sel! })}>{sel ? 'Simpan kategori' : 'Pilih kategori dulu'}</Button>
                  </Card>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
