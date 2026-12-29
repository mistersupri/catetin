import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Building2, FileSpreadsheet, FileText, TrendingUp, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { planImport, type ImportRowInput, type ImportTradeInput, type PlanCandidate, type StatementBank } from '@catetin/core';
import { Button, Card, ErrorNote, Field, IconTile, Input, Money, MoneyInput, Select } from '../../components/kit';
import { api } from '../../lib/api';
import { dateLabel, formatRupiah } from '../../lib/format';
import type { Loaded } from '../../lib/readImportFile';
import { useSession } from '../../lib/session';

const BANK_NAME: Record<StatementBank, string> = { jago: 'Jago', blu: 'blu BCA Digital', bsi: 'BSI' };
const OWN_CATEGORY = /rekening sendiri|kantong lain|antar ?rekening/i;

interface Account { key: string; label: string; rows: number; opening: number | null; from: string | null; to: string | null; fromStatement: boolean }

/** Matches a spreadsheet account name such as "Jago" or "blu" to a bank statement. */
const bankOf = (name: string): StatementBank | null => /jago/i.test(name) ? 'jago' : /\bblu\b|bca digital/i.test(name) ? 'blu' : /\bbsi\b|syariah/i.test(name) ? 'bsi' : null;

/**
 * Bank e-statements (PDF), Bibit history and spreadsheet ledgers. Every account is matched to a wallet, every category
 * to one of the space's categories, own-account transfers become transfers, then everything is imported in batches.
 */
