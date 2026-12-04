/**
 * Admin bo'limi bot ichida: statistika, yuklar (yopish/arxiv/uzaytirish/nusxa/o'chirish),
 * foydalanuvchilar (bloklash). Yuk qo'shish — wizard.ts.
 */
import { Composer, InlineKeyboard, type Context } from 'grammy';
import { config, isAdmin } from '../config.js';
import { fmtDay, formatPrice, routeShort } from '../lib/loads.js';
import {
  addDays, countAdminLoads, dateFromToday, deleteLoad, duplicateLoad, extendLoad, getLoad, getStats,
  isLoadActive, listAdminLoads, listUsers, setLoadStatus, setUserBlocked, type AdminTab,
} from '../lib/service.js';
import { esc, hasHttpsWebapp } from './instance.js';
import { loadText } from './notify.js';
import { getAnalytics } from '../lib/analytics.js';
import { MENU, onCb, pager, show } from './ui.js';

export const admin = new Composer<Context>();
// Quyidagi hamma narsa faqat ADMIN_IDS uchun
const only = admin.filter((ctx) => !!ctx.from && isAdmin(ctx.from.id));

const TAB_TITLE: Record<AdminTab, string> = { active: '📦 Faol yuklar', expiring: '⏰ Bugun tugaydi', archived: '🗄 Arxiv' };
const PER_PAGE = 8;

export async function showAdminHome(ctx: Context) {
  const s = await getStats();
  const geo = s.byCountry.length
    ? s.byCountry
        .map((c) => `• <b>${esc(c.name)}</b> — ${c.total} (${c.regions.map((r) => `${esc(r.name)} ${r.count}`).join(', ')})`)
        .join('\n')
    : 'Hozircha faol yuk yo‘q';
  const text =
    '🛠 <b>Admin panel</b>\n\n' +
    `📦 Faol yuklar: <b>${s.active}</b>\n` +
    `⏰ Bugun tugaydi: <b>${s.expiringToday}</b>\n` +
    `🗄 Arxivda: <b>${s.archived}</b>\n` +
    `👥 Foydalanuvchilar: <b>${s.users}</b> (bugun +${s.usersToday}, bloklangan ${s.blocked})\n\n` +
    `<b>Davlat va viloyatlar bo‘yicha:</b>\n${geo}`;

  const kb = new InlineKeyboard()
    .text('➕ Yuk qo‘shish', 'wz')
    .row()
    .text(`📦 Faol (${s.active})`, 'al:active:0')
    .text(`⏰ Bugun (${s.expiringToday})`, 'al:expiring:0')
    .row()
    .text(`🗄 Arxiv (${s.archived})`, 'al:archived:0')
    .text(`👥 Foydalanuvchilar`, 'au:0')
    .row()
    .text('📈 Analitika (7 kun)', 'an:7')
    .text('📈 30 kun', 'an:30')
    .row()
    .text('📚 Spravochniklar', 'dk')
    .text('⚙️ Sozlamalar', 'ds')
    .row()
    .text('🔄 Yangilash', 'adm');
  if (hasHttpsWebapp()) kb.webApp('🖥 To‘liq panel', `${config.webappUrl}#/admin`);
  await show(ctx, text, kb);
}

only.hears(MENU.admin, (ctx) => showAdminHome(ctx));
only.command('admin', (ctx) => showAdminHome(ctx));
onCb(only, /^adm$/, async (ctx) => showAdminHome(ctx));

// ---------- Analitika (qisqa matnli ko'rinish; to'liq grafiklar — Mini App'da) ----------
function delta(v: number, prev: number, invert = false) {
  if (!prev) return v ? ' 🆕' : '';
  const pct = Math.round(((v - prev) / prev) * 100);
  if (!pct) return ' ▫️0%';
  const good = invert ? pct < 0 : pct > 0;
  return ` ${good ? '🟢' : '🔴'}${pct > 0 ? '▲' : '▼'}${Math.abs(pct)}%`;
}

