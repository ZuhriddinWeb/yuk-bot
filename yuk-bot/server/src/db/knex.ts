import fs from 'node:fs';
import path from 'node:path';
import knexFactory, { type Knex } from 'knex';
import { config, dbEnvReport } from '../config.js';
import { migrationSource } from './migrations.js';

function buildConfig(): Knex.Config {
  if (config.db.client === 'mysql') {
    if (!config.db.url) throw new Error(`DB_CLIENT=mysql, lekin baza manzili topilmadi. Holat: ${dbEnvReport()}`);
    return {
      client: 'mysql2',
      connection: config.db.url,
      pool: { min: 0, max: 10 },
      migrations: { migrationSource },
    };
  }
  const file = path.resolve(config.db.sqliteFile);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return {
    client: 'better-sqlite3',
    connection: { filename: file },
    useNullAsDefault: true,
    migrations: { migrationSource },
    pool: {
      afterCreate: (conn: any, done: (err: Error | null, conn: any) => void) => {
        conn.pragma('foreign_keys = ON');
        conn.pragma('journal_mode = WAL');
        done(null, conn);
      },
    },
  };
}

export const db = knexFactory(buildConfig());

export async function migrate() {
  const [batch, list] = await db.migrate.latest();
  if (list.length) console.log(`Migratsiya (batch ${batch}):`, list.join(', '));
}
