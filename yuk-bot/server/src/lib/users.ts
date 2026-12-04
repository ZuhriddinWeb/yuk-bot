import { db } from '../db/knex.js';
import type { TgUser } from './telegramAuth.js';

export type UserRow = {
  id: number;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  phone: string | null;
  lang: string;
  is_blocked: number | boolean;
  block_reason: string | null;
  created_at: number;
  last_seen_at: number;
};

/** Foydalanuvchini yaratadi yoki ismini/oxirgi faolligini yangilaydi */
export async function upsertUser(tg: TgUser): Promise<UserRow> {
  const now = Date.now();
  const profile = {
    first_name: tg.first_name ?? null,
    last_name: tg.last_name ?? null,
    username: tg.username ?? null,
    last_seen_at: now,
  };
  // Bir vaqtda kelgan so'rovlarda ham dublikat bo'lmaydi (SQLite va MySQL ikkalasida ishlaydi)
  await db('users')
    .insert({ id: tg.id, ...profile, lang: tg.language_code === 'ru' ? 'ru' : 'uz', is_blocked: false, created_at: now })
    .onConflict('id')
    .merge(profile);
  return db('users').where('id', tg.id).first();
}