onCb(only, /^an:(7|30|90)$/, async (ctx, m) => {
  const a = await getAnalytics(Number(m[1]));
  const k = a.kpis;
  const bar = (v: number, max: number) => '▇'.repeat(Math.max(v ? 1 : 0, Math.round((v / Math.max(1, max)) * 10)));
  const maxRoute = Math.max(1, ...a.topRoutes.map((r) => r.loads));
  const lines = [
    `📈 <b>Analitika · ${a.days} kun</b> (oldingi ${a.days} kunga nisbatan)`,
    '',
    `🚚 Hozir faol: <b>${k.activeNow}</b> · bugun tugaydi: ${k.expiringToday}`,
    '',
    '<b>Kirim / chiqim</b>',
    `📥 Qo‘shildi: <b>${k.newLoads.value}</b>${delta(k.newLoads.value, k.newLoads.prev)}`,
    `✅ Yopildi: <b>${k.closed.value}</b>${delta(k.closed.value, k.closed.prev)}`,
    `⌛ Muddati o‘tdi: <b>${k.expired.value}</b>${delta(k.expired.value, k.expired.prev, true)}`,
    `= Sof: <b>${k.newLoads.value - k.closed.value - k.expired.value}</b>`,
    '',
    '<b>Qiziqish</b>',
    `👁 Ko‘rishlar: <b>${k.views.value}</b>${delta(k.views.value, k.views.prev)}`,
    `📞 Murojaatlar: <b>${k.contacts.value}</b>${delta(k.contacts.value, k.contacts.prev)} (qo‘ng‘iroq ${a.contactSplit.calls}, Telegram ${a.contactSplit.tg})`,
    `🎯 Konversiya: <b>${k.conversion.value}%</b> (oldin ${k.conversion.prev}%)`,
    '',
    '<b>Foydalanuvchilar</b>',
    `👥 Faol: <b>${k.activeUsers.value}</b>${delta(k.activeUsers.value, k.activeUsers.prev)} · yangi: <b>${k.newUsers.value}</b>${delta(k.newUsers.value, k.newUsers.prev)}`,
    `📱 Mini App: ${a.channel.app} · 🤖 Bot: ${a.channel.bot} harakat`,
    `🔔 Faol obunalar: ${k.activeSubs}`,
  ];
  if (a.money.length) {
    lines.push('', '<b>Yuklar qiymati</b>');
    for (const mo of a.money) {
      lines.push(`💰 ${mo.currency}: e’lon ${mo.posted.toLocaleString('ru-RU')} ${mo.symbol} (${mo.postedCount}) · bajarilgan ${mo.closed.toLocaleString('ru-RU')} ${mo.symbol} (${mo.closedCount})`);
    }
  }
  if (a.topRoutes.length) {
    lines.push('', '<b>Top yo‘nalishlar</b>');
    for (const r of a.topRoutes.slice(0, 5)) lines.push(`<code>${bar(r.loads, maxRoute).padEnd(10, ' ')}</code> ${esc(r.name)} — ${r.loads} (${r.contacts} murojaat)`);
  }
  const short = a.demandSupply.filter((d) => d.subscribers > d.loads).slice(0, 3);
  if (short.length) {
    lines.push('', '⚠️ <b>Yuk yetishmayapti</b> (obunachi ko‘p):');
    for (const d of short) lines.push(`• ${esc(d.name)}: ${d.subscribers} haydovchi, ${d.loads} yuk`);
  }
  const peak = a.hours.reduce((x, y) => (y.value > x.value ? y : x), a.hours[0]);
  if (peak.value) lines.push('', `⏰ Eng faol vaqt: <b>${String(peak.hour).padStart(2, '0')}:00</b>`);

  const kb = new InlineKeyboard().text(a.days === 7 ? '• 7 kun •' : '7 kun', 'an:7').text(a.days === 30 ? '• 30 kun •' : '30 kun', 'an:30').text(a.days === 90 ? '• 90 kun •' : '90 kun', 'an:90').row();
  if (hasHttpsWebapp()) kb.webApp('📊 Grafiklar (Mini App)', `${config.webappUrl}#/admin`).row();
  kb.text('⬅️ Panel', 'adm');
  await show(ctx, lines.join('\n'), kb);
});

