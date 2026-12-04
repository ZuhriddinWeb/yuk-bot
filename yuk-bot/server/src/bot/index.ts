import { Keyboard } from 'grammy';
import { config, isAdmin } from '../config.js';
import { db } from '../db/knex.js';
import { upsertUser } from '../lib/users.js';
import { logOpen } from '../lib/events.js';
import { bot, hasHttpsWebapp } from './instance.js';
import { driver, showCountries, showLoad } from './driver.js';
import { wizard } from './wizard.js';
import { admin } from './admin.js';
import { dictsAdmin } from './dictsAdmin.js';
import { mainKeyboard } from './ui.js';

export { bot };

// 1) Foydalanuvchini saqlash / oxirgi faollik; bloklanganlarni e'tiborsiz qoldirish
bot.use(async (ctx, next) => {
  const relevant = ctx.chat?.type === 'private' || !!ctx.callbackQuery;
  if (!relevant || !ctx.from) return; // kanal/guruh yangilanishlari e'tiborsiz
  const user = await upsertUser(ctx.from);
  if (user.is_blocked) return;
  logOpen(ctx.from.id, 'bot');
  return next();
});

// 2) /start (deep link: /start load_123 — kanal postidan)
bot.command('start', async (ctx) => {
  const payload = ctx.match?.trim();
  const user = await db('users').where('id', ctx.from!.id).first();

  if (!user?.phone) {
    await ctx.reply(
      '<b>Assalomu alaykum!</b>\nBu yerda O‘zbekiston, Qozog‘iston va Rossiya bo‘ylab faol yuklarni topasiz.\n\n' +
        'Davom etish uchun telefon raqamingizni ulashing. Uni boshqa foydalanuvchilar ko‘rmaydi.',
      { parse_mode: 'HTML', reply_markup: new Keyboard().requestContact('📱 Raqamni ulashish').resized().oneTime() },
    );
    return;
  }

  const m = payload?.match(/^load_(\d+)$/);
  if (m) {
    await ctx.reply('🚚', { reply_markup: mainKeyboard(ctx.from!.id) });
    return showLoad(ctx, Number(m[1]), 'n');
  }
  await sendWelcome(ctx.chat.id, ctx.from!.id);
  await showCountries(ctx);
});

bot.on('message:contact', async (ctx) => {
  const c = ctx.message.contact;
  if (c.user_id !== ctx.from.id) {
    await ctx.reply('Iltimos, o‘zingizning raqamingizni pastdagi tugma orqali yuboring.');
    return;
  }
  const phone = c.phone_number.startsWith('+') ? c.phone_number : '+' + c.phone_number;
  await db('users').where('id', ctx.from.id).update({ phone });
  await sendWelcome(ctx.chat.id, ctx.from.id, '✅ Rahmat! Raqam saqlandi.\n\n');
  await showCountries(ctx);
});

async function sendWelcome(chatId: number, userId: number, prefix = '') {
  await bot.api.sendMessage(
    chatId,
    prefix +
      'Pastdagi menyudan foydalaning:\n' +
      '🚚 <b>Yuklar</b> — hudud bo‘yicha faol yuklar\n' +
      '🔔 <b>Obunalar</b> — yangi yuk chiqsa xabar olish\n' +
      '⭐ <b>Saqlangan</b> — belgilangan yuklar' +
      (isAdmin(userId) ? '\n\n🛠 Siz adminsiz: «Admin panel» va «Yuk qo‘shish» tugmalari mavjud.' : ''),
    { parse_mode: 'HTML', reply_markup: mainKeyboard(userId) },
  );
}

// /menu — pastki menyuni qayta chiqarish
bot.command('menu', (ctx) => ctx.reply('Menyu', { reply_markup: mainKeyboard(ctx.from!.id) }));

// 3) Wizard eng oldin (matnli javoblarni ushlaydi), keyin admin va haydovchi menyulari
bot.use(wizard);
bot.use(dictsAdmin);
bot.use(admin);
bot.use(driver);

// 4) Tanilmagan matn
bot.on('message:text', (ctx) =>
  ctx.reply('Pastdagi menyudan tanlang 👇', { reply_markup: mainKeyboard(ctx.from.id) }),
);

// Eski/noma'lum tugmalar
bot.on('callback_query:data', (ctx) => ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. /start ni bosing.' }));

export async function setupBotUi() {
  if (!hasHttpsWebapp()) {
    console.warn(`⚠️  WEBAPP_URL https emas (${config.webappUrl}). Mini App tugmalari ko‘rinmaydi — bot tugmalari ishlaydi.`);
  }
  await bot.api.setMyCommands([
    { command: 'start', description: 'Boshlash' },
    { command: 'menu', description: 'Menyuni ko‘rsatish' },
  ]);
  // Adminlar uchun qo'shimcha buyruqlar
  for (const id of config.adminIds) {
    await bot.api
      .setMyCommands(
        [
          { command: 'start', description: 'Boshlash' },
          { command: 'admin', description: 'Admin panel' },
          { command: 'add', description: 'Yuk qo‘shish' },
          { command: 'menu', description: 'Menyuni ko‘rsatish' },
        ],
        { scope: { type: 'chat', chat_id: id } },
      )
      .catch(() => {}); // admin hali botga yozmagan bo'lsa
  }
  if (hasHttpsWebapp()) {
    await bot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Yuklar', web_app: { url: config.webappUrl } } });
  } else {
    await bot.api.setChatMenuButton({ menu_button: { type: 'commands' } });
  }
}

bot.catch((err) => console.error('Bot xatosi:', err.error));
