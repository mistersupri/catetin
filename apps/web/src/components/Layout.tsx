import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, ChartColumn, ChartPie, HandCoins, House, Inbox, LayoutGrid, LineChart, Plus, ReceiptText, Target, TrendingUp, UserRound, Users, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { QuickEntry } from '@catetin/core';
import { AddTransactionSheet } from '../features/transactions/AddTransactionSheet';
import { CaptureChooser, OfflineNotice, type CaptureMode } from '../features/transactions/CaptureChooser';
import { useNotificationSync } from '../lib/captureSync';
import { useHomeWidgetSync, useWidgetLinks } from '../lib/homeWidget';
import { useInboxAlerts } from '../lib/inboxAlerts';
import { ReceiptSheet } from '../features/transactions/ReceiptSheet';
import { QuickEntrySheet } from '../features/transactions/QuickEntrySheet';
import { SplitBillSheet } from '../features/transactions/SplitBillSheet';
import { api } from '../lib/api';
import { flushQueue, useConnectivity } from '../lib/offline';
import { useSession } from '../lib/session';
import { Avatar, useAvatar } from './Avatar';
import { Select, cx } from './kit';

const AddCtx = createContext<() => void>(() => {});
export const useAddTransaction = () => useContext(AddCtx);
const TransferCtx = createContext<() => void>(() => {});
/** Opens the entry form already set to a transfer between wallets. */
export const useAddTransfer = () => useContext(TransferCtx);

