import { App } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from './api';
import { currentMonth, todayStr } from './format';
import { isNative } from './platform';

interface Plugin {
  update(o: { balance: number; todayExpense: number; budgetRemaining: number | null; showAmounts: boolean }): Promise<void>;
  clear(): Promise<void>;
  status(): Promise<{ placed: number }>;
}

/** Native Android plugin behind the home screen widgets (see android/app/src/main/java/id/catetin/app). */
export const HomeWidget = registerPlugin<Plugin>('HomeWidget');

const SHOW = 'catetin.widget.show';
const CHANGED = 'catetin-widget';

/** Whether widgets may show amounts. Off by default: a widget is visible without unlocking the phone. */
export const widgetPref = {
  get: () => localStorage.getItem(SHOW) === '1',
  set(v: boolean) { localStorage.setItem(SHOW, v ? '1' : '0'); window.dispatchEvent(new Event(CHANGED)); },
};
/** Tell the widget sync that something it depends on (such as the privacy toggle) changed. */
export const widgetChanged = () => window.dispatchEvent(new Event(CHANGED));

/** Android: keep the home screen widgets showing the latest numbers. Only a few totals leave the web layer, never transactions. */
export function useHomeWidgetSync(spaceId: string) {
  const month = currentMonth();
  const q = useQuery({ queryKey: ['dashboard', spaceId, month], queryFn: () => api.dashboard(spaceId, month, todayStr()), enabled: isNative });
  const d = q.data;
  useEffect(() => {
    if (!isNative || !d) return;
    const push = () => {
      const hidden = localStorage.getItem('catetin.hide') === '1';
      void HomeWidget.update({
        balance: d.totalBalance, todayExpense: d.todayExpense,
        budgetRemaining: d.budget.count > 0 ? d.budget.remaining : null,
        showAmounts: widgetPref.get() && !hidden,
      }).catch(() => undefined);
    };
    push();
    window.addEventListener(CHANGED, push);
    return () => window.removeEventListener(CHANGED, push);
  }, [d]);
}

export const clearWidgets = () => { if (isNative) void HomeWidget.clear().catch(() => undefined); };

/** Links from the widgets: `catetin://catat` opens the record chooser, `catetin://beranda` the home page. */
export function useWidgetLinks(onAdd: () => void, onHome: () => void) {
  useEffect(() => {
    if (!isNative) return;
    const go = (url: string | undefined) => {
      if (!url?.startsWith('catetin://')) return;
      if (url.startsWith('catetin://catat')) onAdd(); else onHome();
    };
    void App.getLaunchUrl().then((r) => go(r?.url)).catch(() => undefined);
    const sub = App.addListener('appUrlOpen', (e) => go(e.url));
    return () => { void sub.then((h) => h.remove()); };
  }, [onAdd, onHome]);
}
