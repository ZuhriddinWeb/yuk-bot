import type { Knex } from 'knex';

/*
 * Migratsiyalar kod ichida saqlanadi: bir xil kod SQLite va MySQL'da ishlaydi.
 * Sanalar: expires_at va *_at ustunlari — epoch millisekund (BIGINT).
 * Bu ikki bazada ham bir xil taqqoslanadi.
 */
type Migration = { up: (k: Knex) => Promise<void>; down: (k: Knex) => Promise<void> };

const migrations: Record<string, Migration> = {
  '001_init': {
    async up(k) {
      await k.schema.createTable('countries', (t) => {
        t.increments('id').primary();
        t.string('name', 100).notNullable();
        t.integer('sort').notNullable().defaultTo(0);
        t.boolean('is_active').notNullable().defaultTo(true);
      });

      await k.schema.createTable('regions', (t) => {
        t.increments('id').primary();
        t.integer('country_id').unsigned().notNullable().references('id').inTable('countries').onDelete('CASCADE');
        t.string('name', 100).notNullable();
        t.integer('sort').notNullable().defaultTo(0);
        t.boolean('is_active').notNullable().defaultTo(true);
        t.index(['country_id']);
      });

      await k.schema.createTable('users', (t) => {
        t.bigInteger('id').primary(); // Telegram ID
        t.string('first_name', 128);
        t.string('last_name', 128);
        t.string('username', 64);
        t.string('phone', 32);
        t.string('lang', 8).notNullable().defaultTo('uz');
        t.boolean('is_blocked').notNullable().defaultTo(false);
        t.string('block_reason', 255);
        t.bigInteger('created_at').notNullable();
        t.bigInteger('last_seen_at').notNullable();
      });

      await k.schema.createTable('loads', (t) => {
        t.increments('id').primary();
        t.integer('from_country_id').unsigned().notNullable().references('id').inTable('countries');
        t.integer('from_region_id').unsigned().notNullable().references('id').inTable('regions');
        t.integer('to_country_id').unsigned().notNullable().references('id').inTable('countries');
        t.integer('to_region_id').unsigned().references('id').inTable('regions');
        t.string('title', 150).notNullable();
        t.decimal('weight_t', 8, 2).notNullable();
        t.decimal('volume_m3', 8, 2);
        t.decimal('price', 14, 2);
        t.string('currency', 8).notNullable().defaultTo('USD');
        t.boolean('price_negotiable').notNullable().defaultTo(false);
        t.string('payment_type', 32);
        t.string('truck_type', 32);
        t.string('load_date', 10).notNullable(); // YYYY-MM-DD
        t.string('expires_date', 10).notNullable(); // YYYY-MM-DD
        t.bigInteger('expires_at').notNullable(); // shu kunning oxiri, epoch ms
        t.text('note');
        t.string('contact_phone', 32);
        t.string('contact_tg', 64);
        t.string('status', 16).notNullable().defaultTo('active'); // active | closed | archived
        t.integer('views').notNullable().defaultTo(0);
        t.integer('call_clicks').notNullable().defaultTo(0);
        t.integer('tg_clicks').notNullable().defaultTo(0);
        t.bigInteger('channel_message_id');
        t.bigInteger('created_by');
        t.bigInteger('created_at').notNullable();
        t.bigInteger('updated_at').notNullable();
        t.index(['status', 'expires_at']);
        t.index(['from_region_id']);
      });

      await k.schema.createTable('subscriptions', (t) => {
        t.increments('id').primary();
        t.bigInteger('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        t.integer('from_region_id').unsigned().notNullable().references('id').inTable('regions').onDelete('CASCADE');
        t.integer('to_country_id').unsigned().references('id').inTable('countries').onDelete('CASCADE');
        t.string('truck_type', 32);
        t.boolean('is_active').notNullable().defaultTo(true);
        t.bigInteger('created_at').notNullable();
        t.index(['from_region_id', 'is_active']);
      });

      await k.schema.createTable('saved_loads', (t) => {
        t.bigInteger('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        t.integer('load_id').unsigned().notNullable().references('id').inTable('loads').onDelete('CASCADE');
        t.bigInteger('created_at').notNullable();
        t.primary(['user_id', 'load_id']);
      });
    },
    async down(k) {
      for (const tbl of ['saved_loads', 'subscriptions', 'loads', 'users', 'regions', 'countries']) {
        await k.schema.dropTableIfExists(tbl);
      }
    },
  },

  '002_dictionaries': {
    async up(k) {
      // Admin to'ldiradigan ro'yxatlar: truck | cargo | payment | currency
      await k.schema.createTable('dict_items', (t) => {
        t.increments('id').primary();
        t.string('kind', 16).notNullable();
        t.string('name', 100).notNullable(); // ko'rinadigan nom (valyutada — belgi: $, so'm)
        t.string('code', 16); // valyuta kodi: USD, UZS...
        t.integer('sort').notNullable().defaultTo(0);
        t.boolean('is_active').notNullable().defaultTo(true);
        t.bigInteger('created_at').notNullable();
        t.index(['kind', 'is_active']);
      });

      // Umumiy sozlamalar (kalit -> qiymat)
      await k.schema.createTable('settings', (t) => {
        t.string('key', 64).primary();
        t.text('value');
      });

      const now = Date.now();
      const rows = (kind: string, names: string[]) => names.map((name, i) => ({ kind, name, sort: i, is_active: true, created_at: now }));
      await k('dict_items').insert([
        ...rows('truck', ['Tent', 'Ref', 'Izoterm', 'Bortli', 'Konteyner', 'Trall', 'Samosval', 'Gazel']),
        ...rows('cargo', ['Mosh', 'Paxta', 'Meva', 'Sabzavot', 'Un', 'Sement', 'Qurilish mollari', 'Mebel', 'Maishiy texnika']),
        ...rows('payment', ['Naqd', 'Perechisleniye', 'Qisman oldindan', 'Kartaga']),
        ...[
          ['USD', '$'],
          ['UZS', 'so‘m'],
          ['RUB', '₽'],
          ['KZT', '₸'],
        ].map(([code, name], i) => ({ kind: 'currency', code, name, sort: i, is_active: true, created_at: now })),
      ]);
    },
    async down(k) {
      await k.schema.dropTableIfExists('settings');
      await k.schema.dropTableIfExists('dict_items');
    },
  },

  '003_events': {
    async up(k) {
      // Analitika uchun hodisalar: view | call | tg | save | subscribe | open
      await k.schema.createTable('events', (t) => {
        t.increments('id').primary();
        t.string('type', 16).notNullable();
        t.integer('load_id').unsigned();
        t.bigInteger('user_id');
        t.string('source', 8).notNullable().defaultTo('app'); // app | bot
        t.bigInteger('created_at').notNullable();
        t.index(['created_at']);
        t.index(['type', 'created_at']);
        t.index(['load_id']);
      });
      // Yuk yopilgan vaqt (statistika uchun aniq)
      await k.schema.alterTable('loads', (t) => {
        t.bigInteger('closed_at');
      });
    },
    async down(k) {
      await k.schema.dropTableIfExists('events');
      await k.schema.alterTable('loads', (t) => t.dropColumn('closed_at'));
    },
  },
};

export const migrationSource: Knex.MigrationSource<string> = {
  getMigrations: async () => Object.keys(migrations).sort(),
  getMigrationName: (name) => name,
  getMigration: async (name) => migrations[name],
};