// ---------- Yuklar ro'yxati ----------
onCb(only, /^al:(active|expiring|archived):(\d+)$/, async (ctx, m) => {
  const tab = m[1] as AdminTab;
  const page = Number(m[2]);
  const [total, loads] = await Promise.all([countAdminLoads(tab), listAdminLoads({ status: tab }, PER_PAGE, page * PER_PAGE)]);
  const kb = new InlineKeyboard();
  for (const l of loads) {
    kb.text(`№${l.id} · ${routeShort(l)} · ${formatPrice(l)}`, `ad:${l.id}:${tab}`).row();
  }
  pager(kb, page, total, PER_PAGE, (p) => `al:${tab}:${p}`);
  kb.text('⬅️ Panel', 'adm');
  await show(ctx, `<b>${TAB_TITLE[tab]}</b> — ${total} ta${total ? '\n\nYukni tanlang:' : '\n\nBu bo‘limda yuk yo‘q.'}`, kb);
});

// ---------- Yuk boshqaruvi ----------
async function showAdminLoad(ctx: Context, id: number, tab: string, confirmDelete = false) {
  const l = await getLoad(id);
  if (!l) return show(ctx, 'Yuk topilmadi (o‘chirilgan bo‘lishi mumkin).', new InlineKeyboard().text('⬅️ Ro‘yxat', `al:${tab}:0`));
  const active = isLoadActive(l);
  const status = l.status === 'closed' ? '✅ Yopilgan (yuk olindi)' : active ? '🟢 Faol' : '🗄 Arxivda';
  const text =
    loadText(l, `Yuk № ${l.id} · ${status}`) +
    `\n\n📊 Ko‘rildi: <b>${l.stats.views}</b> · Qo‘ng‘iroq: <b>${l.stats.calls}</b> · Telegram: <b>${l.stats.tg}</b>`;

  const kb = new InlineKeyboard();
  if (confirmDelete) {
    kb.text('🗑 Ha, o‘chirilsin', `ax:X:${id}:${tab}`).text('Bekor', `ad:${id}:${tab}`);
    return show(ctx, text + '\n\n⚠️ <b>Yuk butunlay o‘chiriladi. Ishonchingiz komilmi?</b>', kb);
  }
  if (active) {
    kb.text('✅ Yopish (yuk olindi)', `ax:c:${id}:${tab}`).text('🗄 Arxivlash', `ax:a:${id}:${tab}`).row();
    kb.text('⏳ +1 kun', `ax:e1:${id}:${tab}`).text('⏳ +3 kun', `ax:e3:${id}:${tab}`).text('⏳ +7 kun', `ax:e7:${id}:${tab}`).row();
  } else {
    kb.text('♻️ Qayta faollash (+2 kun)', `ax:e2:${id}:${tab}`).row();
  }
  kb.text('📋 Nusxa (yangi yuk)', `ax:d:${id}:${tab}`).text('🗑 O‘chirish', `ax:x:${id}:${tab}`).row();
  if (hasHttpsWebapp()) kb.webApp('✏️ Tahrirlash', `${config.webappUrl}#/admin/edit/${id}`).row();
  kb.text('⬅️ Ro‘yxat', `al:${tab}:0`);
  await show(ctx, text, kb);
}

onCb(only, /^ad:(\d+):(\w+)$/, async (ctx, m) => showAdminLoad(ctx, Number(m[1]), m[2]));

onCb(only, /^ax:(c|a|e1|e2|e3|e7|d|x|X):(\d+):(\w+)$/, async (ctx, m) => {
  const [action, id, tab] = [m[1], Number(m[2]), m[3]];
  switch (action) {
    case 'c':
      await setLoadStatus(id, 'closed');
      await showAdminLoad(ctx, id, tab);
      return 'Yopildi';
    case 'a':
      await setLoadStatus(id, 'archived');
      await showAdminLoad(ctx, id, tab);
      return 'Arxivlandi';
    case 'e1':
    case 'e2':
    case 'e3':
    case 'e7': {
      const l = await getLoad(id);
      if (!l) return 'Topilmadi';
      const today = dateFromToday();
      const base = isLoadActive(l) && l.expiresDate > today ? l.expiresDate : today;
      const next = addDays(base, Number(action.slice(1)));
      await extendLoad(id, next);
      await showAdminLoad(ctx, id, tab);
      return `Muddat: ${fmtDay(next)} gacha`;
    }
    case 'd': {
      const copy = await duplicateLoad(id, ctx.from!.id, true);
      await showAdminLoad(ctx, copy.id, 'active');
      return `Nusxa yaratildi: № ${copy.id}`;
    }
    case 'x':
      await showAdminLoad(ctx, id, tab, true);
      return;
    case 'X':
      await deleteLoad(id);
      await show(ctx, `🗑 Yuk № ${id} o‘chirildi.`, new InlineKeyboard().text('⬅️ Ro‘yxat', `al:${tab}:0`).text('🛠 Panel', 'adm'));
      return 'O‘chirildi';
  }
});

