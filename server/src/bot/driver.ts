/**
 * Haydovchi uchun bot menyulari — Mini App'dagi imkoniyatlarning tugmali varianti:
 * davlat -> viloyat -> yuklar -> tafsilot, saqlanganlar, obunalar.
 */
import { Composer, InlineKeyboard, type Context } from 'grammy';
import { config } from '../config.js';
import { fmtDay, formatPrice, routeShort, type LoadDTO } from '../lib/loads.js';
import {
  countActiveLoads, createSubscription, deleteSubscription, getLoad, getRegion, isLoadActive, isSaved,
  listActiveLoads, listSaved, listSubscriptions, regionsWithCounts, setSaved, setSubscriptionActive, trackContact,
} from '../lib/service.js';
import { esc, hasHttpsWebapp } from './instance.js';
import { dict, dictById, getSettings } from '../lib/dicts.js';
import { loadText, sendContactToUser } from './notify.js';
import { grid, MENU, NUM, onCb, pager, show } from './ui.js';

const PER_PAGE = 5;

export const driver = new Composer<Context>();

// ---------- Davlatlar ----------
export async function showCountries(ctx: Context) {
  const countries = await regionsWithCounts();
  const total = countries.reduce((s, c) => s + c.total, 0);
  const kb = new InlineKeyboard();
  grid(kb, countries.map((c) => ({ text: `${c.name} · ${c.total}`, data: `c:${c.id}` })), 2);
  if (hasHttpsWebapp()) kb.webApp('📱 Ilovada ko‘rish', config.webappUrl);
  await show(ctx, `🌍 <b>Qaysi davlatdan yuk olasiz?</b>\n\nJami faol yuklar: <b>${total}</b> ta`, kb);
}

onCb(driver, /^c$/, async (ctx) => showCountries(ctx));

// ---------- Viloyatlar ----------
onCb(driver, /^c:(\d+)$/, async (ctx, m) => {
  const country = (await regionsWithCounts()).find((c) => c.id === Number(m[1]));
  if (!country) return 'Davlat topilmadi';
  const kb = new InlineKeyboard();
  grid(kb, country.regions.map((r) => ({ text: r.count ? `✅ ${r.name} (${r.count})` : r.name, data: `r:${r.id}:0` })), 2);
  if (country.total > 0) kb.text(`📋 Barcha yuklar (${country.total})`, `ca:${country.id}:0`).row();
  kb.text('⬅️ Davlatlar', 'c');
  await show(ctx, `<b>${esc(country.name)}</b> — ${country.total} ta faol yuk\n\nViloyatni tanlang (✅ — yuki bor):`, kb);
});

// ---------- Yuklar ro'yxati ----------
function listText(title: string, loads: LoadDTO[], total: number, page: number) {
  if (!total) return `<b>${title}</b>\n\nHozircha bu yerdan faol yuk yo‘q.\nObuna bo‘ling — yangi yuk chiqishi bilan xabar beramiz.`;
  const lines = loads.map((l, i) => {
    const n = page * PER_PAGE + i + 1;
    return (
      `<b>${n}. ${esc(routeShort(l))}</b>${l.to.region ? '' : ` (${esc(l.to.country)})`}\n` +
      `    📦 ${esc(l.title)}, ${l.weightT} t${l.truckType ? ' · 🚛 ' + esc(l.truckType) : ''}\n` +
      `    💰 ${esc(formatPrice(l))} · 📅 ${fmtDay(l.loadDate)}`
    );
  });
  return `<b>${title}</b> — ${total} ta yuk\n\n${lines.join('\n\n')}\n\n👇 Batafsil ko‘rish uchun raqamni bosing`;
}

function loadButtons(kb: InlineKeyboard, loads: LoadDTO[], page: number, src: string) {
  grid(kb, loads.map((l, i) => ({ text: NUM[i] ?? String(page * PER_PAGE + i + 1), data: `l:${l.id}:${src}` })), 5);
}

