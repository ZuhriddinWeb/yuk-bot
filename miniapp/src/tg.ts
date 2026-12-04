import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/* Telegram WebApp SDK (index.html dagi telegram-web-app.js) ustidan yupqa qatlam */
type WebApp = {
  initData: string;
  initDataUnsafe: { start_param?: string; user?: { id: number; first_name?: string } };
  ready(): void;
  expand(): void;
  setHeaderColor(c: string): void;
  setBackgroundColor(c: string): void;
  openTelegramLink(url: string): void;
  openLink(url: string): void;
  showConfirm(msg: string, cb: (ok: boolean) => void): void;
  showAlert(msg: string, cb?: () => void): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  HapticFeedback: {
    impactOccurred(s: 'light' | 'medium' | 'heavy'): void;
    notificationOccurred(t: 'success' | 'error' | 'warning'): void;
    selectionChanged(): void;
  };
  platform: string;
  isVersionAtLeast(v: string): boolean;
};

declare global {
  interface Window {
    Telegram?: { WebApp: WebApp };
  }
}

export const tg: WebApp | undefined = window.Telegram?.WebApp;
export const inTelegram = !!tg?.initData;

export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor('#F3F5F9');
    tg.setBackgroundColor('#F3F5F9');
  } catch {
    /* eski klientlar */
  }
}

/** Funksiya shu Telegram versiyasida bormi (brauzerda — yo'q) */
const can = (v: string) => inTelegram && !!tg?.isVersionAtLeast?.(v);

export const haptic = {
  tap: () => can('6.1') && tg!.HapticFeedback.impactOccurred('light'),
  select: () => can('6.1') && tg!.HapticFeedback.selectionChanged(),
  ok: () => can('6.1') && tg!.HapticFeedback.notificationOccurred('success'),
  err: () => can('6.1') && tg!.HapticFeedback.notificationOccurred('error'),
};

export function confirm(msg: string): Promise<boolean> {
  if (inTelegram && tg) return new Promise((res) => tg.showConfirm(msg, res));
  return Promise.resolve(window.confirm(msg));
}

export function alertMsg(msg: string) {
  if (inTelegram && tg) tg.showAlert(msg);
  else window.alert(msg);
}

export function openTelegram(username: string) {
  const url = `https://t.me/${username.replace(/^@/, '')}`;
  if (inTelegram && tg) tg.openTelegramLink(url);
  else window.open(url, '_blank');
}

/** Telegram'ning tizim "Orqaga" tugmasi */
export function useBackButton(to: string | number = -1) {
  const nav = useNavigate();
  useEffect(() => {
    if (!can('6.1')) return;
    const handler = () => (typeof to === 'number' ? nav(to) : nav(to));
    tg!.BackButton.show();
    tg!.BackButton.onClick(handler);
    return () => {
      tg!.BackButton.offClick(handler);
      tg!.BackButton.hide();
    };
  }, [nav, to]);
}
