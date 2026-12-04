/**
 * Admin: spravochniklar va sozlamalarni bot ichida boshqarish.
 * Transport turlari, yuk nomlari, to'lov turlari, valyutalar + aloqa, e'lon muddati, kanal.
 */
import { Composer, InlineKeyboard, type Context } from 'grammy';
import { config, isAdmin } from '../config.js';
import {
  createDictItem, deleteDictItem, dict, dictById, getSettings, saveSettings, updateDictItem, type DictKind,
} from '../lib/dicts.js';
import { ServiceError } from '../lib/errors.js';
import { esc, hasHttpsWebapp } from './instance.js';
import { MENU_TEXTS, onCb, show } from './ui.js';

export const dictsAdmin = new Composer<Context>();
const only = dictsAdmin.filter((ctx) => !!ctx.from && isAdmin(ctx.from.id));

export const KIND_TITLE: Record<DictKind, string> = {
  truck: '🚛 Transport turlari',
  cargo: '📦 Yuk nomlari',
  payment: '💳 To‘lov turlari',
  currency: '💱 Valyutalar',
};

/** Matn kutilayotgan amal: yangi element qo'shish yoki sozlama qiymati */
type Pending = { type: 'add'; kind: DictKind } | { type: 'rename'; id: number } | { type: 'setting'; key: 'contactPhone' | 'contactTg' };
const pending = new Map<number, Pending>();

async function showKinds(ctx: Context) {
  const kb = new InlineKeyboard();
  (Object.keys(KIND_TITLE) as DictKind[]).forEach((k) => kb.text(`${KIND_TITLE[k]} (${dict(k, true).length})`, `dk:${k}`).row());
  kb.text('🌍 Davlat va viloyatlar', 'dr').row();
  kb.text('⚙️ Umumiy sozlamalar', 'ds').row();
  kb.text('⬅️ Admin panel', 'adm');
  await show(ctx, '📚 <b>Spravochniklar</b>\n\nBu ro‘yxatlar yuk qo‘shishda, filtrlarda va obunalarda ishlatiladi.', kb);
}

async function showKind(ctx: Context, kind: DictKind) {
  const items = dict(kind, true);
  const lines = items.map((i, n) => `${n + 1}. ${i.isActive ? '🟢' : '⚪️'} ${esc(i.name)}${i.code ? ` <code>${i.code}</code>` : ''}`);
  const kb = new InlineKeyboard();
  items.forEach((i, n) => {
    kb.text(`${n + 1}. ${i.isActive ? '🙈 Yashirish' : '👁 Ko‘rsatish'}`, `dt:${i.id}`).text('✏️', `dn:${i.id}`).text('🗑', `dx:${i.id}`).row();
  });
  kb.text('➕ Qo‘shish', `da:${kind}`).row().text('⬅️ Spravochniklar', 'dk');
  const hint = kind === 'currency' ? '\n\nQo‘shish formati: <code>KOD belgi</code>, masalan <code>EUR €</code>' : '';
  await show(ctx, `<b>${KIND_TITLE[kind]}</b>\n🟢 faol · ⚪️ yashirin\n\n${lines.join('\n') || 'Ro‘yxat bo‘sh'}${hint}`, kb);
}

async function showSettings(ctx: Context) {
  const s = getSettings();
  const text =
    '⚙️ <b>Umumiy sozlamalar</b>\n\n' +
    `☎️ Standart telefon: <b>${esc(s.contactPhone) || '—'}</b>\n` +
    `✈️ Standart Telegram: <b>${s.contactTg ? '@' + esc(s.contactTg) : '—'}</b>\n` +
    `⏳ E’lon muddati (standart): <b>${s.defaultExpireDays} kun</b>\n` +
    `📢 Kanalga avto-post (standart): <b>${s.channelPostDefault ? 'ha' : 'yo‘q'}</b>${config.channelId ? '' : ' <i>(CHANNEL_ID berilmagan)</i>'}\n\n` +
    '<i>Yukda alohida aloqa ko‘rsatilmasa — shu raqam chiqadi.</i>';
  const kb = new InlineKeyboard()
    .text('✏️ Telefon', 'de:contactPhone')
    .text('✏️ Telegram', 'de:contactTg')
    .row();
  [1, 2, 3, 5, 7].forEach((n) => kb.text(`${n === s.defaultExpireDays ? '✅ ' : ''}${n} kun`, `dd:${n}`));
  kb.row().text(s.channelPostDefault ? '📢 Kanalga post: HA' : '🔕 Kanalga post: YO‘Q', 'dc').row().text('⬅️ Spravochniklar', 'dk');
  await show(ctx, text, kb);
}

onCb(only, /^dk$/, async (ctx) => {
  pending.delete(ctx.from.id);
  await showKinds(ctx);
});
onCb(only, /^dk:(truck|cargo|payment|currency)$/, async (ctx, m) => {
  pending.delete(ctx.from.id);
  await showKind(ctx, m[1] as DictKind);
});

onCb(only, /^dt:(\d+)$/, async (ctx, m) => {
  const item = dictById(Number(m[1]));
  if (!item) return 'Topilmadi';
  await updateDictItem(item.id, { isActive: !item.isActive });
  await showKind(ctx, item.kind);
  return item.isActive ? 'Yashirildi' : 'Ko‘rsatildi';
});

