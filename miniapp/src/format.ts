import type { Load } from './types';

/** Valyuta belgilari — admin spravochnikidan yuklanadi (store.tsx) */
let CUR: Record<string, string> = { USD: '$', UZS: 'so‘m', RUB: '₽', KZT: '₸' };
export function setCurrencySymbols(list: { code: string | null; name: string }[]) {
  CUR = { ...CUR, ...Object.fromEntries(list.filter((c) => c.code).map((c) => [c.code!, c.name])) };
}
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

export function price(l: Pick<Load, 'price' | 'currency' | 'priceNegotiable'>) {
  if (l.priceNegotiable || l.price == null) return 'Kelishiladi';
  return `${Math.round(l.price).toLocaleString('ru-RU').replace(/ |,/g, ' ')} ${CUR[l.currency] ?? l.currency}`;
}

/** "2026-12-03" -> "3-dekabr" */
export function day(date: string) {
  const [, m, d] = date.split('-').map(Number);
  return `${d}-${MONTHS[m - 1] ?? ''}`;
}

export function dayShort(date: string) {
  const [, m, d] = date.split('-').map(Number);
  return `${d}-${(MONTHS[m - 1] ?? '').slice(0, 3)}`;
}

/** Status yorlig'i: "2 kun qoldi", "bugun tugaydi" */
export function remaining(l: Load): { text: string; tone: 'green' | 'amber' | 'gray' } {
  const now = Date.now();
  if (l.status !== 'active' || l.expiresAt <= now) return { text: 'Muddati tugagan', tone: 'gray' };
  const days = Math.floor((l.expiresAt - now) / 86_400_000);
  if (days < 1) return { text: 'Faol · bugun tugaydi', tone: 'amber' };
  return { text: `Faol · ${days} kun qoldi`, tone: 'green' };
}

export function todayISO(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function ago(ms: number) {
  const diff = Date.now() - ms;
  if (diff < 5 * 60_000) return 'hozir';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} daq oldin`;
  if (diff < 86_400_000) return 'bugun';
  if (diff < 2 * 86_400_000) return 'kecha';
  return `${Math.floor(diff / 86_400_000)} kun oldin`;
}
