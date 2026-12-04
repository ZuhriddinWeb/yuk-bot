/**
 * Admin uchun: bot ichida yukni qadamma-qadam qo'shish.
 * Qayerdan (davlat, viloyat) -> Qayerga -> Nomi -> Tonna -> Narx -> Valyuta -> Mashina -> Sanalar -> Izoh -> Tasdiq.
 * Holat xotirada saqlanadi (server qayta ishga tushsa, boshlangan qo'shish bekor bo'ladi).
 */
import { Composer, InlineKeyboard, type Context } from 'grammy';
import { config, isAdmin } from '../config.js';
import { fmtDay } from '../lib/loads.js';
import { addDays, createLoad, dateFromToday, regionsWithCounts, ServiceError } from '../lib/service.js';
import { esc } from './instance.js';
import { currencySymbol, dict, dictById, getSettings } from '../lib/dicts.js';
import { grid, MENU, MENU_TEXTS, onCb, show } from './ui.js';

type Step = 'fromCountry' | 'fromRegion' | 'toCountry' | 'toRegion' | 'title' | 'weight' | 'price' | 'currency' | 'truck' | 'payment' | 'loadDate' | 'expires' | 'note' | 'confirm';

type Draft = {
  step: Step;
  updatedAt: number;
  fromCountryId?: number; fromCountry?: string;
  fromRegionId?: number; fromRegion?: string;
  toCountryId?: number; toCountry?: string;
  toRegionId?: number | null; toRegion?: string | null;
  title?: string;
  weightT?: number;
  price?: number | null;
  priceNegotiable?: boolean;
  currency?: string;
  truckType?: string | null;
  paymentType?: string | null;
  loadDate?: string;
  expiresDate?: string;
  note?: string;
};

const drafts = new Map<number, Draft>();
const TTL = 60 * 60 * 1000;

export const wizard = new Composer<Context>();

const cancelKb = () => new InlineKeyboard().text('❌ Bekor qilish', 'w:x');

function summary(d: Draft) {
  const rows = [
    d.fromRegion && `📍 Qayerdan: <b>${esc(d.fromRegion)}</b> (${esc(d.fromCountry)})`,
    d.toCountry && `🏁 Qayerga: <b>${esc(d.toRegion ?? 'istalgan shahar')}</b> (${esc(d.toCountry)})`,
    d.title && `📦 Yuk: <b>${esc(d.title)}</b>`,
    d.weightT && `⚖️ Tonna: <b>${d.weightT}</b>`,
    (d.priceNegotiable || d.price != null) &&
      `💰 Narx: <b>${d.priceNegotiable ? 'Kelishiladi' : `${d.price!.toLocaleString('ru-RU')} ${d.currency ? currencySymbol(d.currency) : ''}`}</b>`,
    d.truckType !== undefined && `🚛 Mashina: <b>${esc(d.truckType ?? 'har qanday')}</b>`,
    d.paymentType && `💳 To‘lov: <b>${esc(d.paymentType)}</b>`,
    d.loadDate && `📅 Yuklash: <b>${fmtDay(d.loadDate)}</b>`,
    d.expiresDate && `⏳ E’lon tugashi: <b>${fmtDay(d.expiresDate)}</b>`,
    d.note !== undefined && d.note && `💬 ${esc(d.note)}`,
  ].filter(Boolean);
  return rows.length ? rows.join('\n') + '\n\n' : '';
}

