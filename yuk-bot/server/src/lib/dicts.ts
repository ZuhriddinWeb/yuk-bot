/**
 * Spravochniklar (transport turlari, yuk nomlari, to'lov turlari, valyutalar) va umumiy sozlamalar.
 * Tez-tez o'qiladi, kam o'zgaradi — shuning uchun xotirada keshlanadi, har o'zgarishda yangilanadi.
 */
import { z } from 'zod';
import { db } from '../db/knex.js';
import { config } from '../config.js';
import { ServiceError } from './errors.js';

export const DICT_KINDS = ['truck', 'cargo', 'payment', 'currency'] as const;
export type DictKind = (typeof DICT_KINDS)[number];

export type DictItem = { id: number; kind: DictKind; name: string; code: string | null; sort: number; isActive: boolean };

export type Settings = {
  contactPhone: string;
  contactTg: string;
  defaultExpireDays: number;
  channelPostDefault: boolean;
};

const SETTING_KEYS: Record<keyof Settings, string> = {
  contactPhone: 'contact_phone',
  contactTg: 'contact_tg',
  defaultExpireDays: 'default_expire_days',
  channelPostDefault: 'channel_post_default',
};

let items: DictItem[] = [];
let settings: Settings = defaults();

function defaults(): Settings {
  return { contactPhone: config.defaultPhone, contactTg: config.defaultTg, defaultExpireDays: 2, channelPostDefault: true };
}

export async function reloadDicts() {
  const rows = await db('dict_items').orderBy(['kind', 'sort', 'id']);
  items = rows.map((r: any) => ({
    id: Number(r.id),
    kind: r.kind,
    name: r.name,
    code: r.code ?? null,
    sort: Number(r.sort),
    isActive: !!r.is_active,
  }));

  const s = defaults();
  const kv = new Map((await db('settings')).map((r: any) => [r.key as string, r.value as string | null]));
  const get = (k: keyof Settings) => kv.get(SETTING_KEYS[k]);
  if (get('contactPhone')) s.contactPhone = get('contactPhone')!;
  if (get('contactTg')) s.contactTg = get('contactTg')!.replace(/^@/, '');
  if (get('defaultExpireDays')) s.defaultExpireDays = Math.min(60, Math.max(0, Number(get('defaultExpireDays')) || 2));
  if (get('channelPostDefault') != null) s.channelPostDefault = get('channelPostDefault') === '1';
  settings = s;
}

// ---- Sinxron o'qish (kesh) ----
export const getSettings = () => settings;

export function dict(kind: DictKind, includeInactive = false) {
  return items.filter((i) => i.kind === kind && (includeInactive || i.isActive));
}

export const dictById = (id: number) => items.find((i) => i.id === id);

export function currencySymbol(code: string) {
  return items.find((i) => i.kind === 'currency' && i.code === code)?.name ?? code;
}

export function isActiveCurrency(code: string) {
  return items.some((i) => i.kind === 'currency' && i.isActive && i.code === code);
}

/** Ochiq ma'lumot (Mini App va bot uchun): faol elementlar + sozlamalar */
export function publicDicts() {
  const pick = (k: DictKind) => dict(k).map(({ id, name, code }) => ({ id, name, code }));
  return { truck: pick('truck'), cargo: pick('cargo'), payment: pick('payment'), currency: pick('currency'), settings };
}

// ---- Admin: o'zgartirish ----
export const dictInput = z.object({
  kind: z.enum(DICT_KINDS),
  name: z.string().trim().min(1).max(100),
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{2,8}$/, 'Valyuta kodi: 3 ta lotin harf, masalan USD').optional().nullable(),
});

export async function createDictItem(input: unknown) {
  const v = dictInput.parse(input);
  if (v.kind === 'currency' && !v.code) throw new ServiceError('Valyuta uchun kod kerak (masalan USD)');
  const dup = items.find((i) => i.kind === v.kind && (i.name.toLowerCase() === v.name.toLowerCase() || (v.code && i.code === v.code)));
  if (dup) throw new ServiceError('Bu nom ro‘yxatda bor');
  const max = Math.max(-1, ...dict(v.kind, true).map((i) => i.sort));
  const [id] = await db('dict_items').insert({
    kind: v.kind,
    name: v.name,
    code: v.kind === 'currency' ? v.code : null,
    sort: max + 1,
    is_active: true,
    created_at: Date.now(),
  });
  await reloadDicts();
  return dictById(Number(id));
}

export async function updateDictItem(id: number, patch: { name?: string; isActive?: boolean }) {
  const cur = dictById(id);
  if (!cur) throw new ServiceError('Topilmadi');
  const upd: Record<string, unknown> = {};
  if (patch.isActive !== undefined) upd.is_active = patch.isActive;
  if (patch.name !== undefined && patch.name.trim() && patch.name.trim() !== cur.name) {
    const name = patch.name.trim();
    upd.name = name;
    // Nomi o'zgarsa — yuklar va obunalardagi eski nomni ham yangilaymiz (moslik buzilmasin)
    if (cur.kind === 'truck') {
      await db('loads').where('truck_type', cur.name).update({ truck_type: name });
      await db('subscriptions').where('truck_type', cur.name).update({ truck_type: name });
    }
    if (cur.kind === 'payment') await db('loads').where('payment_type', cur.name).update({ payment_type: name });
  }
  if (cur.kind === 'currency' && patch.isActive === false && dict('currency').length <= 1) {
    throw new ServiceError('Kamida bitta valyuta faol bo‘lishi kerak');
  }
  if (Object.keys(upd).length) await db('dict_items').where('id', id).update(upd);
  await reloadDicts();
  return dictById(id);
}

export async function deleteDictItem(id: number) {
  const cur = dictById(id);
  if (!cur) return;
  if (cur.kind === 'currency') {
    const used = await db('loads').where('currency', cur.code).first();
    if (used) throw new ServiceError('Bu valyutada yuklar bor. O‘chirish o‘rniga o‘chirib qo‘ying (yashiring).');
    if (dict('currency').length <= 1) throw new ServiceError('Kamida bitta valyuta qolishi kerak');
  }
  // truck/cargo/payment yuklarda matn sifatida saqlanadi — o'chirish eski yuklarga ta'sir qilmaydi
  await db('dict_items').where('id', id).delete();
  await reloadDicts();
}

export async function reorderDict(kind: DictKind, ids: number[]) {
  await db.transaction(async (trx) => {
    for (let i = 0; i < ids.length; i++) await trx('dict_items').where({ id: ids[i], kind }).update({ sort: i });
  });
  await reloadDicts();
}

export const settingsInput = z
  .object({
    contactPhone: z.string().trim().max(32),
    contactTg: z.string().trim().max(64),
    defaultExpireDays: z.number().int().min(0).max(60),
    channelPostDefault: z.boolean(),
  })
  .partial();

export async function saveSettings(input: unknown) {
  const v = settingsInput.parse(input);
  for (const [k, val] of Object.entries(v) as [keyof Settings, unknown][]) {
    const value = typeof val === 'boolean' ? (val ? '1' : '0') : String(val ?? '').replace(/^@/, '');
    await db('settings').insert({ key: SETTING_KEYS[k], value }).onConflict('key').merge({ value });
  }
  await reloadDicts();
  return settings;
}