onCb(only, /^dx:(\d+)$/, async (ctx, m) => {
  const item = dictById(Number(m[1]));
  if (!item) return 'Topilmadi';
  await deleteDictItem(item.id);
  await showKind(ctx, item.kind);
  return 'O‘chirildi';
});

onCb(only, /^dn:(\d+)$/, async (ctx, m) => {
  const item = dictById(Number(m[1]));
  if (!item) return 'Topilmadi';
  pending.set(ctx.from.id, { type: 'rename', id: item.id });
  await show(ctx, `✏️ «${esc(item.name)}» uchun yangi nomni yozing:`, new InlineKeyboard().text('Bekor', `dk:${item.kind}`));
});

onCb(only, /^da:(truck|cargo|payment|currency)$/, async (ctx, m) => {
  const kind = m[1] as DictKind;
  pending.set(ctx.from.id, { type: 'add', kind });
  const hint =
    kind === 'currency'
      ? 'Kod va belgini yozing, masalan: <code>EUR €</code>'
      : 'Nomini yozing. Bir nechtasini vergul bilan yozish mumkin, masalan: <code>Tent, Ref, Izoterm</code>';
  await show(ctx, `➕ <b>${KIND_TITLE[kind]}</b>\n\n${hint}`, new InlineKeyboard().text('Bekor', `dk:${kind}`));
});

onCb(only, /^ds$/, async (ctx) => {
  pending.delete(ctx.from.id);
  await showSettings(ctx);
});
onCb(only, /^dd:(\d+)$/, async (ctx, m) => {
  await saveSettings({ defaultExpireDays: Number(m[1]) });
  await showSettings(ctx);
  return 'Saqlandi';
});
onCb(only, /^dc$/, async (ctx) => {
  await saveSettings({ channelPostDefault: !getSettings().channelPostDefault });
  await showSettings(ctx);
  return 'Saqlandi';
});
onCb(only, /^de:(contactPhone|contactTg)$/, async (ctx, m) => {
  pending.set(ctx.from.id, { type: 'setting', key: m[1] as 'contactPhone' | 'contactTg' });
  await show(
    ctx,
    m[1] === 'contactPhone' ? '☎️ Yangi telefon raqamni yozing, masalan: <code>+998933225707</code>' : '✈️ Telegram username yozing, masalan: <code>@uzdev75</code>',
    new InlineKeyboard().text('Bekor', 'ds'),
  );
});

// Hududlar Mini App'da boshqariladi (ro'yxat uzun, tartiblash qulay)
onCb(only, /^dr$/, async (ctx) => {
  const kb = new InlineKeyboard();
  if (hasHttpsWebapp()) kb.webApp('🌍 Hududlarni ochish', `${config.webappUrl}#/admin/regions`).row();
  kb.text('⬅️ Spravochniklar', 'dk');
  await show(
    ctx,
    '🌍 <b>Davlat va viloyatlar</b>\n\nRo‘yxat uzun bo‘lgani uchun u Mini App’da boshqariladi: qo‘shish, yashirish, tartiblash, nomini o‘zgartirish.' +
      (hasHttpsWebapp() ? '' : '\n\n<i>WEBAPP_URL https bo‘lganda tugma chiqadi.</i>'),
    kb,
  );
});

/** Kutilgan matnli javoblar */
only.on('message:text', async (ctx, next) => {
  const p = pending.get(ctx.from.id);
  const text = ctx.message.text.trim();
  if (!p || text.startsWith('/')) return next();
  if (MENU_TEXTS.includes(text)) {
    pending.delete(ctx.from.id);
    return next();
  }
  pending.delete(ctx.from.id);
  try {
    if (p.type === 'add') {
      if (p.kind === 'currency') {
        const [code, ...sym] = text.split(/\s+/);
        await createDictItem({ kind: 'currency', code, name: sym.join(' ') || code });
      } else {
        const names = text.split(',').map((s) => s.trim()).filter(Boolean);
        const errors: string[] = [];
        for (const name of names) {
          try {
            await createDictItem({ kind: p.kind, name });
          } catch (e) {
            errors.push(`${name}: ${(e as Error).message}`);
          }
        }
        if (errors.length) await ctx.reply('⚠️ ' + errors.join('\n'));
      }
      return showKind(ctx, p.kind);
    }
    if (p.type === 'rename') {
      const item = await updateDictItem(p.id, { name: text });
      return showKind(ctx, item!.kind);
    }
    if (p.type === 'setting') {
      await saveSettings({ [p.key]: text });
      return showSettings(ctx);
    }
  } catch (e) {
    await ctx.reply('❌ ' + (e instanceof ServiceError ? e.message : 'Saqlab bo‘lmadi: ' + (e as Error).message));
  }
});

dictsAdmin.callbackQuery(/^(dk|dt:|dx:|dn:|da:|ds|dd:|dc|de:|dr)/, (ctx) => ctx.answerCallbackQuery({ text: 'Faqat admin uchun', show_alert: true }));
