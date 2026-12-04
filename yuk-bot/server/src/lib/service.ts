/**
 * Umumiy biznes-mantiq. API (Mini App) ham, bot ham shu funksiyalarni ishlatadi,
 * shuning uchun ikkala joyda natija bir xil bo'ladi.
 */
import { z } from 'zod';
import { db } from '../db/knex.js';
import { config } from '../config.js';
import { baseLoadQuery, endOfDayMs, serializeLoad, whereActive, type LoadDTO } from './loads.js';
import { notifySubscribers, postToChannel, removeFromChannel } from '../bot/notify.js';

import { ServiceError } from './errors.js';
import { getSettings, isActiveCurrency } from './dicts.js';
import { logEvent, type Source } from './events.js';
export { ServiceError };

// ---------- Sana yordamchilari ----------
export function offsetMinutes() {
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(config.tzOffset);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

/** TZ_OFFSET bo'yicha bugungi sana + n kun, "YYYY-MM-DD" */
export function dateFromToday(days = 0) {
  return new Date(Date.now() + offsetMinutes() * 60_000 + days * 86_400_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------- Yuk kiritish sxemasi ----------
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Sana YYYY-MM-DD bo‘lishi kerak');

export const loadSchema = z
  .object({
    fromCountryId: z.number().int().positive(),
    fromRegionId: z.number().int().positive(),
    toCountryId: z.number().int().positive(),
    toRegionId: z.number().int().positive().nullable().optional(),
    title: z.string().trim().min(1).max(150),
    weightT: z.number().positive().max(1000),
    volumeM3: z.number().positive().max(1000).nullable().optional(),
    price: z.number().nonnegative().nullable().optional(),
    currency: z.string().trim().toUpperCase().min(2).max(8).default('USD'),
    priceNegotiable: z.boolean().default(false),
    paymentType: z.string().max(32).nullable().optional(),
    truckType: z.string().max(32).nullable().optional(),
    loadDate: dateStr,
    expiresDate: dateStr,
    note: z.string().max(1000).default(''),
    contactPhone: z.string().max(32).nullable().optional(),
    contactTg: z.string().max(64).nullable().optional(),
    postToChannel: z.boolean().default(false),
  })
  .refine((v) => v.priceNegotiable || v.price != null, { message: 'Narx kiriting yoki "Kelishiladi" ni belgilang' })
  .refine((v) => v.expiresDate >= v.loadDate, { message: 'Tugash sanasi yuklash sanasidan oldin bo‘lmasin' });

export type LoadInput = z.infer<typeof loadSchema>;

async function checkRegions(v: LoadInput) {
  const from = await db('regions').where({ id: v.fromRegionId, country_id: v.fromCountryId }).first();
  if (!from) throw new ServiceError('Jo‘nash viloyati tanlangan davlatga tegishli emas');
  if (v.toRegionId) {
    const to = await db('regions').where({ id: v.toRegionId, country_id: v.toCountryId }).first();
    if (!to) throw new ServiceError('Borish viloyati tanlangan davlatga tegishli emas');
  }
}

function toRow(v: LoadInput) {
  return {
    from_country_id: v.fromCountryId,
    from_region_id: v.fromRegionId,
    to_country_id: v.toCountryId,
    to_region_id: v.toRegionId ?? null,
    title: v.title,
    weight_t: v.weightT,
    volume_m3: v.volumeM3 ?? null,
    price: v.priceNegotiable ? null : v.price ?? null,
    currency: v.currency,
    price_negotiable: v.priceNegotiable,
    payment_type: v.paymentType || null,
    truck_type: v.truckType || null,
    load_date: v.loadDate,
    expires_date: v.expiresDate,
    expires_at: endOfDayMs(v.expiresDate),
    note: v.note || null,
    contact_phone: v.contactPhone?.trim() || null,
    contact_tg: v.contactTg?.trim().replace(/^@/, '') || null,
    updated_at: Date.now(),
  };
}

export function isLoadActive(l: LoadDTO) {
  return l.status === 'active' && l.expiresAt > Date.now();
}

// ---------- Yuklar ----------
export async function getLoad(id: number) {
  const row = await baseLoadQuery().where('l.id', id).first();
  return row ? serializeLoad(row) : null;
}

export async function createLoad(input: unknown, adminId: number) {
  const v = loadSchema.parse(input);
  await checkRegions(v);
  if (!isActiveCurrency(v.currency)) throw new ServiceError('Bunday valyuta yo‘q yoki o‘chirilgan: ' + v.currency);
  const [id] = await db('loads').insert({ ...toRow(v), status: 'active', created_by: adminId, created_at: Date.now() });
  const load = (await getLoad(Number(id)))!;

  // Fon rejimida: kanal posti + obunachilarga xabar (javobni kutdirmaydi)
  void (async () => {
    try {
      if (v.postToChannel) {
        const mid = await postToChannel(load);
        if (mid) await db('loads').where('id', load.id).update({ channel_message_id: mid });
      }
      const sent = await notifySubscribers(load);
      if (sent) console.log(`Yuk #${load.id}: ${sent} obunachiga yuborildi`);
    } catch (e) {
      console.error('Yangi yuk xabarlarida xato:', e);
    }
  })();

  return load;
}

export async function updateLoad(id: number, input: unknown) {
  const v = loadSchema.parse(input);
  await checkRegions(v);
  const current = await db('loads').where('id', id).first();
  if (!current) throw new ServiceError('Topilmadi', 404);
  if (v.currency !== current.currency && !isActiveCurrency(v.currency)) throw new ServiceError('Bunday valyuta yo‘q yoki o‘chirilgan: ' + v.currency);
  const row: Record<string, unknown> = toRow(v);
  // Muddati uzaytirilgan arxivdagi yuk yana faol bo'ladi (yopilgan yuk emas)
  if (current.status === 'archived' && (row.expires_at as number) > Date.now()) row.status = 'active';
  await db('loads').where('id', id).update(row);
  return getLoad(id);
}

export async function extendLoad(id: number, expiresDate: string) {
  const exp = endOfDayMs(dateStr.parse(expiresDate));
  if (exp <= Date.now()) throw new ServiceError('Sana kelajakda bo‘lishi kerak');
  await db('loads').where('id', id).update({ expires_date: expiresDate, expires_at: exp, status: 'active', closed_at: null, updated_at: Date.now() });
  return getLoad(id);
}

export async function setLoadStatus(id: number, status: 'closed' | 'archived') {
  const now = Date.now();
  await db('loads').where('id', id).update({ status, updated_at: now, ...(status === 'closed' ? { closed_at: now } : {}) });
  return getLoad(id);
}

export async function deleteLoad(id: number) {
  const row = await db('loads').where('id', id).first();
  if (!row) return;
  await removeFromChannel(row.channel_message_id ? Number(row.channel_message_id) : null);
  await db('loads').where('id', id).delete();
}

/** Nusxa: barcha maydonlar bir xil, sanalar bugun / +2 kun */
export async function duplicateLoad(id: number, adminId: number, postToChannelToo = false) {
  const l = await getLoad(id);
  if (!l) throw new ServiceError('Topilmadi', 404);
  const today = dateFromToday();
  return createLoad(
    {
      fromCountryId: l.from.countryId, fromRegionId: l.from.regionId,
      toCountryId: l.to.countryId, toRegionId: l.to.regionId,
      title: l.title, weightT: l.weightT, volumeM3: l.volumeM3,
      price: l.price, currency: l.currency, priceNegotiable: l.priceNegotiable,
      paymentType: l.paymentType, truckType: l.truckType,
      loadDate: today, expiresDate: addDays(today, getSettings().defaultExpireDays), note: l.note,
      contactPhone: l.contactPhone, contactTg: l.contactTg,
      postToChannel: postToChannelToo,
    },
    adminId,
  );
}

export type ActiveFilter = { regionId?: number | null; countryId?: number | null; toCountryId?: number | null; truckType?: string | null };

export async function listActiveLoads(f: ActiveFilter, limit = 200, offset = 0) {
  const query = whereActive(baseLoadQuery()).orderBy('l.created_at', 'desc').limit(limit).offset(offset);
  if (f.regionId) query.andWhere('l.from_region_id', f.regionId);
  if (f.countryId) query.andWhere('l.from_country_id', f.countryId);
  if (f.toCountryId) query.andWhere('l.to_country_id', f.toCountryId);
  if (f.truckType) query.andWhere('l.truck_type', f.truckType);
  return (await query).map(serializeLoad);
}

export async function countActiveLoads(f: ActiveFilter) {
  const q = whereActive(db('loads as l').count({ c: '*' }));
  if (f.regionId) q.andWhere('l.from_region_id', f.regionId);
  if (f.countryId) q.andWhere('l.from_country_id', f.countryId);
  if (f.toCountryId) q.andWhere('l.to_country_id', f.toCountryId);
  if (f.truckType) q.andWhere('l.truck_type', f.truckType);
  return Number(((await q.first()) as any)?.c ?? 0);
}

export type AdminTab = 'active' | 'expiring' | 'archived';

export async function listAdminLoads(opts: { status: AdminTab; q?: string; countryId?: number }, limit = 300, offset = 0) {
  const query = baseLoadQuery().orderBy('l.created_at', 'desc').limit(limit).offset(offset);
  applyAdminTab(query, opts.status);
  if (opts.countryId) query.andWhere('l.from_country_id', opts.countryId);
  if (opts.q) {
    const s = `%${opts.q.trim()}%`;
    const asId = Number(opts.q.replace(/\D/g, ''));
    query.andWhere((w) => {
      w.where('l.title', 'like', s).orWhere('fr.name', 'like', s).orWhere('tr.name', 'like', s).orWhere('tc.name', 'like', s);
      if (asId) w.orWhere('l.id', asId);
    });
  }
  return (await query).map(serializeLoad);
}

export async function countAdminLoads(status: AdminTab) {
  const q = db('loads as l').count({ c: '*' });
  applyAdminTab(q, status);
  return Number(((await q.first()) as any)?.c ?? 0);
}

function applyAdminTab(query: any, status: AdminTab) {
  if (status === 'active') whereActive(query);
  if (status === 'expiring') whereActive(query).andWhere('l.expires_at', '<=', endOfDayMs(dateFromToday()));
  if (status === 'archived')
    query.andWhere((w: any) => w.whereIn('l.status', ['archived', 'closed']).orWhere('l.expires_at', '<=', Date.now()));
}

export async function trackContact(id: number, type: 'call' | 'tg' | 'view', userId?: number, source: Source = 'app') {
  const col = type === 'call' ? 'call_clicks' : type === 'tg' ? 'tg_clicks' : 'views';
  await db('loads').where('id', id).increment(col, 1);
  await logEvent(type, { loadId: id, userId, source });
}

// ---------- Hududlar ----------
export type CountryWithCounts = { id: number; name: string; total: number; regions: { id: number; name: string; count: number }[] };

/** Faol davlat -> viloyatlar, faol yuklar soni bilan (yuki borlar tepada) */
export async function regionsWithCounts(): Promise<CountryWithCounts[]> {
  const countries = await db('countries').where('is_active', true).orderBy(['sort', 'id']);
  const regions = await db('regions').where('is_active', true).orderBy(['sort', 'id']);
  const counts: any[] = await whereActive(db('loads as l').select('l.from_region_id').count({ c: '*' }).groupBy('l.from_region_id'));
  const byRegion = new Map(counts.map((r) => [Number(r.from_region_id), Number(r.c)]));

  return countries.map((c: any) => {
    const list = regions
      .filter((r: any) => Number(r.country_id) === Number(c.id))
      .map((r: any) => ({ id: Number(r.id), name: r.name as string, count: byRegion.get(Number(r.id)) ?? 0 }))
      .sort((a, b) => (b.count > 0 ? 1 : 0) - (a.count > 0 ? 1 : 0));
    return { id: Number(c.id), name: c.name, total: list.reduce((s, r) => s + r.count, 0), regions: list };
  });
}

export async function getRegion(id: number) {
  return db('regions as r').join('countries as c', 'c.id', 'r.country_id').where('r.id', id).select('r.id', 'r.name', 'r.country_id', 'c.name as country').first();
}

// ---------- Statistika ----------
export async function getStats() {
  const endToday = endOfDayMs(dateFromToday());
  const n = async (q: any) => Number((await q.first())?.c ?? 0);

  const [active, expiringToday, archived, users, usersToday, blocked] = await Promise.all([
    countAdminLoads('active'),
    countAdminLoads('expiring'),
    countAdminLoads('archived'),
    n(db('users').count({ c: '*' })),
    n(db('users').count({ c: '*' }).where('created_at', '>=', endToday - 24 * 3600 * 1000)),
    n(db('users').count({ c: '*' }).where('is_blocked', true)),
  ]);

  const byRegion: any[] = await whereActive(
    db('loads as l')
      .join('countries as c', 'c.id', 'l.from_country_id')
      .join('regions as r', 'r.id', 'l.from_region_id')
      .select('c.id as country_id', 'c.name as country', 'r.id as region_id', 'r.name as region')
      .count({ c: '*' })
      .groupBy('c.id', 'c.name', 'r.id', 'r.name'),
  );

  const countries = new Map<number, CountryWithCounts>();
  for (const r of byRegion) {
    const cid = Number(r.country_id);
    if (!countries.has(cid)) countries.set(cid, { id: cid, name: r.country, total: 0, regions: [] });
    const c = countries.get(cid)!;
    c.total += Number(r.c);
    c.regions.push({ id: Number(r.region_id), name: r.region, count: Number(r.c) });
  }
  const byCountry = [...countries.values()]
    .map((c) => ({ ...c, regions: c.regions.sort((a, b) => b.count - a.count) }))
    .sort((a, b) => b.total - a.total);

  return { active, expiringToday, archived, users, usersToday, blocked, byCountry };
}

// ---------- Saqlanganlar ----------
export async function listSaved(userId: number) {
  const rows = await baseLoadQuery()
    .join('saved_loads as s', 's.load_id', 'l.id')
    .where('s.user_id', userId)
    .orderBy('s.created_at', 'desc');
  return rows.map((r: any) => {
    const l = serializeLoad(r);
    return { ...l, isActive: isLoadActive(l) };
  });
}

export async function isSaved(userId: number, loadId: number) {
  return !!(await db('saved_loads').where({ user_id: userId, load_id: loadId }).first());
}

export async function setSaved(userId: number, loadId: number, saved: boolean, source: Source = 'app') {
  if (saved) {
    await db('saved_loads').insert({ user_id: userId, load_id: loadId, created_at: Date.now() }).onConflict(['user_id', 'load_id']).ignore();
    await logEvent('save', { loadId, userId, source });
  } else {
    await db('saved_loads').where({ user_id: userId, load_id: loadId }).delete();
  }
}

// ---------- Obunalar ----------
export async function listSubscriptions(userId: number) {
  const rows = await db('subscriptions as s')
    .join('regions as r', 'r.id', 's.from_region_id')
    .leftJoin('countries as c', 'c.id', 's.to_country_id')
    .where('s.user_id', userId)
    .select('s.*', 'r.name as from_region', 'c.name as to_country')
    .orderBy('s.created_at', 'desc');

  const counts = await Promise.all(
    rows.map((s: any) => countActiveLoads({ regionId: s.from_region_id, toCountryId: s.to_country_id, truckType: s.truck_type })),
  );

  return rows.map((s: any, i: number) => ({
    id: Number(s.id),
    fromRegionId: Number(s.from_region_id),
    fromRegion: s.from_region as string,
    toCountryId: s.to_country_id ? Number(s.to_country_id) : null,
    toCountry: (s.to_country as string) ?? null,
    truckType: (s.truck_type as string) ?? null,
    isActive: !!s.is_active,
    matching: counts[i],
  }));
}

export async function createSubscription(userId: number, fromRegionId: number, toCountryId: number | null, truckType: string | null, source: Source = 'app') {
  const count = await db('subscriptions').where('user_id', userId).count({ c: '*' }).first();
  if (Number((count as any)?.c ?? 0) >= 20) throw new ServiceError('Ko‘pi bilan 20 ta obuna');
  const dup = await db('subscriptions')
    .where({ user_id: userId, from_region_id: fromRegionId })
    .andWhere((q) => (toCountryId ? q.where('to_country_id', toCountryId) : q.whereNull('to_country_id')))
    .andWhere((q) => (truckType ? q.where('truck_type', truckType) : q.whereNull('truck_type')))
    .first();
  if (dup) {
    await db('subscriptions').where('id', dup.id).update({ is_active: true });
    return Number(dup.id);
  }
  const [id] = await db('subscriptions').insert({
    user_id: userId,
    from_region_id: fromRegionId,
    to_country_id: toCountryId,
    truck_type: truckType || null,
    is_active: true,
    created_at: Date.now(),
  });
  await logEvent('subscribe', { userId, source });
  return Number(id);
}

export async function setSubscriptionActive(userId: number, id: number, active: boolean) {
  await db('subscriptions').where({ id, user_id: userId }).update({ is_active: active });
}

export async function deleteSubscription(userId: number, id: number) {
  await db('subscriptions').where({ id, user_id: userId }).delete();
}

// ---------- Foydalanuvchilar ----------
export async function listUsers(opts: { q?: string; blocked?: boolean }, limit = 200, offset = 0) {
  const query = db('users as u')
    .leftJoin('subscriptions as s', 's.user_id', 'u.id')
    .select('u.*')
    .count({ subs: 's.id' })
    .groupBy('u.id')
    .orderBy('u.last_seen_at', 'desc')
    .limit(limit)
    .offset(offset);
  if (opts.blocked !== undefined) query.where('u.is_blocked', opts.blocked);
  if (opts.q) {
    const s = `%${opts.q.trim().replace(/^@/, '')}%`;
    query.where((w) => w.where('u.first_name', 'like', s).orWhere('u.username', 'like', s).orWhere('u.phone', 'like', s));
  }
  const rows: any[] = await query;
  return rows.map((u) => ({
    id: Number(u.id),
    firstName: u.first_name as string | null,
    lastName: u.last_name as string | null,
    username: u.username as string | null,
    phone: u.phone as string | null,
    isBlocked: !!u.is_blocked,
    blockReason: u.block_reason as string | null,
    isAdmin: config.adminIds.includes(Number(u.id)),
    subscriptions: Number(u.subs),
    createdAt: Number(u.created_at),
    lastSeenAt: Number(u.last_seen_at),
  }));
}

export async function setUserBlocked(adminId: number, userId: number, blocked: boolean, reason?: string) {
  if (blocked && userId === adminId) throw new ServiceError('O‘zingizni bloklay olmaysiz');
  if (blocked && config.adminIds.includes(userId)) throw new ServiceError('Adminni bloklab bo‘lmaydi');
  await db('users').where('id', userId).update({ is_blocked: blocked, block_reason: blocked ? reason ?? null : null });
}
