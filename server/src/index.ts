import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { webhookCallback } from 'grammy';
import { ZodError } from 'zod';
import { config } from './config.js';
import { db, migrate } from './db/knex.js';
import { seedIfEmpty } from './db/seed.js';
import { reloadDicts } from './lib/dicts.js';
import { bot, setupBotUi } from './bot/index.js';
import { authenticate } from './api/auth.js';
import { publicRoutes } from './api/public.js';
import { adminRoutes } from './api/admin.js';
import { startArchiveJob } from './jobs/archive.js';
import { ServiceError } from './lib/service.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const miniappDist = process.env.MINIAPP_DIST ?? path.resolve(here, '../../miniapp/dist');

async function main() {
  await migrate();
  await seedIfEmpty();
  await reloadDicts();

  const app = Fastify({ logger: { level: config.isProd ? 'info' : 'debug' }, trustProxy: true });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: err.issues.map((i) => i.message).join('; ') });
    }
    if (err instanceof ServiceError) {
      return reply.code(err.statusCode).send({ error: err.message });
    }
    req.log.error(err);
        const e = err as { statusCode?: number; message?: string };
    reply.code(e.statusCode ?? 500).send({ error: config.isProd ? 'Server xatosi' : e.message ?? 'Xato' });
  });

  app.decorateRequest('user', null as any);
  app.decorateRequest('isAdmin', false);

  app.get('/health', async () => ({ ok: true, db: config.db.client }));

  // ---- API ----
  await app.register(
    async (api) => {
      api.addHook('preHandler', authenticate);
      await api.register(publicRoutes);
      await api.register(adminRoutes, { prefix: '/admin' });
    },
    { prefix: '/api' },
  );

  // ---- Bot webhook ----
  if (config.botMode === 'webhook') {
    app.post('/bot/webhook', webhookCallback(bot, 'fastify', { secretToken: config.webhookSecret || undefined }));
  }

  // ---- Mini App (build qilingan statik fayllar) ----
  if (fs.existsSync(miniappDist)) {
    await app.register(fastifyStatic, { root: miniappDist, prefix: '/' });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api')) return reply.sendFile('index.html');
      reply.code(404).send({ error: 'Topilmadi' });
    });
  } else {
    app.log.warn(`Mini App build topilmadi (${miniappDist}). Localda "npm run dev" bilan Vite alohida ishlaydi.`);
  }

  await app.listen({ port: config.port, host: '0.0.0.0' });

  startArchiveJob();

  try {
    await setupBotUi();
  } catch (e) {
    app.log.warn('Bot menyusini sozlab bo‘lmadi: ' + (e as Error).message);
  }

  if (config.botMode === 'webhook') {
    if (!config.publicUrl) throw new Error('BOT_MODE=webhook uchun PUBLIC_URL kerak');
    await bot.api.setWebhook(`${config.publicUrl}/bot/webhook`, {
      secret_token: config.webhookSecret || undefined,
      drop_pending_updates: false,
    });
    app.log.info('Webhook o‘rnatildi');
  } else {
    await bot.api.deleteWebhook();
    void bot.start({ onStart: (me) => app.log.info(`Bot @${me.username} polling rejimida ishga tushdi`) });
  }

  const shutdown = async () => {
    app.log.info('To‘xtatilmoqda...');
    if (config.botMode === 'polling') await bot.stop();
    await app.close();
    await db.destroy();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