onCb(driver, /^r:(\d+):(\d+)$/, async (ctx, m) => {
  const regionId = Number(m[1]);
  const page = Number(m[2]);
  const region = await getRegion(regionId);
  if (!region) return 'Viloyat topilmadi';
  const [total, loads] = await Promise.all([
    countActiveLoads({ regionId }),
    listActiveLoads({ regionId }, PER_PAGE, page * PER_PAGE),
  ]);
  const kb = new InlineKeyboard();
  loadButtons(kb, loads, page, 'r');
  pager(kb, page, total, PER_PAGE, (p) => `r:${regionId}:${p}`);
  kb.text('🔔 Shu hududga obuna bo‘lish', `sq:${regionId}`).row();
  kb.text('⬅️ Viloyatlar', `c:${region.country_id}`).text('🌍 Davlatlar', 'c');
  await show(ctx, listText(`📍 ${esc(region.name)} (${esc(region.country)})`, loads, total, page), kb);
});

onCb(driver, /^ca:(\d+):(\d+)$/, async (ctx, m) => {
  const countryId = Number(m[1]);
  const page = Number(m[2]);
  const country = (await regionsWithCounts()).find((c) => c.id === countryId);
  const [total, loads] = await Promise.all([
    countActiveLoads({ countryId }),
    listActiveLoads({ countryId }, PER_PAGE, page * PER_PAGE),
  ]);
  const kb = new InlineKeyboard();
  loadButtons(kb, loads, page, 'r');
  pager(kb, page, total, PER_PAGE, (p) => `ca:${countryId}:${p}`);
  kb.text('⬅️ Viloyatlar', `c:${countryId}`);
  await show(ctx, listText(`🌍 ${esc(country?.name ?? '')} — barcha viloyatlar`, loads, total, page), kb);
});

// ---------- Yuk tafsiloti ----------
async function detailKeyboard(l: LoadDTO, userId: number, src: string) {
  const kb = new InlineKeyboard();
  const active = isLoadActive(l);
  if (active) {
    kb.text('📞 Raqamni olish', `lc:${l.id}`);
    if (l.contactTg) kb.url('✈️ Telegram', `https://t.me/${l.contactTg}`);
    kb.row();
  }
  const saved = await isSaved(userId, l.id);
  kb.text(saved ? '✅ Saqlangan' : '⭐ Saqlash', `ls:${l.id}:${src}`);
  if (hasHttpsWebapp()) kb.webApp('📱 Ilovada', `${config.webappUrl}#/load/${l.id}`);
  kb.row();
  if (src === 's') kb.text('⬅️ Saqlanganlar', 'sv:0');
  else kb.text('⬅️ Ro‘yxatga', `r:${l.from.regionId}:0`);
  return kb;
}

export async function showLoad(ctx: Context, id: number, src: string) {
  const l = await getLoad(id);
  if (!l) return show(ctx, 'Yuk topilmadi yoki o‘chirilgan.');
  const active = isLoadActive(l);
  if (active) await trackContact(id, 'view', ctx.from?.id, 'bot');
  const header = active ? `🚚 Yuk № ${l.id}` : `⛔ Yuk № ${l.id} — e’lon yopilgan`;
  await show(ctx, loadText(l, header, { contacts: active }), await detailKeyboard(l, ctx.from!.id, src));
}

onCb(driver, /^l:(\d+):(\w)$/, async (ctx, m) => showLoad(ctx, Number(m[1]), m[2]));

onCb(driver, /^lc:(\d+)$/, async (ctx, m) => {
  const l = await getLoad(Number(m[1]));
  if (!l || !isLoadActive(l)) return { text: 'E’lon faol emas', alert: true };
  await trackContact(l.id, 'call', ctx.from.id, 'bot');
  await sendContactToUser(ctx.from.id, l);
  return '📞 Raqam chatga yuborildi';
});