export function StatementImport({ files, onRemove, onAdd }: { files: Loaded[]; onRemove(id: string): void; onAdd(): void }) {
  const { space } = useSession();
  const qc = useQueryClient();
  const wallets = useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id) });
  const cats = useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id) });

  // ---- what the files contain
  const { candidates, accounts, categoryNames, trades, ledgerCount, warnings } = useMemo(() => {
    const cands: PlanCandidate[] = [];
    const acc = new Map<string, Account>();
    const tr: ImportTradeInput[] = [];
    const warn: string[] = [];
    let ledgers = 0;
    for (const f of files) {
      if (f.kind === 'statement' && f.parsed.kind === 'bank') {
        const p = f.parsed;
        const key = `b:${p.bank}:${p.account}`;
        const label = BANK_NAME[p.bank] + (p.account ? ` ${p.account.slice(-4)}` : '');
        const cur = acc.get(key);
        const earlier = !cur || (p.from ?? '9') < (cur.from ?? '9');
        acc.set(key, {
          key, label, rows: (cur?.rows ?? 0) + p.rows.length, opening: earlier ? p.opening : cur.opening,
          from: earlier ? p.from : cur.from, to: !cur || (p.to ?? '') > (cur.to ?? '') ? p.to : cur.to, fromStatement: true,
        });
        for (const r of p.rows) cands.push({ account: key, date: r.date, amount: r.amount, note: r.note });
        if (p.zeroRows) warn.push(`${f.name}: ${p.zeroRows} baris di bawah Rp 1 (bunga sen) dilewati.`);
        if (p.balanceBad) warn.push(`${f.name}: ${p.balanceBad} baris saldonya tidak nyambung dengan baris sebelumnya. Cek hasilnya.`);
        if (p.unreadable) warn.push(`${f.name}: ${p.unreadable} baris tidak terbaca.`);
      } else if (f.kind === 'statement' && f.parsed.kind === 'bibit') {
        for (const t of f.parsed.trades) tr.push({ kind: t.kind, symbol: t.symbol, name: t.name, side: t.side, quantity: t.quantity, price: t.price, date: t.date });
        if (f.parsed.unreadable) warn.push(`${f.name}: ${f.parsed.unreadable} baris Bibit tidak terbaca.`);
      } else if (f.kind === 'ledger') {
        ledgers++;
        for (const a of f.ledger.accounts) {
          const key = `x:${a.name}`;
          const cur = acc.get(key);
          acc.set(key, { key, label: a.name, rows: (cur?.rows ?? 0) + a.rows, opening: null, from: null, to: null, fromStatement: false });
        }
        for (const c of f.ledger.candidates) cands.push({ ...c, account: `x:${c.account}` });
        if (f.ledger.skipped) warn.push(`${f.name}: ${f.ledger.skipped} baris tanpa tanggal atau nominal dilewati.`);
      }
    }
    // a spreadsheet account named after a bank gets that statement's opening balance
    for (const a of acc.values()) {
      if (a.fromStatement) continue;
      const bank = bankOf(a.label);
      const st = bank && [...acc.values()].find((x) => x.fromStatement && x.key.startsWith(`b:${bank}:`));
      if (st) a.opening = st.opening;
    }
    const names = new Map<string, { in: number; out: number }>();
    for (const c of cands) if (c.category) { const n = names.get(c.category) ?? { in: 0, out: 0 }; if (c.amount > 0) n.in++; else n.out++; names.set(c.category, n); }
    return { candidates: cands, accounts: [...acc.values()], categoryNames: [...names].map(([name, n]) => ({ name, kind: (n.in > n.out ? 'income' : 'expense') as 'income' | 'expense', rows: n.in + n.out })), trades: tr, ledgerCount: ledgers, warnings: warn };
  }, [files]);

  // ---- choices (wallet per account, category per name)
  const [walletChoice, setWalletChoice] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState<Record<string, string>>({});
  const [openings, setOpenings] = useState<Record<string, number>>({});
  const [catChoice, setCatChoice] = useState<Record<string, string>>({});
  const existingWallets = wallets.data?.wallets ?? [];
  const existingCats = cats.data?.categories ?? [];

  const walletFor = (a: Account) => walletChoice[a.key] ?? existingWallets.find((w) => w.name.toLowerCase().includes((bankOf(a.label) ?? a.label).toLowerCase().split(' ')[0]!))?.id ?? 'new';
  const nameFor = (a: Account) => newName[a.key] ?? a.label;
  const openingFor = (a: Account) => openings[a.key] ?? a.opening ?? 0;
  const catFor = (c: { name: string; kind: 'income' | 'expense' }) => {
    if (catChoice[c.name] !== undefined) return catChoice[c.name]!;
    if (OWN_CATEGORY.test(c.name)) return '';
    return existingCats.find((x) => x.type === c.kind && x.name.toLowerCase() === c.name.toLowerCase())?.id ?? 'new';
  };

  // ---- the plan, with placeholder ids for wallets and categories that do not exist yet
  const plan = useMemo(() => {
    const w: Record<string, string> = {};
    for (const a of accounts) { const c = walletChoice[a.key] ?? existingWallets.find((x) => x.name.toLowerCase().includes((bankOf(a.label) ?? a.label).toLowerCase().split(' ')[0]!))?.id ?? 'new'; w[a.key] = c === 'new' ? `new:${a.key}` : c; }
    const c: Record<string, string | null> = {};
    const kinds: Record<string, 'income' | 'expense'> = {};
    for (const x of existingCats) kinds[x.id] = x.type;
    for (const n of categoryNames) {
      const pick = catChoice[n.name] !== undefined ? catChoice[n.name]! : OWN_CATEGORY.test(n.name) ? '' : existingCats.find((x) => x.type === n.kind && x.name.toLowerCase() === n.name.toLowerCase())?.id ?? 'new';
      if (pick === 'new') { c[n.name] = `new:${n.name}`; kinds[`new:${n.name}`] = n.kind; } else c[n.name] = pick || null;
    }
    return planImport(candidates, { wallets: w, categories: c, categoryKinds: kinds, autoPair: ledgerCount === 0 });
  }, [candidates, accounts, categoryNames, walletChoice, catChoice, existingWallets, existingCats, ledgerCount]);

  const counts = useMemo(() => {
    const n = { expense: 0, income: 0, transfer: 0, out: 0, inn: 0 };
    for (const r of plan.rows) { n[r.type]++; if (r.type === 'expense') n.out += r.amount; if (r.type === 'income') n.inn += r.amount; }
    const dates = plan.rows.map((r) => r.date).sort();
    return { ...n, from: dates[0], to: dates[dates.length - 1] };
  }, [plan]);

  // ---- import
  const [progress, setProgress] = useState('');
  const run = useMutation({
    mutationFn: async () => {
      const walletIds: Record<string, string> = {};
      for (const a of accounts) {
        const choice = walletFor(a);
        if (choice !== 'new') { walletIds[`new:${a.key}`] = choice; continue; }
        if (!a.rows) continue;
        setProgress(`Membuat dompet ${nameFor(a)}…`);
        const res = (await api.createWallet(space.id, { name: nameFor(a).trim() || a.label, type: 'bank', initialBalance: Math.round(openingFor(a)) })) as { wallet: { id: string } };
        walletIds[`new:${a.key}`] = res.wallet.id;
      }
      const catIds: Record<string, string> = {};
      const used = new Set(plan.rows.map((r) => r.categoryId).filter((x): x is string => !!x));
      for (const n of categoryNames) {
        if (!used.has(`new:${n.name}`)) continue;
        setProgress(`Membuat kategori ${n.name}…`);
        catIds[`new:${n.name}`] = (await api.createCategory(space.id, { name: n.name, type: n.kind })).category.id;
      }
      const fix = (r: ImportRowInput): ImportRowInput => ({
        ...r, walletId: walletIds[r.walletId!] ?? r.walletId, toWalletId: r.toWalletId ? walletIds[r.toWalletId] ?? r.toWalletId : undefined,
        categoryId: r.categoryId ? catIds[r.categoryId] ?? r.categoryId : null,
      });
      let added = 0, duplicates = 0;
      const rows = plan.rows.map(fix);
      for (let i = 0; i < rows.length; i += 500) {
        setProgress(`Mengimpor transaksi ${Math.min(i + 500, rows.length)} dari ${rows.length}…`);
        const r = await api.importRows(space.id, { rows: rows.slice(i, i + 500) });
        added += r.added; duplicates += r.duplicates;
      }
      const bibit = { added: 0, duplicates: 0, skipped: [] as Array<{ name: string; date: string; side: 'buy' | 'sell'; reason: string }> };
      const ordered = [...trades].sort((a, b) => a.date.localeCompare(b.date) || (a.side === b.side ? 0 : a.side === 'buy' ? -1 : 1));
      for (let i = 0; i < ordered.length; i += 400) {
        setProgress(`Mengimpor investasi ${Math.min(i + 400, ordered.length)} dari ${ordered.length}…`);
        const r = await api.importTrades(space.id, { trades: ordered.slice(i, i + 400) });
        bibit.added += r.added; bibit.duplicates += r.duplicates; bibit.skipped.push(...r.skipped);
      }
      await qc.invalidateQueries();
      return { added, duplicates, bibit, hasBibit: trades.length > 0 };
    },
  });

  if (run.data) {
    const d = run.data;
    const skippedByName = new Map<string, number>();
    for (const s of d.bibit.skipped) skippedByName.set(s.name, (skippedByName.get(s.name) ?? 0) + 1);
    return (
      <Card className="space-y-3" data-testid="import-done">
        <p className="text-lg font-bold">Impor selesai</p>
        {plan.rows.length > 0 && <p className="text-sm"><b>{d.added}</b> transaksi masuk{d.duplicates > 0 ? `, ${d.duplicates} dilewati karena sudah pernah diimpor` : ''}.</p>}
        {d.hasBibit && <p className="text-sm" data-testid="import-bibit-done"><b>{d.bibit.added}</b> transaksi investasi masuk{d.bibit.duplicates > 0 ? `, ${d.bibit.duplicates} sudah ada` : ''}.</p>}
        {d.bibit.skipped.length > 0 && (
          <div className="rounded-2xl bg-warning/10 p-3 text-sm" role="note" data-testid="import-bibit-skipped">
            <p className="font-semibold">{d.bibit.skipped.length} penjualan dilewati karena pembeliannya tidak ada di data ini:</p>
            <ul className="mt-1 list-disc pl-5">{[...skippedByName].map(([n, c]) => <li key={n}>{n} ({c}x)</li>)}</ul>
            <p className="mt-1 text-muted-foreground">Tambahkan posisi awalnya lewat Investasi, lalu impor berkas Bibit lagi. Yang sudah masuk tidak ganda.</p>
          </div>
        )}
        {plan.rows.length > 0 && <p className="text-sm text-muted-foreground">Yang belum punya kategori bisa diberi kategori sekarang.</p>}
        <div className="flex flex-col gap-2">
          {plan.rows.length > 0 && <Link to="/beri-kategori"><Button shape="pill" className="w-full">Beri kategori sekarang</Button></Link>}
          {d.hasBibit && <Link to="/investasi"><Button variant="secondary" shape="pill" className="w-full">Lihat investasi</Button></Link>}
        </div>
      </Card>
    );
  }

  const bankFiles = files.filter((f) => f.kind === 'statement' && f.parsed.kind === 'bank');
  const total = plan.rows.length + trades.length;
  const blocked = plan.rows.length > 5000 || total === 0 || wallets.isLoading || cats.isLoading;

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex items-center gap-3">
          <IconTile icon={FileText} />
          <div className="min-w-0 flex-1"><p className="font-bold">Berkas terbaca</p><p className="text-sm text-muted-foreground">Semua dibaca di perangkatmu. Tidak ada yang dikirim ke pihak lain.</p></div>
        </div>
        <ul className="divide-y divide-border" aria-label="Berkas terbaca" data-testid="import-files">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2.5" data-testid="import-file">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{f.name}</p>
                <p className="text-xs text-muted-foreground">{describe(f)}</p>
              </div>
              <button aria-label={`Hapus ${f.name}`} onClick={() => onRemove(f.id)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><X size={16} /></button>
            </li>
          ))}
        </ul>
        <Button variant="secondary" shape="pill" className="w-full" onClick={onAdd}>Tambah berkas</Button>
        {warnings.map((w) => <p key={w} role="note" className="text-xs text-muted-foreground">{w}</p>)}
        {ledgerCount > 0 && bankFiles.length > 0 && <p role="note" className="rounded-xl bg-warning/10 p-2.5 text-xs">Excel dan e-statement yang sama sebaiknya jangan diimpor bersamaan. Baris yang persis sama tidak ganda, tapi pasangan transfer bisa terbaca beda. Pilih salah satu untuk periode yang sama.</p>}
      </Card>

      {accounts.length > 0 && (
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <IconTile icon={Building2} />
            <div className="min-w-0 flex-1"><p className="font-bold">Rekening ke dompet</p><p className="text-sm text-muted-foreground">Pilih dompet untuk tiap rekening, atau buat yang baru.</p></div>
          </div>
          {accounts.map((a) => {
            const choice = walletFor(a);
            return (
              <div key={a.key} className="space-y-2 rounded-2xl bg-muted/60 p-3" data-testid="import-account">
                <p className="text-sm font-bold">{a.label} <span className="font-normal text-muted-foreground">· {a.rows} baris{a.from && a.to ? ` · ${dateLabel(a.from)} sampai ${dateLabel(a.to)}` : ''}</span></p>
                <Field label="Masuk ke dompet">
                  {(id) => (
                    <Select id={id} value={choice} onChange={(e) => setWalletChoice({ ...walletChoice, [a.key]: e.target.value })}>
                      <option value="new">Buat dompet baru</option>
                      {existingWallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </Select>
                  )}
                </Field>
                {choice === 'new' && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Nama dompet baru">{(id) => <Input id={id} value={nameFor(a)} onChange={(e) => setNewName({ ...newName, [a.key]: e.target.value })} />}</Field>
                    <Field label="Saldo awal" hint={a.opening !== null ? 'Dari e-statement' : 'Saldo sebelum transaksi pertama'}>{(id) => <MoneyInput id={id} value={openingFor(a)} onChange={(v) => setOpenings({ ...openings, [a.key]: v })} />}</Field>
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}

      {categoryNames.length > 0 && (
        <Card className="space-y-3">
          <div className="flex items-center gap-3">
            <IconTile icon={FileSpreadsheet} />
            <div className="min-w-0 flex-1"><p className="font-bold">Kategori</p><p className="text-sm text-muted-foreground">{categoryNames.length} nama kategori di berkasmu. Pakai yang sudah ada, buat baru, atau biarkan kosong.</p></div>
          </div>
          <ul className="space-y-2" data-testid="import-categories">
            {categoryNames.map((n) => (
              <li key={n.name} className="grid grid-cols-[1fr_auto] items-center gap-x-3" data-testid="import-category">
                <p className="min-w-0 truncate text-sm font-semibold">{n.name}<span className="font-normal text-muted-foreground"> · {n.rows}</span></p>
                <Select aria-label={`Kategori untuk ${n.name}`} className="w-44" value={catFor(n)} onChange={(e) => setCatChoice({ ...catChoice, [n.name]: e.target.value })}>
                  <option value="new">Buat kategori baru</option>
                  <option value="">Biarkan kosong</option>
                  {existingCats.filter((c) => c.type === n.kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="space-y-3">
        <div className="flex items-center gap-3">
          <IconTile icon={ArrowRightLeft} />
          <div className="min-w-0 flex-1"><p className="font-bold">Pratinjau</p><p className="text-sm text-muted-foreground" data-testid="import-plan">
            {plan.rows.length} transaksi{counts.from ? `, ${dateLabel(counts.from)} sampai ${dateLabel(counts.to!)}` : ''}
          </p></div>
        </div>
        {plan.rows.length > 0 && (
          <dl className="grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-xl bg-muted p-2"><dt className="text-xs text-muted-foreground">Keluar</dt><dd className="font-bold" data-testid="plan-expense">{counts.expense}</dd><dd><Money value={-counts.out} tone="expense" className="text-xs" /></dd></div>
            <div className="rounded-xl bg-muted p-2"><dt className="text-xs text-muted-foreground">Masuk</dt><dd className="font-bold" data-testid="plan-income">{counts.income}</dd><dd><Money value={counts.inn} tone="income" className="text-xs" /></dd></div>
            <div className="rounded-xl bg-muted p-2"><dt className="text-xs text-muted-foreground">Transfer</dt><dd className="font-bold" data-testid="plan-transfer">{counts.transfer}</dd><dd className="text-xs text-muted-foreground">antar dompet</dd></div>
          </dl>
        )}
        {plan.pairs > 0 && <p className="text-xs text-muted-foreground">{plan.pairs} pasang transaksi keluar dan masuk digabung jadi satu transfer, bukan dihitung sebagai pemasukan dan pengeluaran.{plan.withFee > 0 ? ` ${plan.withFee} pasang berbeda nominal (biaya), selisihnya dicatat terpisah.` : ''}</p>}
        {plan.kindMismatch > 0 && <p className="text-xs text-muted-foreground">{plan.kindMismatch} baris tidak diberi kategori karena jenisnya berbeda (pemasukan vs pengeluaran).</p>}
        {trades.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl bg-muted p-3 text-sm" data-testid="plan-bibit">
            <TrendingUp className="size-4 shrink-0 text-primary" aria-hidden />
            <span>{trades.length} transaksi investasi ({trades.filter((t) => t.side === 'buy').length} beli, {trades.filter((t) => t.side === 'sell').length} jual). Harga memakai NAV dibulatkan ke Rupiah. Kupon SBN tidak diimpor di sini karena sudah ada di mutasi rekening.</span>
          </div>
        )}
        {accounts.some((a) => a.fromStatement) && <p className="text-xs text-muted-foreground">Nominal berkoma dibulatkan ke Rupiah terdekat, jadi saldo akhir bisa selisih beberapa Rupiah dari e-statement.</p>}
        {plan.noWallet > 0 && <p role="alert" className="text-sm font-semibold text-expense">{plan.noWallet} baris tidak punya dompet tujuan.</p>}
        {plan.rows.length > 5000 && <p role="alert" className="text-sm font-semibold text-expense">Maksimal 5.000 baris sekali impor. Pecah berkasmu.</p>}
        <ErrorNote error={run.error} />
        <Button size="lg" shape="pill" className="w-full" disabled={blocked || run.isPending} onClick={() => run.mutate()}>
          {run.isPending ? progress || 'Mengimpor…' : `Impor ${total} data`}
        </Button>
      </Card>
    </div>
  );
}

function describe(f: Loaded): string {
  if (f.kind === 'ledger') return `Excel · ${f.ledger.candidates.length} baris di lembar "${f.ledger.sheet}", ${f.ledger.accounts.length} rekening`;
  if (f.kind === 'grid') return 'Tabel';
  const p = f.parsed;
  if (p.kind === 'bibit') return `Bibit · ${p.trades.length} transaksi investasi${p.from && p.to ? ` · ${dateLabel(p.from)} sampai ${dateLabel(p.to)}` : ''}`;
  const check = p.rows.length > 1 ? (p.balanceBad === 0 ? 'saldo cocok semua' : `${p.balanceBad} baris saldo tidak cocok`) : '';
  return `${BANK_NAME[p.bank]} · ${p.rows.length} transaksi${p.from && p.to ? ` · ${dateLabel(p.from)} sampai ${dateLabel(p.to)}` : ''}${check ? ` · ${check}` : ''}${p.closing !== null ? ` · saldo akhir ${formatRupiah(p.closing)}` : ''}`;
}
