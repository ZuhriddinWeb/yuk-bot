import type { FastifyReply, FastifyRequest } from 'fastify';
import { config, isAdmin } from '../config.js';
import { validateInitData, type TgUser } from '../lib/telegramAuth.js';
import { upsertUser, type UserRow } from '../lib/users.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: UserRow;
    isAdmin: boolean;
  }
}

/**
 * Har bir /api so'rovi: header "Authorization: tma <initData>".
 * Development'da DEV_AUTH_BYPASS=true bo'lsa brauzerda Telegram'siz ishlash mumkin.
 */
export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  const header = req.headers.authorization ?? '';
  let tg: TgUser | null = null;

  if (header.startsWith('tma ')) tg = validateInitData(header.slice(4));

  if (!tg && config.devAuthBypass) {
    const id = Number(req.headers['x-dev-user-id'] ?? config.devUserId);
    if (id) tg = { id, first_name: 'Dev', username: 'dev_user' };
  }

  if (!tg) return reply.code(401).send({ error: 'Avtorizatsiya xatosi' });

  const user = await upsertUser(tg);
  if (user.is_blocked) return reply.code(403).send({ error: 'Siz bloklangansiz' });

  req.user = user;
  req.isAdmin = isAdmin(Number(user.id));
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!req.isAdmin) return reply.code(403).send({ error: 'Faqat admin uchun' });
}
