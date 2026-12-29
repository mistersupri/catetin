import { TrendingDown, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePrivacy } from '../../components/kit';
import { formatRupiah } from '../../lib/format';

/** Assets minus debts at a glance, with how much of the assets is owed. */
export function NetWorthCard({ assets, debts, walletCount, cashflow }: { assets: number; debts: number; walletCount: number; cashflow: number }) {
  const privacy = usePrivacy();
  const mask = (v: number) => (privacy.hidden ? '••••••' : formatRupiah(v));
  const net = assets - debts;
  const owed = assets > 0 ? Math.min(1, debts / assets) : 0;
  const Flow = cashflow >= 0 ? TrendingUp : TrendingDown;
  return (
    <Link to="/kekayaan" aria-label="Kekayaan bersih, lihat rinciannya" data-testid="net-worth-card" className="block rounded-3xl bg-gradient-to-br from-blue-200 via-sky-100 to-indigo-100 p-5 text-slate-900 shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-bold">Kekayaan bersih</h2>
        <span className="shrink-0 rounded-full bg-white/70 px-3 py-1 text-xs font-bold text-slate-700">{walletCount} dompet</span>
      </div>
      <p className="num mt-2 text-[34px] font-extrabold leading-none tracking-tight" data-testid="net-worth">{privacy.hidden ? 'Rp ••••••' : formatRupiah(net)}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div><p className="flex items-center gap-1.5 text-slate-600"><span className="size-2 rounded-full bg-slate-800" aria-hidden />Total aset</p><p className="num mt-0.5 font-bold" data-testid="net-assets">{privacy.hidden ? 'Rp ••••••' : formatRupiah(assets)}</p></div>
        <div><p className="flex items-center gap-1.5 text-slate-600"><span className="size-2 rounded-full bg-red-500" aria-hidden />Hutang</p><p className="num mt-0.5 font-bold" data-testid="net-debts">{privacy.hidden ? 'Rp ••••••' : formatRupiah(debts)}</p></div>
      </div>
      <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-white/60" role="img" aria-label={`Hutang ${Math.round(owed * 100)} persen dari aset`}>
        <span className="h-full bg-slate-800 transition-[width] duration-700" style={{ width: `${(1 - owed) * 100}%` }} />
        <span className="h-full bg-red-500 transition-[width] duration-700" style={{ width: `${owed * 100}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-slate-600">
        <span>{assets > 0 ? `Hutang ${Math.round(owed * 100)}% dari aset` : 'Belum ada aset'}</span>
        <span className="font-bold text-slate-800">{assets > 0 ? `Bebas hutang ${Math.round((1 - owed) * 100)}%` : ''}</span>
      </div>
      <p className={`mt-3 flex items-center gap-1.5 text-sm font-semibold ${cashflow >= 0 ? 'text-emerald-700' : 'text-red-600'}`} data-testid="net-cashflow">
        <Flow className="size-4" aria-hidden />
        {privacy.hidden ? '••••' : `${cashflow >= 0 ? '+' : '−'}${formatRupiah(Math.abs(cashflow))}`} <span className="font-medium text-slate-600">arus kas bulan ini</span>
      </p>
    </Link>
  );
}
