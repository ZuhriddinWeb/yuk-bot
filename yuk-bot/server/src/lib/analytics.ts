/**
 * Admin analitikasi: bir so'rovda butun manzara.
 * Kunlarga ajratish JS'da qilinadi — SQLite va MySQL'da bir xil ishlaydi.
 */
import { db } from '../db/knex.js';
import { currencySymbol } from './dicts.js';
import { offsetMinutes } from './service.js';

const DAY = 86_400_000;

function localDay(ms: number) {
  return new Date(ms + offsetMinutes() * 60_000).toISOString().slice(0, 10);
}

/** Bugungi kunning boshi (TZ bo'yicha), epoch ms */
function startOfToday() {
  const off = offsetMinutes() * 60_000;
  return Math.floor((Date.now() + off) / DAY) * DAY - off;
}

type Kpi = { value: number; prev: number };
const kpi = (value: number, prev: number): Kpi => ({ value, prev });

export async function getAnalytics(days: number) {
  const now = Date.now();
  const from = startOfToday() - (days - 1) * DAY; // davr: oxirgi N kun (bugun ham)
  const prevFrom = from - days * DAY;
  const inCur = (t: number) => t >= from && t <= now;
  const inPrev = (t: number) => t >= prevFrom && t < from;

  // ---- Ma'lumotni olish (faqat kerakli ustunlar) ----
  const [loads, events, users, subs, activeLoads] = await Promise.all([
    db('loads as l')
      .join('regions as fr', 'fr.id', 'l.from_region_id')
      .join('countries as tc', 'tc.id', 'l.to_country_id')
      .leftJoin('regions as tr', 'tr.id', 'l.to_region_id')
      .where((q) =>
        q.where('l.created_at', '>=', prevFrom)
          .orWhere('l.closed_at', '>=', prevFrom)
          .orWhere((w) => w.where('l.expires_at', '>=', prevFrom).andWhere('l.expires_at', '<=', now)),
      )
      .select(
        'l.id', 'l.created_at', 'l.closed_at', 'l.expires_at', 'l.status', 'l.title', 'l.truck_type',
        'l.price', 'l.currency', 'l.price_negotiable', 'l.from_region_id',
        'fr.name as from_region', 'tc.name as to_country', 'tr.name as to_region',
      ),
    db('events').where('created_at', '>=', prevFrom).select('type', 'load_id', 'user_id', 'source', 'created_at'),
    db('users').select('id', 'phone', 'created_at', 'last_seen_at', 'is_blocked'),
    db('subscriptions as s').join('regions as r', 'r.id', 's.from_region_id').where('s.is_active', true).select('s.user_id', 's.from_region_id', 'r.name as region'),
    db('loads').where('status', 'active').andWhere('expires_at', '>', now).select('id', 'from_region_id', 'expires_at'),
  ]);

  const num = (v: unknown) => Number(v ?? 0);
  type L = (typeof loads)[number];
  const isExpired = (l: L) => l.status !== 'closed' && num(l.expires_at) <= now;

  // ---- KPI (joriy davr va oldingi davr) ----
  const count = <T>(arr: T[], pred: (x: T) => boolean) => arr.reduce((n, x) => n + (pred(x) ? 1 : 0), 0);
  const ev = (type: string, period: (t: number) => boolean) => count(events, (e: any) => e.type === type && period(num(e.created_at)));
  const distinctUsers = (types: string[], period: (t: number) => boolean) =>
    new Set(events.filter((e: any) => types.includes(e.type) && period(num(e.created_at)) && e.user_id).map((e: any) => num(e.user_id))).size;

  const created = (p: (t: number) => boolean) => count(loads, (l) => p(num(l.created_at)));
  const closed = (p: (t: number) => boolean) => count(loads, (l) => l.status === 'closed' && !!l.closed_at && p(num(l.closed_at)));
  const expired = (p: (t: number) => boolean) => count(loads, (l) => isExpired(l) && p(num(l.expires_at)));

  const contacts = (p: (t: number) => boolean) => ev('call', p) + ev('tg', p);
  const views = (p: (t: number) => boolean) => ev('view', p);
  const conv = (p: (t: number) => boolean) => (views(p) ? Math.round((contacts(p) / views(p)) * 1000) / 10 : 0);

  const kpis = {
    activeNow: activeLoads.length,
    expiringToday: count(activeLoads, (l: any) => num(l.expires_at) < startOfToday() + DAY),
    newLoads: kpi(created(inCur), created(inPrev)),
    closed: kpi(closed(inCur), closed(inPrev)),
    expired: kpi(expired(inCur), expired(inPrev)),
    views: kpi(views(inCur), views(inPrev)),
    contacts: kpi(contacts(inCur), contacts(inPrev)),
    conversion: kpi(conv(inCur), conv(inPrev)),
    newUsers: kpi(count(users, (u: any) => inCur(num(u.created_at))), count(users, (u: any) => inPrev(num(u.created_at)))),
    activeUsers: kpi(distinctUsers(['open', 'view', 'call', 'tg'], inCur), distinctUsers(['open', 'view', 'call', 'tg'], inPrev)),
    saves: kpi(ev('save', inCur), ev('save', inPrev)),
    newSubs: kpi(ev('subscribe', inCur), ev('subscribe', inPrev)),
    totalUsers: users.length,
    blockedUsers: count(users, (u: any) => !!u.is_blocked),
    activeSubs: subs.length,
  };

  // ---- Kunlik qatorlar ----
  const dayKeys: string[] = [];
  for (let i = 0; i < days; i++) dayKeys.push(localDay(from + i * DAY + DAY / 2));
  const blank = () => ({ newLoads: 0, closed: 0, expired: 0, newUsers: 0, views: 0, contacts: 0, appOpens: 0, botOpens: 0 });
  const series = new Map(dayKeys.map((d) => [d, { date: d, ...blank() }]));
  const bump = (t: number, key: keyof ReturnType<typeof blank>) => {
    if (!inCur(t)) return;
    const row = series.get(localDay(t));
    if (row) row[key]++;
  };
  for (const l of loads) {
    bump(num(l.created_at), 'newLoads');
    if (l.status === 'closed' && l.closed_at) bump(num(l.closed_at), 'closed');
    if (isExpired(l)) bump(num(l.expires_at), 'expired');
  }
  for (const u of users) bump(num((u as any).created_at), 'newUsers');
  for (const e of events as any[]) {
    const t = num(e.created_at);
    if (e.type === 'view') bump(t, 'views');
    if (e.type === 'call' || e.type === 'tg') bump(t, 'contacts');
    if (e.type === 'open') bump(t, e.source === 'bot' ? 'botOpens' : 'appOpens');
  }

  // ---- Joriy davrdagi yuklar bo'yicha taqsimotlar ----
  const curLoads = loads.filter((l) => inCur(num(l.created_at)));
  const contactsByLoad = new Map<number, { views: number; calls: number; tg: number }>();
  for (const e of events as any[]) {
    if (!inCur(num(e.created_at)) || !e.load_id) continue;
    const id = num(e.load_id);
    const c = contactsByLoad.get(id) ?? { views: 0, calls: 0, tg: 0 };
    if (e.type === 'view') c.views++;
    if (e.type === 'call') c.calls++;
    if (e.type === 'tg') c.tg++;
    contactsByLoad.set(id, c);
  }

  const groupCount = (items: L[], key: (l: L) => string | null | undefined, limit = 8) => {
    const m = new Map<string, number>();
    for (const l of items) {
      const k = key(l);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, limit);
  };

  // Yo'nalishlar: yuklar soni + ularga bo'lgan murojaatlar
  const routeMap = new Map<string, { name: string; loads: number; contacts: number; views: number }>();
  for (const l of curLoads) {
    const name = `${l.from_region} → ${l.to_region ?? l.to_country}`;
    const r = routeMap.get(name) ?? { name, loads: 0, contacts: 0, views: 0 };
    const c = contactsByLoad.get(num(l.id));
    r.loads++;
    r.contacts += (c?.calls ?? 0) + (c?.tg ?? 0);
    r.views += c?.views ?? 0;
    routeMap.set(name, r);
  }
  const topRoutes = [...routeMap.values()].sort((a, b) => b.loads - a.loads || b.contacts - a.contacts).slice(0, 8);

  // Eng ko'p murojaat bo'lgan yuklar
  const loadById = new Map(loads.map((l) => [num(l.id), l]));
  const topLoads = [...contactsByLoad.entries()]
    .map(([id, c]) => ({ id, ...c, contacts: c.calls + c.tg, l: loadById.get(id) }))
    .filter((x) => x.l)
    .sort((a, b) => b.contacts - a.contacts || b.views - a.views)
    .slice(0, 6)
    .map(({ id, views, calls, tg, contacts, l }) => ({
      id,
      route: `${l!.from_region} → ${l!.to_region ?? l!.to_country}`,
      title: l!.title as string,
      views, calls, tg, contacts,
      conversion: views ? Math.round((contacts / views) * 1000) / 10 : 0,
    }));

  // Qiymat (pul): valyutalar bo'yicha — qo'shilgan va yopilgan (bajarilgan) yuklar
  const money = new Map<string, { currency: string; symbol: string; posted: number; postedCount: number; closed: number; closedCount: number }>();
  const addMoney = (l: L, field: 'posted' | 'closed') => {
    if (l.price_negotiable || l.price == null) return;
    const cur = String(l.currency);
    const m = money.get(cur) ?? { currency: cur, symbol: currencySymbol(cur), posted: 0, postedCount: 0, closed: 0, closedCount: 0 };
    m[field] += num(l.price);
    m[field === 'posted' ? 'postedCount' : 'closedCount']++;
    money.set(cur, m);
  };
  for (const l of curLoads) addMoney(l, 'posted');
  for (const l of loads) if (l.status === 'closed' && l.closed_at && inCur(num(l.closed_at))) addMoney(l, 'closed');
  const moneyArr = [...money.values()]
    .map((m) => ({ ...m, avg: m.postedCount ? Math.round(m.posted / m.postedCount) : 0 }))
    .sort((a, b) => b.postedCount - a.postedCount);

  // Talab va taklif: obunachilar (talab) vs hozirgi faol yuklar (taklif) — viloyatlar bo'yicha
  const demand = new Map<number, { name: string; subscribers: Set<number>; loads: number }>();
  for (const s of subs as any[]) {
    const d = demand.get(num(s.from_region_id)) ?? { name: s.region, subscribers: new Set<number>(), loads: 0 };
    d.subscribers.add(num(s.user_id));
    demand.set(num(s.from_region_id), d);
  }
  for (const l of activeLoads as any[]) {
    const d = demand.get(num(l.from_region_id));
    if (d) d.loads++;
  }
  const demandSupply = [...demand.values()]
    .map((d) => ({ name: d.name, subscribers: d.subscribers.size, loads: d.loads }))
    .sort((a, b) => b.subscribers - a.subscribers)
    .slice(0, 8);

  // Soatlar bo'yicha faollik (mahalliy vaqt)
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, value: 0 }));
  for (const e of events as any[]) {
    if (!inCur(num(e.created_at))) continue;
    const h = new Date(num(e.created_at) + offsetMinutes() * 60_000).getUTCHours();
    hours[h].value++;
  }

  // Kanal: Mini App va bot
  const channel = { app: 0, bot: 0 };
  for (const e of events as any[]) if (inCur(num(e.created_at))) channel[e.source === 'bot' ? 'bot' : 'app']++;

  // Voronka: foydalanuvchidan murojaatgacha
  const contacted = distinctUsers(['call', 'tg'], inCur);
  const viewed = distinctUsers(['view'], inCur);
  const funnel = [
    { name: 'Jami foydalanuvchilar', value: users.length },
    { name: 'Raqam ulashgan', value: count(users, (u: any) => !!u.phone) },
    { name: 'Davrda faol', value: kpis.activeUsers.value },
    { name: 'Yuk ko‘rgan', value: viewed },
    { name: 'Murojaat qilgan', value: contacted },
  ];

  return {
    days,
    from: localDay(from),
    to: localDay(now),
    kpis,
    series: [...series.values()],
    topRoutes,
    topLoads,
    trucks: groupCount(curLoads, (l) => l.truck_type as string),
    cargo: groupCount(curLoads, (l) => l.title as string, 6),
    money: moneyArr,
    demandSupply,
    hours,
    channel,
    contactSplit: { calls: ev('call', inCur), tg: ev('tg', inCur) },
    funnel,
  };
}