// ---------- Foydalanuvchilar ----------
const USERS_PER_PAGE = 10;

onCb(only, /^au:(\d+)$/, async (ctx, m) => {
  const page = Number(m[1]);
  const s = await getStats();
  const users = await listUsers({}, USERS_PER_PAGE, page * USERS_PER_PAGE);
  const kb = new InlineKeyboard();
  for (const u of users) {
    const name = [u.firstName, u.lastName].filter(Boolean).join(' ') || (u.username ? '@' + u.username : `ID ${u.id}`);
    kb.text(`${u.isBlocked ? '⛔' : u.isAdmin ? '🛡' : '👤'} ${name}${u.phone ? ' · ' + u.phone : ''}`, `uu:${u.id}:${page}`).row();
  }
  pager(kb, page, s.users, USERS_PER_PAGE, (p) => `au:${p}`);
  kb.text('⬅️ Panel', 'adm');
  await show(ctx, `👥 <b>Foydalanuvchilar</b> — ${s.users} ta\nBugun yangi: ${s.usersToday} · Bloklangan: ${s.blocked}`, kb);
});

async function showUser(ctx: Context, id: number, page: number) {
  const [u] = (await listUsers({ q: undefined }, 1000)).filter((x) => x.id === id);
  if (!u) return show(ctx, 'Topilmadi', new InlineKeyboard().text('⬅️', `au:${page}`));
  const text =
    `👤 <b>${esc([u.firstName, u.lastName].filter(Boolean).join(' ') || 'Nomsiz')}</b>${u.isAdmin ? ' 🛡 admin' : ''}\n\n` +
    `ID: <code>${u.id}</code>\n` +
    (u.username ? `Username: @${esc(u.username)}\n` : '') +
    `Telefon: ${esc(u.phone ?? 'ulashilmagan')}\n` +
    `Obunalar: ${u.subscriptions}\n` +
    `Ro‘yxatdan o‘tgan: ${new Date(u.createdAt).toLocaleDateString('ru-RU')}\n` +
    `Holat: ${u.isBlocked ? '⛔ bloklangan' : '✅ faol'}`;
  const kb = new InlineKeyboard();
  if (u.username) kb.url('✈️ Yozish', `https://t.me/${u.username}`);
  if (!u.isAdmin) kb.text(u.isBlocked ? '✅ Blokdan chiqarish' : '⛔ Bloklash', `ub:${u.id}:${u.isBlocked ? 0 : 1}:${page}`);
  kb.row().text('⬅️ Ro‘yxat', `au:${page}`);
  await show(ctx, text, kb);
}

onCb(only, /^uu:(\d+):(\d+)$/, async (ctx, m) => showUser(ctx, Number(m[1]), Number(m[2])));

onCb(only, /^ub:(\d+):([01]):(\d+)$/, async (ctx, m) => {
  await setUserBlocked(ctx.from!.id, Number(m[1]), m[2] === '1');
  await showUser(ctx, Number(m[1]), Number(m[3]));
  return m[2] === '1' ? 'Bloklandi' : 'Blokdan chiqarildi';
});

// Oddiy foydalanuvchi admin callback'ini bossa (eski xabar va h.k.)
admin.callbackQuery(/^(adm|an:|al:|ad:|ax:|au:|uu:|ub:)/, (ctx) => ctx.answerCallbackQuery({ text: 'Faqat admin uchun', show_alert: true }));

