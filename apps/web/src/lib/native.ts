import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { isNative } from './platform';

/** Android shell wiring: status bar and the hardware back button. No-op in a browser. */
export function initNative() {
  if (!isNative) return;
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {});
  // Android 15+ draws edge to edge (the header paints behind a transparent bar); older Androids need the colour.
  void StatusBar.setBackgroundColor({ color: '#ffffff' }).catch(() => {});

  void App.addListener('backButton', ({ canGoBack }) => {
    // 1. An open sheet/dialog closes first (Radix listens for Escape).
    if (document.querySelector('[role="dialog"][data-state="open"]')) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return;
    }
    // 2. Otherwise go back through history, and leave the app from the first screen.
    if (canGoBack || window.history.length > 1) window.history.back();
    else void App.exitApp();
  });
}
