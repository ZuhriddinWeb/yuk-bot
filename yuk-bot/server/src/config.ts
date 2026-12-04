import 'dotenv/config';

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`.env da ${name} topilmadi`);
  return v;
}

const isProd = process.env.NODE_ENV === 'production';

export const config = {
  isProd,
  port: Number(process.env.PORT ?? 3000),
  botToken: req('BOT_TOKEN'),
  botUsername: process.env.BOT_USERNAME ?? '',
  botMode: (process.env.BOT_MODE ?? 'polling') as 'polling' | 'webhook',
  publicUrl: (process.env.PUBLIC_URL ?? '').replace(/\/$/, ''),
  webhookSecret: process.env.WEBHOOK_SECRET ?? '',
  webappUrl: process.env.WEBAPP_URL ?? '',
  miniappLink: process.env.MINIAPP_LINK ?? '',
  adminIds: (process.env.ADMIN_IDS ?? '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0),
  channelId: process.env.CHANNEL_ID ?? '',
  defaultPhone: process.env.DEFAULT_CONTACT_PHONE ?? '',
  defaultTg: (process.env.DEFAULT_CONTACT_TG ?? '').replace(/^@/, ''),
  tzOffset: process.env.TZ_OFFSET ?? '+05:00',
  db: {
    client: (process.env.DB_CLIENT ?? 'sqlite') as 'sqlite' | 'mysql',
    sqliteFile: process.env.SQLITE_FILE ?? './data/dev.sqlite',
    url: process.env.DATABASE_URL ?? process.env.MYSQL_URL ?? '',
  },
  // Production'da bypass hech qachon ishlamaydi
  devAuthBypass: !isProd && process.env.DEV_AUTH_BYPASS === 'true',
  devUserId: Number(process.env.DEV_USER_ID ?? 0),
};

export const isAdmin = (telegramId: number) => config.adminIds.includes(telegramId);
