import { BarChart3, Home, PieChart, Plus, TrendingUp, UserRound, Wallet, Target, LineChart, Users, ReceiptText, HandCoins } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import type { QuickEntry } from '@catetin/core';
import { AddTransactionSheet } from '../features/transactions/AddTransactionSheet';
import { CaptureChooser, OfflineNotice, type CaptureMode } from '../features/transactions/CaptureChooser';
import { QuickEntrySheet } from '../features/transactions/QuickEntrySheet';
import { SplitBillSheet } from '../features/transactions/SplitBillSheet';
import { api } from '../lib/api';
import { flushQueue, useConnectivity } from '../lib/offline';
import { useSession } from '../lib/session';
import { cx } from './ui';

const AddCtx = createContext<() => void>(() => {});
export const useAddTransaction = () => useContext(AddCtx);

const bottom = [
  { to: '/', label: 'Beranda', icon: Home, end: true },
  { to: '/laporan', label: 'Laporan', icon: BarChart3 },
  null,
  { to: '/anggaran', label: 'Anggaran', icon: PieChart },
  { to: '/investasi', label: 'Investasi', icon: TrendingUp },
] as const;

const side = [
  { to: '/', label: 'Beranda', icon: Home, end: true },
  { to: '/transaksi', label: 'Transaksi', icon: ReceiptText },
  { to: '/laporan', label: 'Laporan', icon: BarChart3 },
  { to: '/anggaran', label: 'Anggaran', icon: PieChart },
  { to: '/investasi', label: 'Investasi', icon: TrendingUp },
  { to: '/pasar', label: 'Pasar', icon: LineChart },
  { to: '/dompet', label: 'Dompet', icon: Wallet },
  { to: '/tujuan', label: 'Tujuan', icon: Target },
  { to: '/hutang', label: 'Hutang piutang', icon: HandCoins },
  { to: '/space', label: 'Space', icon: Users },
];

export function Layout() {
  const { user, spaces, space, setSpaceId } = useSession();
  type Step = 'choose' | CaptureMode | null;
  const [step, setStep] = useState<Step>(null);
  const [prefill, setPrefill] = useState<QuickEntry | null>(null);
  const nav = useNavigate();
  const qc = useQueryClient();
  const { online, pending } = useConnectivity();
  // Keep what the entry form needs in cache so recording keeps working offline.
  useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id) });
  useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id) });
  const close = () => { setStep(null); setPrefill(null); };

  // Send entries saved while offline as soon as we're back online (and once at startup).
  useEffect(() => {
    if (!online || pending === 0) return;
    void flushQueue().then((n) => { if (n > 0) void qc.invalidateQueries(); });
  }, [online, pending, qc]);

  return (
    <AddCtx.Provider value={() => setStep('choose')}>
      <div className="mx-auto flex min-h-dvh max-w-6xl">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 border-r border-line px-4 py-6 md:flex">
          <Link to="/" className="mb-5 flex items-center gap-2 px-2 text-xl font-extrabold text-brand-800">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-700 text-white">✓</span>Catetin
          </Link>
          <nav aria-label="Menu utama" className="flex flex-col gap-0.5">
            {side.map(({ to, label, icon: I, ...r }) => (
              <NavLink key={to} to={to} end={'end' in r} className={({ isActive }) => cx('flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition', isActive ? 'bg-brand-50 text-brand-800' : 'text-muted hover:bg-white hover:text-ink')}>
                <I size={18} aria-hidden />{label}
              </NavLink>
            ))}
          </nav>
          <button onClick={() => setStep('choose')} className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 font-semibold text-white hover:bg-brand-800">
            <Plus size={18} aria-hidden /> Catat transaksi
          </button>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-canvas/90 px-4 py-3 backdrop-blur md:px-8">
            <div className="flex items-center gap-2 md:hidden">
              <span className="grid size-8 place-items-center rounded-lg bg-brand-700 text-sm text-white">✓</span>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">Space aktif</span>
              <span aria-hidden>{space.kind === 'family' ? '👨‍👩‍👧' : '👤'}</span>
              <select
                aria-label="Space aktif" value={space.id} onChange={(e) => setSpaceId(e.target.value)}
                className="min-h-10 max-w-48 rounded-xl border border-line bg-white px-3 font-semibold outline-none focus:border-brand-600"
              >
                {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <Link to="/akun" aria-label="Akun" className="grid size-10 place-items-center rounded-full bg-brand-100 text-sm font-extrabold text-brand-800">
              {user.name.slice(0, 1).toUpperCase() || <UserRound size={18} />}
            </Link>
          </header>
          <main className="flex-1 px-4 pb-28 pt-2 md:px-8 md:pb-10">
            <div className="mx-auto max-w-3xl">
              <div className="mb-3 empty:hidden"><OfflineNotice compact /></div>
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      <nav aria-label="Navigasi bawah" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur md:hidden">
        <ul className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-1.5">
          {bottom.map((it, i) => it ? (
            <li key={it.to}>
              <NavLink to={it.to} end={'end' in it} className={({ isActive }) => cx('flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', isActive ? 'text-brand-700' : 'text-muted')}>
                <it.icon size={21} aria-hidden />{it.label}
              </NavLink>
            </li>
          ) : (
            <li key={i} className="flex justify-center">
              <button aria-label="Catat transaksi" onClick={() => setStep('choose')} className="-mt-5 grid size-14 place-items-center rounded-full bg-brand-700 text-white shadow-lg shadow-brand-700/30 ring-4 ring-white hover:bg-brand-800">
                <Plus size={26} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <CaptureChooser
        open={step === 'choose'} onClose={close}
        onPick={(m) => { if (m === 'debt') { close(); nav('/hutang'); } else setStep(m); }}
      />
      <QuickEntrySheet
        open={step === 'type' || step === 'voice'} voice={step === 'voice'} onClose={close}
        onParsed={(e) => { setPrefill(e); setStep('manual'); }}
      />
      <SplitBillSheet open={step === 'split'} onClose={close} />
      <AddTransactionSheet open={step === 'manual'} onClose={close} initial={prefill} />
    </AddCtx.Provider>
  );
}
