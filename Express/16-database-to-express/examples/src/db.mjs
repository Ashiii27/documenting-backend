import pg from 'pg';

pg.types.setTypeParser(pg.types.builtins.DATE, (text) => text); // a date without a time stays '2027-01-13'

export const createPool = (connectionString = process.env.DATABASE_URL ?? 'postgres://postgres:learn@127.0.0.1:5442/library') =>
  new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 5000 });

// Everything in `work` happens, or nothing of it.
export async function inTransaction(pool, work) {
  const client = await pool.connect();
  let broken;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch((e) => { broken = e; });
    throw err;
  } finally {
    client.release(broken); // a broken connection is thrown away instead of being reused
  }
}
