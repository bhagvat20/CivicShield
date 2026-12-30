import { connectDB, disconnectDB } from '../config/db';
import { seedDatabase } from './seedData';

async function main() {
  try {
    await connectDB();
    await seedDatabase({ force: true });
    console.log('[Seed CLI] Done.');
  } catch (err) {
    console.error('[Seed CLI] Failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

main();
