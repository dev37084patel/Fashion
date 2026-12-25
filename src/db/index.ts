import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  // eslint-disable-next-line no-var
  var _postgresPool: Pool | undefined;
}

export const isDbConfigured = Boolean(
  process.env['SQL_HOST']?.trim() && process.env['SQL_DB_NAME']?.trim(),
);

export const createPool = () => {
  if (!isDbConfigured) {
    return null;
  }
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

if (!pool) {
  console.warn(
    'Database environment variables (SQL_HOST, SQL_DB_NAME) are not set — using in-memory catalog fallback.',
  );
}

const createMockDb = () => {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d: { data?: unknown }) => d?.data ?? {},
    update: async (d: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
  };
  return new Proxy(
    {},
    {
      get: (_target, prop) =>
        prop === 'query'
          ? new Proxy({}, { get: () => noOp })
          : () => {
              throw new Error('PostgreSQL database is not configured.');
            },
    },
  ) as ReturnType<typeof drizzle<typeof schema>>;
};

export const db = pool ? drizzle(pool, { schema }) : createMockDb();
