import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createSubscription, deleteSubscription, getLoad, isLoadActive, isSaved, listActiveLoads, listSaved,
  listSubscriptions, regionsWithCounts, ServiceError, setSaved, setSubscriptionActive, trackContact,
} from '../lib/service.js';
import { sendContactToUser } from '../bot/notify.js';
import { publicDicts } from '../lib/dicts.js';
import { logOpen } from '../lib/events.js';

const idParam = z.object({ id: z.coerce.number().int().positive() });

export async function publicRoutes(app: FastifyInstance) {
  app.get('/me', async (req) => {
    logOpen(Number(req.user.id), 'app');
    return {
    id: Number(req.user.id),
    firstName: req.user.first_name,
    username: req.user.username,
    hasPhone: !!req.user.phone,
    isAdmin: req.isAdmin,
    };
  });

  /** Spravochniklar (transport, yuk nomlari, to'lov, valyuta) va umumiy sozlamalar */
  app.get('/dicts', async () => publicDicts());

  /** Davlatlar -> viloyatlar, har birida faol yuklar soni (avtomatik hisoblanadi) */
  app.get('/regions', async () => regionsWithCounts());

  app.get('/loads', async (req) => {
    const q = z
      .object({
        regionId: z.coerce.number().int().positive().optional(),
        countryId: z.coerce.number().int().positive().optional(),
        toCountryId: z.coerce.number().int().positive().optional(),
        truckType: z.string().max(32).optional(),
      })
      .parse(req.query);
    return listActiveLoads(q);
  });

  app.get('/loads/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const load = await getLoad(id);
    if (!load) throw new ServiceError('Yuk topilmadi', 404);
    const active = isLoadActive(load);
    if (active) await trackContact(id, 'view', Number(req.user.id));
    const saved = await isSaved(Number(req.user.id), id);
    // Faol bo'lmagan yukda aloqa ma'lumoti berilmaydi
    return { ...load, isActive: active, saved, ...(active ? {} : { contactPhone: null, contactTg: null }) };
  });

  /** "Qo'ng'iroq" / "Telegram" bosilganini hisoblash; qo'ng'iroqda bot kontaktni chatga yuboradi */
  app.post('/loads/:id/contact', async (req) => {
    const { id } = idParam.parse(req.params);
    const { type } = z.object({ type: z.enum(['call', 'tg']) }).parse(req.body);
    const load = await getLoad(id);
    if (!load || !isLoadActive(load)) throw new ServiceError('E’lon faol emas', 410);
    await trackContact(id, type, Number(req.user.id));
    if (type === 'call') await sendContactToUser(Number(req.user.id), load);
    return { ok: true };
  });

  // ---- Saqlanganlar ----
  app.get('/saved', async (req) => listSaved(Number(req.user.id)));

  app.post('/saved/:id', async (req) => {
    await setSaved(Number(req.user.id), idParam.parse(req.params).id, true);
    return { ok: true };
  });

  app.delete('/saved/:id', async (req) => {
    await setSaved(Number(req.user.id), idParam.parse(req.params).id, false);
    return { ok: true };
  });

  // ---- Obunalar ----
  app.get('/subscriptions', async (req) => listSubscriptions(Number(req.user.id)));

  app.post('/subscriptions', async (req) => {
    const b = z
      .object({
        fromRegionId: z.number().int().positive(),
        toCountryId: z.number().int().positive().nullable().optional(),
        truckType: z.string().max(32).nullable().optional(),
      })
      .parse(req.body);
    const id = await createSubscription(Number(req.user.id), b.fromRegionId, b.toCountryId ?? null, b.truckType ?? null);
    return { id };
  });

  app.patch('/subscriptions/:id', async (req) => {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    await setSubscriptionActive(Number(req.user.id), idParam.parse(req.params).id, isActive);
    return { ok: true };
  });

  app.delete('/subscriptions/:id', async (req) => {
    await deleteSubscription(Number(req.user.id), idParam.parse(req.params).id);
    return { ok: true };
  });
}
