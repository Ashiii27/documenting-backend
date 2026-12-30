// Runs once before the tests with the database.
import { execFileSync } from 'node:child_process';

export function setup() {
  // The tests delete everything. So make sure that it's the right database
  const database = new URL(process.env.DATABASE_URL ?? '').pathname.slice(1);
  if (!database.endsWith('_test')) throw new Error(`the tests would empty "${database}". Its name has to end in _test`);
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: ['ignore', 'ignore', 'inherit'] }); // the same way as in production
}
