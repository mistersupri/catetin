import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, LineChart as LineIcon, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { AssetKind, Quote } from '@catetin/core';
import { Badge } from '@/components/ui/badge';
import { Button, Card, EmptyState, ErrorNote, IconTile, Field, Input, Money, MoneyInput, PageHeader, Segmented, Sheet, Spinner, cx } from '../components/kit';
import { api } from '../lib/api';
import { ASSET_ICON } from '../lib/icons';
import { formatRupiah, percent, quantityFmt, timeAgo, todayStr } from '../lib/format';
import { useSession } from '../lib/session';

export const KIND_LABEL: Record<AssetKind, string> = { gold: 'Emas', stock: 'Saham', mutual_fund: 'Reksadana' };
const UNIT: Record<AssetKind, string> = { gold: 'gram', stock: 'lembar', mutual_fund: 'unit' };

export function SourceBadge({ source, asOf }: { source: Quote['source']; asOf?: string }) {
  const map = { yahoo: ['Langsung', 'success'], simulated: ['Simulasi', 'warning'], manual: ['Manual', 'muted'] } as const;
  const [label, variant] = map[source];
  return <Badge variant={variant} title={asOf ? `Diperbarui ${timeAgo(asOf)}` : undefined}>{label}{asOf ? ` · ${timeAgo(asOf)}` : ''}</Badge>;
}

const Change = ({ r }: { r: number | null }) => r === null ? null : <span className={cx('text-xs font-bold', r >= 0 ? 'text-income' : 'text-expense')}>{percent(r, 2)}</span>;

export function InvestmentsPage() {
  const { space } = useSession();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['portfolio', space.id], queryFn: () => api.portfolio(space.id) });
  const p = q.data;
  return (
    <div className="space-y-4">
      <PageHeader title="Investasi" subtitle="Emas, saham, dan reksadana" action={<Button size="sm" variant="secondary" shape="pill" onClick={() => setOpen(true)}>+ Aset</Button>} />
      {!p ? <Spinner /> : p.holdings.length === 0 ? (
        <Card><EmptyState icon={TrendingUp} title="Belum ada investasi" text="Tambahkan emas, saham, atau reksadana. Nilai dihitung dari harga pasar terbaru." action={<div className="flex gap-2"><Button onClick={() => setOpen(true)}>Tambah aset</Button><Link to="/pasar"><Button variant="secondary">Lihat pasar</Button></Link></div>} /></Card>
      ) : (
        <>
          <Card>
            <p className="text-sm text-muted-foreground">Total nilai investasi</p>
            <p className="num mt-0.5 text-3xl font-extrabold" data-testid="portfolio-value">{formatRupiah(p.totalValue)}</p>
            <p className="mt-1 text-sm font-bold"><Money value={p.totalPnl} tone="auto" /> <span className={p.totalPnl >= 0 ? 'text-income' : 'text-expense'}>({percent(p.totalPnlPct)})</span> <span className="font-medium text-muted-foreground">dari modal {formatRupiah(p.totalCost)}</span></p>
          </Card>
          <ul className="space-y-3" aria-label="Daftar aset">
            {p.holdings.map((h) => (
              <li key={h.id}>
                <Link to={`/investasi/${h.id}`} data-testid="holding-row">
                  <Card className="flex items-center gap-3 transition hover:border-primary/40">
                    <IconTile icon={ASSET_ICON[h.kind]!} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{h.name}</p>
                      <p className="text-xs text-muted-foreground">{quantityFmt(h.quantity)} {UNIT[h.kind]} · {KIND_LABEL[h.kind]}</p>
                    </div>
                    <div className="text-right">
                      <p className="num font-bold">{formatRupiah(h.value)}</p>
                      <p className={cx('num text-xs font-bold', h.pnl >= 0 ? 'text-income' : 'text-expense')}>{h.pnl >= 0 ? '+' : ''}{formatRupiah(h.pnl)} ({percent(h.pnlPct)})</p>
                    </div>
                    <ChevronRight size={18} className="text-muted-foreground" aria-hidden />
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <AddAssetSheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function AddAssetSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const { space } = useSession();
  const qc = useQueryClient();
  const [kind, setKind] = useState<AssetKind>('gold');
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState(0);
  const [date, setDate] = useState(todayStr());
  const sym = symbol.trim().toUpperCase();
  const live = useQuery({
    queryKey: ['quote', kind, sym], enabled: open && (kind === 'gold' || sym.length >= 3),
    queryFn: () => api.quote(kind as 'gold' | 'stock', kind === 'gold' ? 'GOLD' : sym),
  });
  const quote = live.data?.quote ?? null;
  const save = useMutation({
    mutationFn: () => api.buyAsset(space.id, { kind, symbol: sym, name, quantity: Number(quantity.replace(',', '.')), price, date }),
    onSuccess: async () => { await qc.invalidateQueries(); setQuantity(''); setPrice(0); setSymbol(''); setName(''); onClose(); },
  });
  const qty = Number(quantity.replace(',', '.'));
  const ok = qty > 0 && price > 0 && (kind === 'gold' || sym.length > 0);
  return (
    <Sheet open={open} onClose={onClose} title="Tambah aset">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ok) save.mutate(); }}>
        <Segmented<AssetKind> label="Jenis aset" value={kind} onChange={(k) => { setKind(k); setPrice(0); }} options={[{ value: 'gold', label: 'Emas' }, { value: 'stock', label: 'Saham' }, { value: 'mutual_fund', label: 'Reksadana' }]} />
        {kind !== 'gold' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={kind === 'stock' ? 'Kode saham' : 'Kode reksadana'}>{(id) => <Input id={id} value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder={kind === 'stock' ? 'BBCA' : 'SCHRODER'} />}</Field>
            <Field label="Nama (opsional)">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'stock' ? 'Bank BCA' : 'Dana Prestasi'} />}</Field>
          </div>
        )}
        {kind !== 'mutual_fund' && quote && (
          <div className="flex items-center justify-between rounded-xl bg-secondary px-3.5 py-2.5 text-sm" data-testid="live-quote">
            <span>Harga pasar <b className="num">{formatRupiah(quote.price)}</b>/{UNIT[kind]}</span>
            <SourceBadge source={quote.source} />
          </div>
        )}
        <Field label={`Jumlah (${UNIT[kind]})`} hint={kind === 'gold' ? 'Boleh desimal, mis. 2,5' : undefined}>{(id) => <Input id={id} inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="0" />}</Field>
        <Field label={kind === 'mutual_fund' ? 'NAV beli per unit' : `Harga beli per ${UNIT[kind]}`}>{(id) => <MoneyInput id={id} value={price} onChange={setPrice} />}</Field>
        {quote && price === 0 && <button type="button" className="text-sm font-semibold text-primary" onClick={() => setPrice(quote.price)}>Pakai harga pasar</button>}
        <Field label="Tanggal beli">{(id) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        <ErrorNote error={save.error} />
        <Button type="submit" size="lg" shape="pill" className="w-full" disabled={!ok || save.isPending}>Simpan aset</Button>
      </form>
    </Sheet>
  );
}

