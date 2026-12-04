import { db, migrate } from './knex.js';
import { seedIfEmpty } from './seed.js';

const cmd = process.argv[2];

try {
  await migrate();
  if (cmd === 'seed') await seedIfEmpty();
  console.log('Tayyor');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
