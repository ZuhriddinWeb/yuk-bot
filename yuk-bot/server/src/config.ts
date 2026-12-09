import 'dotenv/config';

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`.env da ${name} topilmadi`);
  return v;
}

const isProd = process.env.NODE_ENV === 'production';

/**
 * MySQL manzili: birinchi bo'sh bo'lmagan qiymat olinadi.
 * Railway havolasi bo'sh qaytsa ham MYSQLHOST/MYSQLUSER/... dan yig'ib oladi.
 */
function mysqlUrl(): string {
  const e = process.env;
  const direct = [e.DATABASE_URL, e.MYSQL_URL, e.MYSQL_PRIVATE_URL].find((v) => v && v.trim() && !v.includes('${{'));
  if (direct) return direct.trim();
  if (e.MYSQLHOST && e.MYSQLUSER) {
    const pass = encodeURIComponent(e.MYSQLPASSWORD ?? e.MYSQL_ROOT_PASSWORD ?? '');
    return `mysql://${e.MYSQLUSER}:${pass}@${e.MYSQLHOST}:${e.MYSQLPORT ?? 3306}/${e.MYSQLDATABASE ?? e.MYSQL_DATABASE ?? 'railway'}`;
  }
  return '';
}

/** Diagnostika: qaysi baza o'zgaruvchilari mavjud (qiymatlarisiz) */
export function dbEnvReport() {
  const keys = ['DATABASE_URL', 'MYSQL_URL', 'MYSQL_PRIVATE_URL', 'MYSQLHOST', 'MYSQLUSER', 'MYSQLPASSWORD', 'MYSQLDATABASE'];
  return keys.map((k) => `${k}=${process.env[k] ? (process.env[k]!.includes('${{') ? 'HAVOLA ULANMAGAN' : 'bor') : 'yo‘q/bo‘sh'}`).join(', ');
}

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
    url: mysqlUrl(),
  },
  // Production'da bypass hech qachon ishlamaydi
  devAuthBypass: !isProd && process.env.DEV_AUTH_BYPASS === 'true',
  devUserId: Number(process.env.DEV_USER_ID ?? 0),
};

export const isAdmin = (telegramId: number) => config.adminIds.includes(telegramId);