export function HoldingDetailPage() {
  const { id = '' } = useParams();
  const { space } = useSession();
  const qc = useQueryClient();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['holding', space.id, id], queryFn: () => api.holding(space.id, id) });
  const [mode, setMode] = useState<null | 'buy' | 'sell' | 'nav'>(null);
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState(0);
  const refresh = () => qc.invalidateQueries();
  const trade = useMutation({
    mutationFn: () => api.trade(space.id, id, { side: mode === 'sell' ? 'sell' : 'buy', quantity: Number(quantity.replace(',', '.')), price, date: todayStr() }),
    onSuccess: async () => { await refresh(); setMode(null); setQuantity(''); },
  });
  const setNav = useMutation({ mutationFn: () => api.setNav(space.id, id, price), onSuccess: async () => { await refresh(); setMode(null); } });
  const remove = useMutation({ mutationFn: () => api.deleteHolding(space.id, id), onSuccess: async () => { await refresh(); nav('/investasi'); } });

  if (!q.data) return <Spinner />;
  const { holding: h, trades } = q.data;
  return (
    <div className="space-y-4">
      <Link to="/investasi" className="text-sm font-semibold text-primary">‹ Investasi</Link>
      <div className="flex items-center gap-3">
        <IconTile icon={ASSET_ICON[h.kind]!} className="size-14 rounded-2xl [&_svg]:size-6" />
        <div className="min-w-0"><h1 className="truncate text-2xl font-extrabold tracking-tight">{h.name}</h1><p className="text-sm text-muted-foreground">{KIND_LABEL[h.kind]} · {h.symbol}</p></div>
      </div>
      <Card>
        <p className="text-sm text-muted-foreground">Nilai sekarang</p>
        <p className="num text-3xl font-extrabold" data-testid="holding-value">{formatRupiah(h.value)}</p>
        <p className={cx('num mt-1 text-sm font-bold', h.pnl >= 0 ? 'text-income' : 'text-expense')}>{h.pnl >= 0 ? '+' : ''}{formatRupiah(h.pnl)} ({percent(h.pnlPct)})</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-muted-foreground">Jumlah</dt><dd className="num font-bold">{quantityFmt(h.quantity)} {UNIT[h.kind]}</dd></div>
          <div><dt className="text-muted-foreground">Modal</dt><dd className="num font-bold">{formatRupiah(h.cost)}</dd></div>
          <div><dt className="text-muted-foreground">Harga rata-rata</dt><dd className="num font-bold">{formatRupiah(h.avgCost)}</dd></div>
          <div><dt className="text-muted-foreground">Harga {h.kind === 'mutual_fund' ? 'NAV' : 'pasar'}</dt><dd className="num font-bold">{formatRupiah(h.price)} <Change r={h.changePct} /></dd></div>
        </dl>
        <div className="mt-3"><SourceBadge source={h.priceSource} asOf={h.priceAsOf} /></div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Button size="sm" onClick={() => { setMode('buy'); setPrice(h.price); }}>Beli</Button>
          <Button size="sm" variant="secondary" onClick={() => { setMode('sell'); setPrice(h.price); }}>Jual</Button>
          {h.kind === 'mutual_fund' ? <Button size="sm" variant="secondary" onClick={() => { setMode('nav'); setPrice(h.price); }}>Update NAV</Button> : <Button size="sm" variant="destructive" onClick={() => remove.mutate()}>Hapus</Button>}
        </div>
      </Card>
      <Card>
        <h2 className="mb-1 font-bold">Riwayat</h2>
        <ul className="divide-y divide-border">
          {trades.map((t) => (
            <li key={t.id} className="flex justify-between py-2.5 text-sm">
              <span><b className={t.side === 'buy' ? 'text-income' : 'text-expense'}>{t.side === 'buy' ? 'Beli' : 'Jual'}</b> {quantityFmt(t.quantity)} {UNIT[h.kind]}<span className="block text-xs text-muted-foreground">{t.date}</span></span>
              <span className="num font-semibold">@ {formatRupiah(t.price)}</span>
            </li>
          ))}
        </ul>
        {h.kind === 'mutual_fund' && <Button size="sm" variant="destructive" className="mt-3" onClick={() => remove.mutate()}>Hapus aset</Button>}
      </Card>
      <Sheet open={mode !== null} onClose={() => setMode(null)} title={mode === 'sell' ? 'Jual aset' : mode === 'nav' ? 'Perbarui NAV' : 'Beli lagi'}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); (mode === 'nav' ? setNav : trade).mutate(); }}>
          {mode !== 'nav' && <Field label={`Jumlah (${UNIT[h.kind]})`}>{(fid) => <Input id={fid} inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="0" />}</Field>}
          <Field label={mode === 'nav' ? 'NAV per unit' : 'Harga per unit'}>{(fid) => <MoneyInput id={fid} value={price} onChange={setPrice} />}</Field>
          <ErrorNote error={trade.error ?? setNav.error} />
          <Button type="submit" size="lg" shape="pill" className="w-full" disabled={price <= 0 || (mode !== 'nav' && !(Number(quantity.replace(',', '.')) > 0))}>Simpan</Button>
        </form>
      </Sheet>
    </div>
  );
}

