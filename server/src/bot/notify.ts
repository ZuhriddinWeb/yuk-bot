import { InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { db } from '../db/knex.js';
import { getSettings } from '../lib/dicts.js';
import { fmtDay, formatPrice, type LoadDTO } from '../lib/loads.js';
import { bot, esc, hasHttpsWebapp } from './instance.js';

/** Yuk haqida to'liq matn (bot xabarlari, kanal posti va tafsilot uchun) */
export function loadText(l: LoadDTO, header?: string, opts: { contacts?: boolean } = { contacts: true }) {
  const to = l.to.region ? `${esc(l.to.region)} (${esc(l.to.country)})` : `${esc(l.to.country)}, istalgan shahar`;
  const route = [`📍 <b>${esc(l.from.region)}</b> (${esc(l.from.country)})`, `🏁 <b>${to}</b>`].join('\n');
  const details = [
    `📦 Yuk: <b>${esc(l.title)}</b>`,
    `⚖️ Og‘irligi: <b>${l.weightT} t</b>${l.volumeM3 ? ` · ${l.volumeM3} m³` : ''}`,
    l.truckType ? `🚛 Mashina: <b>${esc(l.truckType)}</b>` : '',
    `💰 Narxi: <b>${esc(formatPrice(l))}</b>${l.paymentType ? ` · ${esc(l.paymentType.toLowerCase())}` : ''}`,
    `📅 Yuklash: <b>${fmtDay(l.loadDate)}</b> · e’lon ${fmtDay(l.expiresDate)} gacha`,
    l.note ? `💬 ${esc(l.note)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const contacts = opts.contacts ? `☎️ ${esc(l.contactPhone)}${l.contactTg ? ' · @' + esc(l.contactTg) : ''}` : '';
  return [header ? `<b>${header}</b>` : '', route, details, contacts].filter(Boolean).join('\n\n');
}

/** Yangi yuk: mos obunachilarga xabar */
export async function notifySubscribers(l: LoadDTO) {
  const rows: { user_id: number }[] = await db('subscriptions as s')
    .join('users as u', 'u.id', 's.user_id')
    .where('s.is_active', true)
    .andWhere('u.is_blocked', false)
    .andWhere('s.from_region_id', l.from.regionId)
    .andWhere((q) => q.whereNull('s.to_country_id').orWhere('s.to_country_id', l.to.countryId))
    .andWhere((q) => q.whereNull('s.truck_type').orWhere('s.truck_type', l.truckType ?? ''))
    .distinct('s.user_id');

  const kb = new InlineKeyboard().text('📋 Batafsil', `l:${l.id}:n`).text('📞 Raqamni olish', `lc:${l.id}`);
  if (hasHttpsWebapp()) kb.row().webApp('📱 Ilovada ochish', `${config.webappUrl}#/load/${l.id}`);

  for (const { user_id } of rows) {
    try {
      await bot.api.sendMessage(Number(user_id), loadText(l, '🔔 YANGI YUK · obunangiz bo‘yicha', { contacts: false }), {
        parse_mode: 'HTML',
        reply_markup: kb,
      });
    } catch (e) {
      console.warn('Xabar yuborilmadi', user_id, (e as Error).message);
    }
    await new Promise((r) => setTimeout(r, 40)); // Telegram limiti: ~30 xabar/sek
  }
  return rows.length;
}

/** Kanalga post. Kanalda web_app tugmasi ishlamaydi, shuning uchun t.me havolalar ishlatiladi. */
export async function postToChannel(l: LoadDTO): Promise<number | null> {
  if (!config.channelId) return null;
  const kb = new InlineKeyboard();
  if (config.miniappLink) kb.url('📱 Mini app’da ochish', `${config.miniappLink}?startapp=load_${l.id}`);
  else if (config.botUsername) kb.url('🤖 Botda ochish', `https://t.me/${config.botUsername}?start=load_${l.id}`);
  if (l.contactTg) kb.url('✈️ Telegram', `https://t.me/${l.contactTg}`);
  const msg = await bot.api.sendMessage(config.channelId, loadText(l, '🚚 YANGI YUK'), {
    parse_mode: 'HTML',
    reply_markup: kb,
  });
  return msg.message_id;
}

export async function removeFromChannel(messageId: number | null) {
  if (!config.channelId || !messageId) return;
  try {
    await bot.api.deleteMessage(config.channelId, messageId);
  } catch {
    /* 48 soatdan eski postni o'chirib bo'lmaydi — e'tiborsiz */
  }
}

/** Telefon raqamni kontakt sifatida chatga yuborish (bosib qo'ng'iroq qilish mumkin) */
export async function sendContactToUser(userId: number, l: LoadDTO) {
  try {
    await bot.api.sendContact(userId, l.contactPhone ?? getSettings().contactPhone, 'Yuk egasi', {
      last_name: `№${l.id} · ${l.from.region} → ${l.to.region ?? l.to.country}`,
    });
  } catch (e) {
    console.warn('Kontakt yuborilmadi', (e as Error).message);
  }
}
