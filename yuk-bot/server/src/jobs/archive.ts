import cron from 'node-cron';
import { db } from '../db/knex.js';

/** Muddati o'tgan faol yuklarni arxivga o'tkazadi */
export async function archiveExpired() {
  const n = await db('loads')
    .where('status', 'active')
    .andWhere('expires_at', '<=', Date.now())
    .update({ status: 'archived', updated_at: Date.now() });
  if (n) console.log(`Arxivlandi: ${n} ta yuk`);
  return n;
}

export function startArchiveJob() {
  // Har 10 daqiqada. Ro'yxatlar baribir expires_at bo'yicha filtrlanadi,
  // shuning uchun muddati o'tgan yuk shu soniyadayoq ko'rinmay qoladi.
  cron.schedule('*/10 * * * *', () => {
    archiveExpired().catch((e) => console.error('Arxiv xatosi:', e));
  });
  void archiveExpired();
}