/** Joriy qadam savolini chiqarish */
async function ask(ctx: Context, d: Draft) {
  d.updatedAt = Date.now();
  const head = `➕ <b>Yangi yuk</b>\n\n${summary(d)}`;
  const countries = () => regionsWithCounts();

  switch (d.step) {
    case 'fromCountry': {
      const kb = grid(new InlineKeyboard(), (await countries()).map((c) => ({ text: c.name, data: `w:fc:${c.id}` })), 2);
      return show(ctx, head + '1️⃣ Yuk <b>qaysi davlatdan</b>?', kb.text('❌ Bekor qilish', 'w:x'));
    }
    case 'fromRegion': {
      const c = (await countries()).find((x) => x.id === d.fromCountryId);
      const kb = grid(new InlineKeyboard(), (c?.regions ?? []).map((r) => ({ text: r.name, data: `w:fr:${r.id}` })), 2);
      return show(ctx, head + '2️⃣ <b>Qaysi viloyat / shahardan</b>?', kb.text('⬅️ Orqaga', 'w:b:fromCountry').text('❌ Bekor', 'w:x'));
    }
    case 'toCountry': {
      const kb = grid(new InlineKeyboard(), (await countries()).map((c) => ({ text: c.name, data: `w:tc:${c.id}` })), 2);
      return show(ctx, head + '3️⃣ <b>Qaysi davlatga</b> boradi?', kb.text('⬅️ Orqaga', 'w:b:fromRegion').text('❌ Bekor', 'w:x'));
    }
    case 'toRegion': {
      const c = (await countries()).find((x) => x.id === d.toCountryId);
      const kb = new InlineKeyboard().text('🌍 Istalgan shahar', 'w:tr:0').row();
      grid(kb, (c?.regions ?? []).map((r) => ({ text: r.name, data: `w:tr:${r.id}` })), 2);
      return show(ctx, head + '4️⃣ <b>Qaysi viloyat / shaharga</b>?', kb.text('⬅️ Orqaga', 'w:b:toCountry').text('❌ Bekor', 'w:x'));
    }
    case 'title': {
      const kb = grid(new InlineKeyboard(), dict('cargo').map((c) => ({ text: c.name, data: `w:tt:${c.id}` })), 3);
      return show(ctx, head + '5️⃣ <b>Yuk nomi</b>: ro‘yxatdan tanlang yoki o‘zingiz yozing:', kb.text('❌ Bekor qilish', 'w:x'));
    }
    case 'weight':
      return show(ctx, head + '6️⃣ <b>Necha tonna</b>? Raqam yozing (masalan: <i>22</i>):', cancelKb());
    case 'price':
      return show(
        ctx,
        head + '7️⃣ <b>Narxini</b> yozing (masalan: <i>6500</i>) yoki «Kelishiladi» ni bosing:',
        new InlineKeyboard().text('🤝 Kelishiladi', 'w:pn').row().text('❌ Bekor qilish', 'w:x'),
      );
    case 'currency':
      return show(
        ctx,
        head + '💱 <b>Valyuta</b>?',
        grid(new InlineKeyboard(), dict('currency').map((c) => ({ text: `${c.name} ${c.code}`, data: `w:cu:${c.code}` })), 4).text('❌ Bekor qilish', 'w:x'),
      );
    case 'truck': {
      const kb = grid(new InlineKeyboard(), dict('truck').map((t) => ({ text: t.name, data: `w:tk:${t.id}` })), 3);
      return show(ctx, head + '8️⃣ <b>Mashina turi</b>?', kb.text('Har qanday', 'w:tk:-').row().text('❌ Bekor qilish', 'w:x'));
    }
    case 'payment': {
      const kb = grid(new InlineKeyboard(), dict('payment').map((p) => ({ text: p.name, data: `w:py:${p.id}` })), 2);
      return show(ctx, head + '💳 <b>To‘lov turi</b>?', kb.text('⏭ Ko‘rsatmaslik', 'w:py:-').row().text('❌ Bekor qilish', 'w:x'));
    }
    case 'loadDate':
      return show(
        ctx,
        head + '9️⃣ <b>Yuklanish sanasi</b>? Tugmani bosing yoki yozing (masalan: <i>5.12</i>):',
        new InlineKeyboard()
          .text(`Bugun (${fmtDay(dateFromToday())})`, 'w:ld:0')
          .text(`Ertaga (${fmtDay(dateFromToday(1))})`, 'w:ld:1')
          .row()
          .text(`Indinga (${fmtDay(dateFromToday(2))})`, 'w:ld:2')
          .row()
          .text('❌ Bekor qilish', 'w:x'),
      );
    case 'expires': {
      const base = d.loadDate!;
      const kb = grid(
        new InlineKeyboard(),
        [...new Set([getSettings().defaultExpireDays, 0, 1, 2, 3, 7])].map((n) => ({ text: (n === 0 ? 'Shu kuni' : `+${n} kun · ${fmtDay(addDays(base, n))}`) + (n === getSettings().defaultExpireDays ? ' ⭐' : ''), data: `w:ed:${n}` })),
        2,
      );
      return show(
        ctx,
        head + '🔟 <b>E’lon qachongacha</b> turadi? Tugmani bosing yoki sana yozing.\n<i>Shu kun oxirida avtomatik arxivlanadi.</i>',
        kb.text('❌ Bekor qilish', 'w:x'),
      );
    }
    case 'note':
      return show(ctx, head + '💬 <b>Qo‘shimcha izoh</b> yozing (masalan: <i>Tent kerak</i>) yoki o‘tkazib yuboring:', new InlineKeyboard().text('⏭ Izohsiz', 'w:nt').row().text('❌ Bekor qilish', 'w:x'));
    case 'confirm': {
      const kb = new InlineKeyboard();
      if (config.channelId && getSettings().channelPostDefault) kb.text('✅ Joylash + kanalga', 'w:ok:1').row().text('Faqat botda joylash', 'w:ok:0');
      else if (config.channelId) kb.text('✅ Joylash', 'w:ok:0').row().text('📢 Joylash + kanalga', 'w:ok:1');
      else kb.text('✅ Joylash', 'w:ok:0');
      kb.row().text('🔁 Boshidan', 'w:new').text('❌ Bekor', 'w:x');
      return show(
        ctx,
        `👀 <b>Tekshiring</b>\n\n${summary(d)}☎️ Aloqa: ${esc(getSettings().contactPhone)}${getSettings().contactTg ? ' · @' + esc(getSettings().contactTg) : ''}\n\nHammasi to‘g‘rimi?`,
        kb,
      );
    }
  }
}