export function MarketPage() {
  const q = useQuery({ queryKey: ['market'], queryFn: api.market, refetchInterval: 60_000 });
  const m = q.data;
  const row = (title: string, sub: string, qt: Quote, icon: typeof TrendingUp) => (
    <li key={title} className="flex items-center gap-3 py-3" data-testid="market-row">
      <IconTile icon={icon} />
      <div className="min-w-0 flex-1"><p className="font-bold">{title}</p><p className="truncate text-xs text-muted-foreground">{sub}</p></div>
      <div className="text-right"><p className="num font-bold">{formatRupiah(qt.price)}</p><Change r={qt.changePct} /></div>
    </li>
  );
  return (
    <div className="space-y-4">
      <PageHeader title="Pasar" subtitle="Harga emas dan saham pilihan" />
      {!m ? <Spinner /> : (
        <>
          <Card>
            <div className="mb-1 flex items-center justify-between"><h2 className="font-bold">Emas</h2>{m.gold && <SourceBadge source={m.gold.source} asOf={m.gold.asOf} />}</div>
            {m.gold ? <ul>{row('Emas per gram', 'Estimasi dari harga emas dunia × kurs USD/IDR', m.gold, ASSET_ICON.gold!)}</ul> : <p className="py-3 text-sm text-muted-foreground">Harga emas belum tersedia saat ini.</p>}
          </Card>
          <Card>
            <h2 className="mb-1 font-bold">Saham (IDX)</h2>
            {m.stocks.length === 0 ? <p className="py-3 text-sm text-muted-foreground">Harga saham belum tersedia saat ini.</p> : <ul className="divide-y divide-border">{m.stocks.map((s) => row(s.symbol, s.name, s, TrendingUp))}</ul>}
            {m.stocks[0] && <div className="mt-2"><SourceBadge source={m.stocks[0].source} asOf={m.stocks[0].asOf} /></div>}
          </Card>
          <Card><h2 className="font-bold">Reksadana</h2><p className="mt-1 text-sm text-muted-foreground">Belum ada sumber harga publik yang andal untuk NAV reksadana. Tambahkan reksadana di menu Investasi lalu perbarui NAV-nya secara manual dari aplikasi manajer investasimu.</p></Card>
        </>
      )}
    </div>
  );
}