onCb(driver, /^ls:(\d+):(\w)$/, async (ctx, m) => {
  const id = Number(m[1]);
  const was = await isSaved(ctx.from.id, id);
  await setSaved(ctx.from.id, id, !was, 'bot');
  const l = await getLoad(id);
  if (l) await ctx.editMessageReplyMarkup({ reply_markup: await detailKeyboard(l, ctx.from.id, m[2]) }).catch(() => {});
  return was ? 'Saqlanganlardan olib tashlandi' : '⭐ Saqlandi';
});

// ---------- Saqlanganlar ----------
export async function showSaved(ctx: Context, page = 0) {
  const all = await listSaved(ctx.from!.id);
  const slice = all.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
  const kb = new InlineKeyboard();
  if (!all.length) {
    kb.text('🚚 Yuklarni ko‘rish', 'c');
    return show(ctx, '⭐ <b>Saqlangan yuklar</b>\n\nHali hech narsa saqlanmagan. Yuk tafsilotida «⭐ Saqlash» ni bosing.', kb);
  }
  const lines = slice.map((l, i) => {
    const n = page * PER_PAGE + i + 1;
    return `<b>${n}. ${esc(routeShort(l))}</b>${l.isActive ? '' : ' — ⛔ yopilgan'}\n    📦 ${esc(l.title)}, ${l.weightT} t · 💰 ${esc(formatPrice(l))}`;
  });
  grid(kb, slice.map((l, i) => ({ text: NUM[i], data: `l:${l.id}:s` })), 5);
  pager(kb, page, all.length, PER_PAGE, (p) => `sv:${p}`);
  await show(ctx, `⭐ <b>Saqlangan yuklar</b> — ${all.length} ta\n\n${lines.join('\n\n')}`, kb);
}

onCb(driver, /^sv:(\d+)$/, async (ctx, m) => showSaved(ctx, Number(m[1])));

// ---------- Obunalar ----------
export async function showSubscriptions(ctx: Context) {
  const subs = await listSubscriptions(ctx.from!.id);
  const kb = new InlineKeyboard();
  let text = '🔔 <b>Obunalar</b>\n\nMos yuk joylanishi bilan bot sizga darhol xabar yuboradi.';
  if (subs.length) {
    text +=
      '\n\n' +
      subs
        .map(
          (s, i) =>
            `${NUM[i] ?? i + 1} ${s.isActive ? '🟢' : '⏸'} <b>${esc(s.fromRegion)} → ${esc(s.toCountry ?? 'istalgan joy')}</b>\n` +
            `    ${esc(s.truckType ?? 'Har qanday mashina')} · hozir ${s.matching} ta mos yuk`,
        )
        .join('\n\n');
    subs.slice(0, 10).forEach((s, i) => {
      kb.text(`${NUM[i]} ${s.isActive ? '⏸ To‘xtatish' : '▶️ Yoqish'}`, `st:${s.id}`).text('🗑', `sd:${s.id}`).row();
    });
  } else {
    text += '\n\nHali obuna yo‘q.';
  }
  kb.text('➕ Yangi obuna', 'sn');
  await show(ctx, text, kb);
}

onCb(driver, /^sb$/, async (ctx) => showSubscriptions(ctx));

onCb(driver, /^st:(\d+)$/, async (ctx, m) => {
  const id = Number(m[1]);
  const sub = (await listSubscriptions(ctx.from.id)).find((s) => s.id === id);
  if (!sub) return 'Topilmadi';
  await setSubscriptionActive(ctx.from.id, id, !sub.isActive);
  await showSubscriptions(ctx);
  return sub.isActive ? 'To‘xtatildi' : 'Yoqildi';
});

onCb(driver, /^sd:(\d+)$/, async (ctx, m) => {
  await deleteSubscription(ctx.from.id, Number(m[1]));
  await showSubscriptions(ctx);
  return 'O‘chirildi';
});

/** Tezkor obuna: shu viloyatdan, istalgan joyga, istalgan mashina */
onCb(driver, /^sq:(\d+)$/, async (ctx, m) => {
  await createSubscription(ctx.from.id, Number(m[1]), null, null, 'bot');
  return { text: '🔔 Obuna bo‘ldingiz! Bu hududdan yangi yuk chiqsa, xabar beramiz.', alert: true };
});

