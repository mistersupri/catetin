import { registerPlugin } from '@capacitor/core';

export interface CapturedNotification { id: string; app: string; title: string; text: string; postedAt: number }

interface Plugin {
  status(): Promise<{ enabled: boolean; lastSeenAt?: number; lastCapturedAt?: number; alerts?: boolean }>;
  setAlerts(o: { enabled: boolean }): Promise<void>;
  openSettings(): Promise<void>;
  pending(): Promise<{ items: CapturedNotification[] }>;
  dismiss(o: { id: string }): Promise<void>;
}

/** Native Android plugin (see android/app/src/main/java/id/catetin/app). Only callable inside the app. */
export const NotificationCapture = registerPlugin<Plugin>('NotificationCapture');
