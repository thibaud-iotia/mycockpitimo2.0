/**
 * Notification centre state and system notifications (browser, installed PWA, Electron on Windows).
 * Computed on the device when the app is open; read/shown ids are a per-device convenience kept in
 * localStorage (guarded: private mode just forgets them).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { safeStorage } from '@/data/storage';
import { computeNotifications, EMPTY_STATE, pruneState, type AppNotification, type NotificationState } from '@/domain/notifications';
import { useCockpitData } from './providers';

const KEY = 'mci-notifications';
const store = safeStorage();

const load = (): NotificationState => {
  try {
    const s = JSON.parse(store.get(KEY) ?? 'null') as NotificationState | null;
    return s && Array.isArray(s.read) && Array.isArray(s.shown) ? s : EMPTY_STATE;
  } catch {
    return EMPTY_STATE;
  }
};

export type SystemPermission = 'unsupported' | NotificationPermission;

export const systemPermission = (): SystemPermission => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

/** Must be called from a click (browsers refuse permission prompts without a user gesture). */
export const requestSystemPermission = async (): Promise<SystemPermission> => {
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
};

/** Show one notification through the OS; clicking it brings the app back on the right screen. */
const showSystem = async (n: AppNotification, open: (to: string) => void) => {
  const options = { body: n.body, tag: n.id, icon: './icons/icon-192.png', data: { url: `./#${n.to}` } };
  try {
    const shown = new Notification(n.title, options);
    shown.onclick = () => {
      window.focus();
      open(n.to);
      shown.close();
    };
  } catch {
    // Some platforms (Android Chrome) only allow notifications through the service worker.
    try {
      const reg = await navigator.serviceWorker?.ready;
      await reg?.showNotification(n.title, options);
    } catch {
      /* not available: the in-app centre still lists it */
    }
  }
};

export function useNotifications(today: Date = new Date()) {
  const { c, d } = useCockpitData();
  const navigate = useNavigate();
  const day = today.toISOString().slice(0, 10);
  // Recomputed when the data or the day changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => computeNotifications(c, d.analysis, today), [c, d.analysis, day]);
  // Read ids drive the UI; "shown" ids only matter to the OS notifications and live in storage only.
  const [read, setRead] = useState<string[]>(() => load().read);

  const saveRead = useCallback((next: string[]) => {
    setRead(next);
    store.set(KEY, JSON.stringify({ ...load(), read: next }));
  }, []);

  // System notifications for what the OS has not shown yet (only once permission is granted).
  useEffect(() => {
    const pruned = pruneState(load(), items);
    const fresh = items.filter((n) => !pruned.shown.includes(n.id));
    const granted = systemPermission() === 'granted';
    if (granted) fresh.forEach((n) => void showSystem(n, navigate));
    const next: NotificationState = { read: pruned.read, shown: granted ? [...pruned.shown, ...fresh.map((n) => n.id)] : pruned.shown };
    store.set(KEY, JSON.stringify(next));
  }, [items, navigate]);

  const unread = items.filter((n) => !read.includes(n.id));
  return {
    items,
    unread,
    isRead: (id: string) => read.includes(id),
    markRead: (id: string) => !read.includes(id) && saveRead(pruneState({ read: [...read, id], shown: [] }, items).read),
    markAllRead: () => saveRead(items.map((n) => n.id)),
  };
}