/** The space picker, shared by the page header and the blue home header. */
export function SpaceSwitcher({ className, dark }: { className?: string; dark?: boolean }) {
  const { spaces, space, setSpaceId } = useSession();
  return (
    <div className={className}>
      <Select aria-label="Space aktif" value={space.id} onChange={(e) => setSpaceId(e.target.value)} className={cx('min-h-10 rounded-full font-semibold', dark && 'border-white/25 bg-white/12 text-white backdrop-blur [&_svg]:text-white/80')}>
        {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </Select>
    </div>
  );
}

export const Wordmark = ({ className }: { className?: string }) => (
  <span className={cx('text-2xl font-extrabold tracking-tight text-primary', className)}>catetin</span>
);

const bottom = [
  { to: '/', label: 'Beranda', icon: House, end: true },
  { to: '/dompet', label: 'Dompet', icon: Wallet },
  null,
  { to: '/laporan', label: 'Laporan', icon: ChartPie },
  { to: '/akun', label: 'Akun', icon: LayoutGrid },
] as const;

const side: { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: boolean }[] = [
  { to: '/', label: 'Beranda', icon: House, end: true },
  { to: '/kotak-masuk', label: 'Kotak masuk', icon: Inbox, badge: true },
  { to: '/transaksi', label: 'Transaksi', icon: ReceiptText },
  { to: '/laporan', label: 'Laporan', icon: ChartColumn },
  { to: '/anggaran', label: 'Anggaran', icon: ChartPie },
  { to: '/investasi', label: 'Investasi', icon: TrendingUp },
  { to: '/pasar', label: 'Pasar', icon: LineChart },
  { to: '/kurs', label: 'Konversi kurs', icon: ArrowLeftRight },
  { to: '/dompet', label: 'Dompet', icon: Wallet },
  { to: '/tujuan', label: 'Tujuan', icon: Target },
  { to: '/hutang', label: 'Hutang piutang', icon: HandCoins },
  { to: '/space', label: 'Space', icon: Users },
  { to: '/akun', label: 'Akun', icon: UserRound },
];

export function Layout() {
  const { user, space } = useSession();
  const [avatar] = useAvatar(user.id);
  type Step = 'choose' | CaptureMode | null;
  const [step, setStep] = useState<Step>(null);
  const [prefill, setPrefill] = useState<QuickEntry | null>(null);
  const nav = useNavigate();
  const loc = useLocation();
  const qc = useQueryClient();
  const { online, pending } = useConnectivity();
  const close = () => { setStep(null); setPrefill(null); };
  // Keep what the entry form needs in cache so recording keeps working offline.
  useNotificationSync(space.id);
  useInboxAlerts(space.id);
  useHomeWidgetSync(space.id);
  const openChooser = useCallback(() => setStep('choose'), []);
  const goHome = useCallback(() => nav('/'), [nav]);
  useWidgetLinks(openChooser, goHome);
  const counts = useQuery({ queryKey: ['capture-counts', space.id], queryFn: () => api.captureCounts(space.id), refetchInterval: 60_000 });
  useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id) });
  useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id) });

  // Send entries saved while offline as soon as we're back online (and once at startup).
  useEffect(() => {
    if (!online || pending === 0) return;
    void flushQueue().then((n) => { if (n > 0) void qc.invalidateQueries(); });
  }, [online, pending, qc]);

  return (
    <AddCtx.Provider value={() => setStep('choose')}>
      <TransferCtx.Provider value={() => { setPrefill({ type: 'transfer', amount: 0, categoryId: null, note: '' }); setStep('manual'); }}>
      <div className="mx-auto flex min-h-dvh max-w-6xl">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r px-4 py-6 md:flex">
          <Link to="/" className="mb-6 px-3"><Wordmark /></Link>
          <nav aria-label="Menu utama" className="flex flex-col gap-0.5">
            {side.map(({ to, label, icon: I, end, badge }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors', isActive ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                <I className="size-[18px]" aria-hidden />{label}
                {badge && !!counts.data?.pending && <span data-testid="inbox-badge" className="ml-auto grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold leading-5 text-primary-foreground">{counts.data.pending}</span>}
              </NavLink>
            ))}
          </nav>
          <button onClick={() => setStep('choose')} className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/40 outline-none">
            <Plus className="size-5" aria-hidden /> Catat transaksi
          </button>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {loc.pathname !== '/' && (
            <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-background/85 px-5 pb-3 pt-safe backdrop-blur-md md:px-8 md:pt-3">
              <Link to="/" className="md:hidden"><Wordmark /></Link>
              <span className="hidden md:block" />
              <div className="flex items-center gap-2.5">
                <SpaceSwitcher className="w-36 md:w-44" />
                <Link to="/akun" aria-label="Profil dan akun" className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40"><Avatar id={avatar} className="size-10 ring-2 ring-white" /></Link>
              </div>
            </header>
          )}
          <main className={cx('flex-1 px-5 pb-32 md:px-8 md:pb-10', loc.pathname === '/' ? 'pt-0' : 'pt-2')}>
            <div className="mx-auto max-w-3xl">
              <div className="mb-3 empty:hidden"><OfflineNotice compact /></div>
              <div key={loc.pathname} className="page-enter"><Outlet /></div>
            </div>
          </main>
        </div>
      </div>

      <nav aria-label="Navigasi bawah" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 md:hidden" style={{ paddingBottom: 'max(0.75rem, var(--safe-bottom))' }}>
        <ul className="glass pointer-events-auto mx-auto grid max-w-sm grid-cols-5 items-center rounded-full p-1.5" data-testid="floating-nav">
          {bottom.map((it, i) => it ? (
            <li key={it.to}>
              <NavLink to={it.to} end={'end' in it} aria-label={it.label} className={({ isActive }) => cx('mx-auto grid size-12 place-items-center rounded-full outline-none transition-all duration-200 active:scale-90 focus-visible:ring-3 focus-visible:ring-ring/40', isActive ? 'bg-primary text-primary-foreground shadow-md shadow-primary/30' : 'text-[#2a3a5c] hover:bg-white/60')}>
                <it.icon className="size-[22px]" aria-hidden />
              </NavLink>
            </li>
          ) : (
            <li key={i} className="flex justify-center">
              <button aria-label="Catat transaksi" onClick={() => setStep('choose')} className="grid size-12 shrink-0 place-items-center rounded-full bg-[#0b1f55] text-white shadow-md shadow-[#0b1f55]/40 outline-none transition active:scale-90 focus-visible:ring-3 focus-visible:ring-primary/40">
                <Plus className="size-6" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <CaptureChooser
        open={step === 'choose'} onClose={close}
        onPick={(m) => { if (m === 'debt') { close(); nav('/hutang'); } else if (m === 'notification') { close(); nav('/kotak-masuk'); } else setStep(m); }}
      />
      <QuickEntrySheet
        open={step === 'type' || step === 'voice'} voice={step === 'voice'} onClose={close}
        onParsed={(e) => { setPrefill(e); setStep('manual'); }}
      />
      <ReceiptSheet open={step === 'receipt'} onClose={close} onRead={(e) => { setPrefill(e); setStep('manual'); }} />
      <SplitBillSheet open={step === 'split'} onClose={close} />
      <AddTransactionSheet open={step === 'manual'} onClose={close} initial={prefill} />
      </TransferCtx.Provider>
    </AddCtx.Provider>
  );
}
