import { db } from './knex.js';

// Boshlang'ich davlat va viloyatlar. Keyin admin paneldan tahrirlanadi.
const DATA: Record<string, string[]> = {
  'O‘zbekiston': [
    'Toshkent', 'Toshkent viloyati', 'Andijon', 'Namangan', 'Farg‘ona', 'Sirdaryo', 'Jizzax',
    'Samarqand', 'Qashqadaryo', 'Surxondaryo', 'Buxoro', 'Navoiy', 'Xorazm', 'Qoraqalpog‘iston',
  ],
  'Qozog‘iston': ['Olmaota', 'Ostona', 'Shymkent', 'Turkiston', 'Qaraganda', 'Aqtobe'],
  Rossiya: ['Moskva', 'Sankt-Peterburg', 'Yekaterinburg', 'Novosibirsk', 'Qozon', 'Samara'],
  'Qirg‘iziston': ['Bishkek', 'O‘sh'],
  Tojikiston: ['Dushanbe', 'Xo‘jand'],
};

export async function seedIfEmpty() {
  const row = await db('countries').count<{ c: number | string }[]>({ c: '*' }).first();
  if (Number(row?.c ?? 0) > 0) return false;

  let cSort = 0;
  for (const [country, regions] of Object.entries(DATA)) {
    const [countryId] = await db('countries').insert({ name: country, sort: cSort++, is_active: true });
    await db('regions').insert(
      regions.map((name, i) => ({ country_id: countryId, name, sort: i, is_active: true })),
    );
  }
  console.log('Boshlang‘ich davlat va viloyatlar qo‘shildi');
  return true;
}