function getDraft(id: number) {
  const d = drafts.get(id);
  if (d && Date.now() - d.updatedAt > TTL) {
    drafts.delete(id);
    return undefined;
  }
  return d;
}

export async function startWizard(ctx: Context) {
  const d: Draft = { step: 'fromCountry', updatedAt: Date.now() };
  drafts.set(ctx.from!.id, d);
  await ask(ctx, d);
}

const onlyAdmin = wizard.filter((ctx) => !!ctx.from && isAdmin(ctx.from.id));

onlyAdmin.hears(MENU.add, (ctx) => startWizard(ctx));
onlyAdmin.command('add', (ctx) => startWizard(ctx));
onCb(onlyAdmin, /^(wz|w:new)$/, async (ctx) => startWizard(ctx));

onCb(onlyAdmin, /^w:x$/, async (ctx) => {
  drafts.delete(ctx.from.id);
  await show(ctx, '❌ Yuk qo‘shish bekor qilindi.', new InlineKeyboard().text('🛠 Admin panel', 'adm'));
});

/** Tugma bosilgan qadamlar */
onCb(onlyAdmin, /^w:(fc|fr|tc|tr|tt|cu|tk|py|ld|ed|pn|nt|b|ok)(?::([\w-]+))?$/, async (ctx, m) => {
  const d = getDraft(ctx.from.id);
  if (!d) return { text: 'Sessiya tugagan. «➕ Yuk qo‘shish» ni qayta bosing.', alert: true };
  const [key, val] = [m[1], m[2]];
  const countries = await regionsWithCounts();

  switch (key) {
    case 'fc': {
      const c = countries.find((x) => x.id === Number(val));
      Object.assign(d, { fromCountryId: c?.id, fromCountry: c?.name, step: 'fromRegion' });
      break;
    }
    case 'fr': {
      const r = countries.flatMap((c) => c.regions).find((x) => x.id === Number(val));
      Object.assign(d, { fromRegionId: r?.id, fromRegion: r?.name, step: 'toCountry' });
      break;
    }
    case 'tc': {
      const c = countries.find((x) => x.id === Number(val));
      Object.assign(d, { toCountryId: c?.id, toCountry: c?.name, toRegionId: null, toRegion: null, step: 'toRegion' });
      break;
    }
    case 'tr': {
      const r = Number(val) ? countries.flatMap((c) => c.regions).find((x) => x.id === Number(val)) : null;
      Object.assign(d, { toRegionId: r?.id ?? null, toRegion: r?.name ?? null, step: 'title' });
      break;
    }
    case 'tt': {
      const c = dictById(Number(val));
      if (!c) return 'Topilmadi';
      Object.assign(d, { title: c.name, step: 'weight' });
      break;
    }
    case 'pn':
      Object.assign(d, { priceNegotiable: true, price: null, currency: dict('currency')[0]?.code ?? 'USD', step: 'truck' });
      break;
    case 'cu':
      Object.assign(d, { currency: val, step: 'truck' });
      break;
    case 'tk':
      Object.assign(d, { truckType: val === '-' ? null : dictById(Number(val))?.name ?? null, step: 'payment' });
      break;
    case 'py':
      Object.assign(d, { paymentType: val === '-' ? null : dictById(Number(val))?.name ?? null, step: 'loadDate' });
      break;
    case 'ld':
      Object.assign(d, { loadDate: dateFromToday(Number(val)), step: 'expires' });
      break;
    case 'ed':
      Object.assign(d, { expiresDate: addDays(d.loadDate!, Number(val)), step: 'note' });
      break;
    case 'nt':
      Object.assign(d, { note: '', step: 'confirm' });
      break;
    case 'b':
      d.step = val as Step;
      break;
    case 'ok': {
      try {
        const load = await createLoad(
          {
            fromCountryId: d.fromCountryId, fromRegionId: d.fromRegionId,
            toCountryId: d.toCountryId, toRegionId: d.toRegionId ?? null,
            title: d.title, weightT: d.weightT,
            price: d.priceNegotiable ? null : d.price, currency: d.currency ?? 'USD', priceNegotiable: !!d.priceNegotiable,
            truckType: d.truckType ?? null, paymentType: d.paymentType ?? null, loadDate: d.loadDate, expiresDate: d.expiresDate, note: d.note ?? '',
            postToChannel: val === '1',
          },
          ctx.from.id,
        );
        drafts.delete(ctx.from.id);
        await show(
          ctx,
          `✅ <b>Yuk № ${load.id} joylandi!</b>\n\n${summary(d)}Obunachilarga xabar yuborilmoqda${val === '1' ? ', kanalga post qilinmoqda' : ''}.`,
          new InlineKeyboard().text('➕ Yana yuk qo‘shish', 'wz').row().text('📋 Shu yukni ochish', `ad:${load.id}:active`).text('🛠 Panel', 'adm'),
        );
        return '✅ Joylandi';
      } catch (e) {
        const msg = e instanceof ServiceError ? e.message : (e as Error).message;
        return { text: 'Xato: ' + msg, alert: true };
      }
    }
  }
  await ask(ctx, d);
});

