import type { Knex } from 'knex';
import { db } from '../db/knex.js';
import { config } from '../config.js';
import { currencySymbol, getSettings } from './dicts.js';

/** "2026-12-05" -> shu kunning 23:59:59 (TZ_OFFSET bo'yicha), epoch ms */
export function endOfDayMs(date: string): number {
  const ms = Date.parse(`${date}T23:59:59${config.tzOffset}`);
  if (Number.isNaN(ms)) throw new Error('Noto‘g‘ri sana: ' + date);
  return ms;
}

/** Faol = status active va muddati o'tmagan. Arxiv job kechiksa ham bu filtr aniq ishlaydi. */
export function whereActive(q: Knex.QueryBuilder, alias = 'l') {
  return q.where(`${alias}.status`, 'active').andWhere(`${alias}.expires_at`, '>', Date.now());
}

export function baseLoadQuery() {
  return db('loads as l')
    .join('countries as fc', 'fc.id', 'l.from_country_id')
    .join('regions as fr', 'fr.id', 'l.from_region_id')
    .join('countries as tc', 'tc.id', 'l.to_country_id')
    .leftJoin('regions as tr', 'tr.id', 'l.to_region_id')
    .select(
      'l.*',
      'fc.name as from_country',
      'fr.name as from_region',
      'tc.name as to_country',
      'tr.name as to_region',
    );
}

export type LoadRow = Record<string, any>;

export function serializeLoad(r: LoadRow) {
  return {
    id: Number(r.id),
    from: { countryId: Number(r.from_country_id), country: r.from_country, regionId: Number(r.from_region_id), region: r.from_region },
    to: {
      countryId: Number(r.to_country_id),
      country: r.to_country,
      regionId: r.to_region_id ? Number(r.to_region_id) : null,
      region: r.to_region ?? null,
    },
    title: r.title,
    weightT: Number(r.weight_t),
    volumeM3: r.volume_m3 != null ? Number(r.volume_m3) : null,
    price: r.price != null ? Number(r.price) : null,
    currency: r.currency,
    priceNegotiable: !!r.price_negotiable,
    paymentType: r.payment_type ?? null,
    truckType: r.truck_type ?? null,
    loadDate: r.load_date,
    expiresDate: r.expires_date,
    expiresAt: Number(r.expires_at),
    note: r.note ?? '',
    contactPhone: r.contact_phone || getSettings().contactPhone,
    contactTg: r.contact_tg || getSettings().contactTg,
    status: r.status as 'active' | 'closed' | 'archived',
    stats: { views: Number(r.views), calls: Number(r.call_clicks), tg: Number(r.tg_clicks) },
    createdAt: Number(r.created_at),
  };
}

export type LoadDTO = ReturnType<typeof serializeLoad>;

export function formatPrice(l: LoadDTO) {
  if (l.price == null || l.priceNegotiable) return 'Kelishiladi';
  const n = l.price.toLocaleString('ru-RU').replace(/,/g, ' ');
  return `${n} ${currencySymbol(l.currency)}`;
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** "2026-12-03" -> "3-dekabr" */
export function fmtDay(date: string) {
  const [, m, d] = date.split('-').map(Number);
  return `${d}-${MONTHS[m - 1] ?? ''}`;
}

export function routeShort(l: LoadDTO) {
  return `${l.from.region} → ${l.to.region ?? l.to.country}`;
}

export function routeText(l: LoadDTO) {
  const to = l.to.region ? `${l.to.region} (${l.to.country})` : l.to.country;
  return `${l.from.region} (${l.from.country}) → ${to}`;
}
