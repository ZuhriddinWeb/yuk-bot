import { InlineKeyboard, Keyboard, type CallbackQueryContext, type Composer, type Context } from 'grammy';
import { config, isAdmin } from '../config.js';
import { ServiceError } from '../lib/service.js';
import { hasHttpsWebapp } from './instance.js';

/** Pastki menyu tugmalari matni */
export const MENU = {
  loads: '🚚 Yuklar',
  subs: '🔔 Obunalar',
  saved: '⭐ Saqlangan',
  app: '📱 Ilova',
  help: 'ℹ️ Yordam',
  admin: '🛠 Admin panel',
  add: '➕ Yuk qo‘shish',
} as const;

export const MENU_TEXTS: string[] = Object.values(MENU);

export function mainKeyboard(userId: number) {
  const kb = new Keyboard().text(MENU.loads).text(MENU.subs).row().text(MENU.saved);
  if (hasHttpsWebapp()) kb.webApp(MENU.app, config.webappUrl);
  else kb.text(MENU.help);
  if (isAdmin(userId)) kb.row().text(MENU.admin).text(MENU.add);
  return kb.resized().persistent();
}

const HTML = { parse_mode: 'HTML' as const, link_preview_options: { is_disabled: true } };

/**
 * Callback'dan kelgan bo'lsa — xabarni joyida tahrirlaydi (menyu "sahifa" kabi almashadi),
 * oddiy xabardan kelgan bo'lsa — yangi xabar yuboradi.
 */
export async function show(ctx: Context, text: string, kb?: InlineKeyboard) {
  const opts = { ...HTML, reply_markup: kb };
  if (ctx.callbackQuery?.message) {
    try {
      await ctx.editMessageText(text, opts);
      return;
    } catch (e) {
      const msg = (e as Error).message;
      if (msg.includes('message is not modified')) return;
      // kontakt/rasm xabarini tahrirlab bo'lmaydi — yangisini yuboramiz
    }
  }
  await ctx.reply(text, opts);
}

type Answer = void | string | { text: string; alert?: boolean };

/** Callback handler: xatolarni ushlaydi va har doim answerCallbackQuery qiladi */
export function onCb<C extends Context>(
  composer: Composer<C>,
  pattern: RegExp,
  fn: (ctx: CallbackQueryContext<C>, m: RegExpMatchArray) => Promise<Answer>,
) {
  composer.callbackQuery(pattern, async (ctx) => {
    const m = ctx.callbackQuery.data!.match(pattern)!;
    try {
      const a = await fn(ctx, m);
      if (typeof a === 'string') await ctx.answerCallbackQuery({ text: a });
      else if (a) await ctx.answerCallbackQuery({ text: a.text, show_alert: !!a.alert });
      else await ctx.answerCallbackQuery();
    } catch (e) {
      const text = e instanceof ServiceError ? e.message : 'Xatolik yuz berdi';
      if (!(e instanceof ServiceError)) console.error('Callback xatosi:', pattern, e);
      await ctx.answerCallbackQuery({ text, show_alert: true }).catch(() => {});
    }
  });
}

/** Tugmalarni n tadan qatorlarga terish */
export function grid(kb: InlineKeyboard, items: { text: string; data: string }[], perRow: number) {
  items.forEach((it, i) => {
    kb.text(it.text, it.data);
    if ((i + 1) % perRow === 0) kb.row();
  });
  if (items.length % perRow !== 0) kb.row();
  return kb;
}

/** Sahifalash tugmalari: ◀️ 2/5 ▶️ */
export function pager(kb: InlineKeyboard, page: number, total: number, perPage: number, data: (p: number) => string) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1) return kb;
  if (page > 0) kb.text('◀️', data(page - 1));
  kb.text(`${page + 1} / ${pages}`, 'noop');
  if (page < pages - 1) kb.text('▶️', data(page + 1));
  return kb.row();
}

export const NUM = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
