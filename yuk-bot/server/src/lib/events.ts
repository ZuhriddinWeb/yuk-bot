import { db } from '../db/knex.js';

export type EventType = 'view' | 'call' | 'tg' | 'save' | 'subscribe' | 'open';
export type Source = 'app' | 'bot';

/** Hodisani yozish. Xato bo'lsa asosiy jarayonni to'xtatmaydi. */
export async function logEvent(type: EventType, opts: { loadId?: number | null; userId?: number | null; source?: Source } = {}) {
  try {
    await db('events').insert({
      type,
      load_id: opts.loadId ?? null,
      user_id: opts.userId ?? null,
      source: opts.source ?? 'app',
      created_at: Date.now(),
    });
  } catch (e) {
    console.warn('Event yozilmadi:', (e as Error).message);
  }
}

/** "Ochildi" hodisasi: bir foydalanuvchi uchun har 30 daqiqada ko'pi bilan bitta (DAU hisoblash uchun) */
const lastOpen = new Map<string, number>();
export function logOpen(userId: number, source: Source) {
  const key = `${source}:${userId}`;
  const now = Date.now();
  if (now - (lastOpen.get(key) ?? 0) < 30 * 60_000) return;
  lastOpen.set(key, now);
  if (lastOpen.size > 50_000) lastOpen.clear();
  void logEvent('open', { userId, source });
}