// Yangi obuna: davlat -> viloyat -> qayerga -> mashina turi
onCb(driver, /^sn$/, async (ctx) => {
  const countries = await regionsWithCounts();
  const kb = grid(new InlineKeyboard(), countries.map((c) => ({ text: c.name, data: `snc:${c.id}` })), 2).text('⬅️ Orqaga', 'sb');
  await show(ctx, '➕ <b>Yangi obuna</b> · 1/3\n\nQaysi davlatdan chiqadigan yuklar?', kb);
});

onCb(driver, /^snc:(\d+)$/, async (ctx, m) => {
  const country = (await regionsWithCounts()).find((c) => c.id === Number(m[1]));
  if (!country) return 'Topilmadi';
  const kb = grid(new InlineKeyboard(), country.regions.map((r) => ({ text: r.name, data: `snr:${r.id}` })), 2).text('⬅️ Orqaga', 'sn');
  await show(ctx, `➕ <b>Yangi obuna</b> · 1/3\n\n${esc(country.name)}: qaysi viloyatdan?`, kb);
});

onCb(driver, /^snr:(\d+)$/, async (ctx, m) => {
  const rid = Number(m[1]);
  const region = await getRegion(rid);
  const countries = await regionsWithCounts();
  const kb = new InlineKeyboard().text('🌍 Istalgan joyga', `snt:${rid}:0`).row();
  grid(kb, countries.map((c) => ({ text: c.name, data: `snt:${rid}:${c.id}` })), 2).text('⬅️ Orqaga', 'sn');
  await show(ctx, `➕ <b>Yangi obuna</b> · 2/3\n\n📍 ${esc(region?.name)} dan — qayerga?`, kb);
});

onCb(driver, /^snt:(\d+):(\d+)$/, async (ctx, m) => {
  const [rid, cid] = [m[1], m[2]];
  const kb = new InlineKeyboard().text('Har qanday mashina', `snk:${rid}:${cid}:-`).row();
  grid(kb, dict('truck').map((t) => ({ text: t.name, data: `snk:${rid}:${cid}:${t.id}` })), 3).text('⬅️ Orqaga', `snr:${rid}`);
  await show(ctx, '➕ <b>Yangi obuna</b> · 3/3\n\nMashina turi?', kb);
});

onCb(driver, /^snk:(\d+):(\d+):(-|\d+)$/, async (ctx, m) => {
  const truck = m[3] === '-' ? null : dictById(Number(m[3]))?.name ?? null;
  await createSubscription(ctx.from.id, Number(m[1]), Number(m[2]) || null, truck, 'bot');
  await showSubscriptions(ctx);
  return '🔔 Obuna qo‘shildi';
});

onCb(driver, /^noop$/, async () => {});

// ---------- Pastki menyu tugmalari ----------
driver.hears(MENU.loads, (ctx) => showCountries(ctx));
driver.hears(MENU.saved, (ctx) => showSaved(ctx));
driver.hears(MENU.subs, (ctx) => showSubscriptions(ctx));
driver.hears(MENU.help, (ctx) =>
  ctx.reply(
    '<b>Qanday foydalaniladi?</b>\n\n' +
      '🚚 <b>Yuklar</b> — davlat va viloyatni tanlang, shu yerdan chiqadigan faol yuklar chiqadi.\n' +
      '📞 Yuk tafsilotida «Raqamni olish» ni bosing — kontakt chatga keladi.\n' +
      '⭐ <b>Saqlangan</b> — keyinroq bog‘lanish uchun belgilangan yuklar.\n' +
      '🔔 <b>Obunalar</b> — yo‘nalishni tanlang, yangi yuk chiqishi bilan xabar olasiz.\n\n' +
      `Savollar: ${esc(getSettings().contactPhone)}${getSettings().contactTg ? ' · @' + esc(getSettings().contactTg) : ''}`,
    { parse_mode: 'HTML' },
  ),
);