/** Matn bilan javob beriladigan qadamlar */
function parseNumber(s: string) {
  const n = Number(s.replace(/\s/g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** "5.12", "05.12.2026", "2026-12-05" -> "YYYY-MM-DD" */
function parseDate(s: string): string | null {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/);
  if (!m) return null;
  const today = dateFromToday();
  let year = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : Number(today.slice(0, 4));
  const pad = (n: number) => String(n).padStart(2, '0');
  let iso = `${year}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  if (Number.isNaN(Date.parse(iso))) return null;
  // yil yozilmagan va sana o'tib ketgan bo'lsa — keyingi yil (masalan dekabrda "5.01")
  if (!m[3] && iso < today) iso = `${++year}${iso.slice(4)}`;
  return iso;
}

onlyAdmin.on('message:text', async (ctx, next) => {
  const d = getDraft(ctx.from.id);
  const text = ctx.message.text.trim();
  if (!d || text.startsWith('/')) return next();
  // Pastki menyu tugmasi bosilsa — wizard'ni to'xtatib, menyuga o'tamiz
  if (MENU_TEXTS.includes(text)) {
    drafts.delete(ctx.from.id);
    return next();
  }

  switch (d.step) {
    case 'title':
      if (text.length > 150) return void ctx.reply('Juda uzun. 150 belgigacha yozing.');
      Object.assign(d, { title: text, step: 'weight' });
      break;
    case 'weight': {
      const n = parseNumber(text);
      if (!n || n > 1000) return void ctx.reply('Tonnani raqam bilan yozing, masalan: 22');
      Object.assign(d, { weightT: n, step: 'price' });
      break;
    }
    case 'price': {
      const n = parseNumber(text);
      if (n == null) return void ctx.reply('Narxni raqam bilan yozing (masalan: 6500) yoki «Kelishiladi» ni bosing.');
      Object.assign(d, { price: n, priceNegotiable: false, step: 'currency' });
      break;
    }
    case 'loadDate': {
      const iso = parseDate(text);
      if (!iso) return void ctx.reply('Sanani tushunmadim. Masalan: 5.12 yoki 05.12.2026');
      Object.assign(d, { loadDate: iso, step: 'expires' });
      break;
    }
    case 'expires': {
      const iso = parseDate(text);
      if (!iso || iso < d.loadDate!) return void ctx.reply('Tugash sanasi yuklash sanasidan oldin bo‘lmasin. Masalan: 7.12');
      Object.assign(d, { expiresDate: iso, step: 'note' });
      break;
    }
    case 'note':
      Object.assign(d, { note: text.slice(0, 1000), step: 'confirm' });
      break;
    default:
      return ctx.reply('Iltimos, yuqoridagi tugmalardan birini tanlang.');
  }
  await ask(ctx, d);
});

// Admin bo'lmagan foydalanuvchi eski wizard tugmasini bossa
wizard.callbackQuery(/^(wz|w:)/, (ctx) => ctx.answerCallbackQuery({ text: 'Faqat admin uchun', show_alert: true }));
