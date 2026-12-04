import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../db/knex.js';
import { whereActive } from '../lib/loads.js';
import {
  createLoad, deleteLoad, extendLoad, getLoad, getStats, listAdminLoads, listUsers,
  setLoadStatus, setUserBlocked, updateLoad, ServiceError,
} from '../lib/service.js';
import { requireAdmin } from './auth.js';
import { getAnalytics } from '../lib/analytics.js';
import {
  createDictItem, deleteDictItem, dict, DICT_KINDS, getSettings, reorderDict, saveSettings, updateDictItem,
} from '../lib/dicts.js';

const idParam = z.object({ id: z.coerce.number().int().positive() });

export async function adminRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAdmin);

  app.get('/stats', async () => getStats());

  app.get('/analytics', async (req) => {
    const { days } = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }).parse(req.query);
    return getAnalytics(days);
  });

  app.get('/loads', async (req) => {
    const q = z
      .object({
        status: z.enum(['active', 'expiring', 'archived']).default('active'),
        q: z.string().max(100).optional(),
        countryId: z.coerce.number().int().positive().optional(),
      })
      .parse(req.query);
    return listAdminLoads(q);
  });

  app.get('/loads/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const load = await getLoad(id);
    if (!load) throw new ServiceError('Topilmadi', 404);
    return load;
  });

  app.post('/loads', async (req) => createLoad(req.body, Number(req.user.id)));

  app.put('/loads/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    return updateLoad(id, req.body);
  });

  app.post('/loads/:id/extend', async (req) => {
    const { id } = idParam.parse(req.params);
    const { expiresDate } = z.object({ expiresDate: z.string() }).parse(req.body);
    return extendLoad(id, expiresDate);
  });

  app.post('/loads/:id/close', async (req) => setLoadStatus(idParam.parse(req.params).id, 'closed'));
  app.post('/loads/:id/archive', async (req) => setLoadStatus(idParam.parse(req.params).id, 'archived'));

  app.delete('/loads/:id', async (req) => {
    await deleteLoad(idParam.parse(req.params).id);
    return { ok: true };
  });

  // ---- Foydalanuvchilar ----
  app.get('/users', async (req) => {
    const q = z.object({ q: z.string().max(100).optional(), blocked: z.enum(['1', '0']).optional() }).parse(req.query);
    return listUsers({ q: q.q, blocked: q.blocked === undefined ? undefined : q.blocked === '1' });
  });

  app.post('/users/:id/block', async (req) => {
    const { id } = idParam.parse(req.params);
    const { blocked, reason } = z.object({ blocked: z.boolean(), reason: z.string().max(255).optional() }).parse(req.body);
    await setUserBlocked(Number(req.user.id), id, blocked, reason);
    return { ok: true };
  });

  // ---- Spravochniklar ----
  app.get('/dicts', async () => ({
    truck: dict('truck', true),
    cargo: dict('cargo', true),
    payment: dict('payment', true),
    currency: dict('currency', true),
    settings: getSettings(),
  }));

  app.post('/dicts', async (req) => createDictItem(req.body));

  app.patch('/dicts/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const b = z.object({ name: z.string().trim().min(1).max(100).optional(), isActive: z.boolean().optional() }).parse(req.body);
    return updateDictItem(id, b);
  });

  app.delete('/dicts/:id', async (req) => {
    await deleteDictItem(idParam.parse(req.params).id);
    return { ok: true };
  });

  app.post('/dicts/reorder', async (req) => {
    const { kind, ids } = z.object({ kind: z.enum(DICT_KINDS), ids: z.array(z.number().int().positive()).max(500) }).parse(req.body);
    await reorderDict(kind, ids);
    return { ok: true };
  });

  app.get('/settings', async () => getSettings());
  app.put('/settings', async (req) => saveSettings(req.body));

  // ---- Davlat va viloyatlar ----
  app.get('/regions', async () => {
    const countries = await db('countries').orderBy(['sort', 'id']);
    const regions = await db('regions').orderBy(['sort', 'id']);
    const counts: any[] = await whereActive(db('loads as l').select('l.from_region_id').count({ c: '*' }).groupBy('l.from_region_id'));
    const byRegion = new Map(counts.map((r) => [Number(r.from_region_id), Number(r.c)]));
    return countries.map((c: any) => {
      const list = regions
        .filter((r: any) => r.country_id === c.id)
        .map((r: any) => ({ id: r.id, name: r.name, sort: r.sort, isActive: !!r.is_active, count: byRegion.get(r.id) ?? 0 }));
      return { id: c.id, name: c.name, sort: c.sort, isActive: !!c.is_active, total: list.reduce((s: number, r: any) => s + r.count, 0), regions: list };
    });
  });

  app.post('/countries', async (req) => {
    const { name } = z.object({ name: z.string().trim().min(1).max(100) }).parse(req.body);
    const max = await db('countries').max({ m: 'sort' }).first();
    const [id] = await db('countries').insert({ name, sort: Number((max as any)?.m ?? 0) + 1, is_active: true });
    return { id };
  });

  app.patch('/countries/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const b = z.object({ name: z.string().trim().min(1).max(100).optional(), isActive: z.boolean().optional(), sort: z.number().int().optional() }).parse(req.body);
    await db('countries').where('id', id).update({
      ...(b.name !== undefined && { name: b.name }),
      ...(b.isActive !== undefined && { is_active: b.isActive }),
      ...(b.sort !== undefined && { sort: b.sort }),
    });
    return { ok: true };
  });

  app.post('/regions', async (req) => {
    const { countryId, name } = z.object({ countryId: z.number().int().positive(), name: z.string().trim().min(1).max(100) }).parse(req.body);
    const max = await db('regions').where('country_id', countryId).max({ m: 'sort' }).first();
    const [id] = await db('regions').insert({ country_id: countryId, name, sort: Number((max as any)?.m ?? 0) + 1, is_active: true });
    return { id };
  });

  app.patch('/regions/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const b = z.object({ name: z.string().trim().min(1).max(100).optional(), isActive: z.boolean().optional(), sort: z.number().int().optional() }).parse(req.body);
    await db('regions').where('id', id).update({
      ...(b.name !== undefined && { name: b.name }),
      ...(b.isActive !== undefined && { is_active: b.isActive }),
      ...(b.sort !== undefined && { sort: b.sort }),
    });
    return { ok: true };
  });

  /** Tartibni saqlash: [id, id, id] ketma-ketligida */
  app.post('/regions/reorder', async (req) => {
    const { ids } = z.object({ ids: z.array(z.number().int().positive()).max(500) }).parse(req.body);
    await db.transaction(async (trx) => {
      for (let i = 0; i < ids.length; i++) await trx('regions').where('id', ids[i]).update({ sort: i });
    });
    return { ok: true };
  });

  app.delete('/regions/:id', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    const used = await db('loads').where('from_region_id', id).orWhere('to_region_id', id).first();
    if (used) return reply.code(409).send({ error: 'Bu viloyatda yuklar bor. O‘chirish o‘rniga yashiring.' });
    await db('regions').where('id', id).delete();
    return { ok: true };
  });
}
