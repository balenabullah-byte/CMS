import knexLib from 'knex';
import './environment.js';

export function resolveDbConfig() {
  const production = process.env.NODE_ENV === 'production';
  const urlString = !process.env.DB_HOST && !process.env.MYSQLHOST ? (process.env.MYSQL_URL || process.env.DATABASE_URL) : '';
  let parsed;
  if (urlString) {
    try { parsed = new URL(urlString); } catch {}
  }
  const host = process.env.DB_HOST || process.env.MYSQLHOST || parsed?.hostname || (production ? undefined : '127.0.0.1');
  const port = Number(process.env.DB_PORT || process.env.MYSQLPORT || parsed?.port || 3306);
  const user = process.env.DB_USER || process.env.MYSQLUSER || (parsed?.username ? decodeURIComponent(parsed.username) : undefined);
  const password = process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? (parsed?.password ? decodeURIComponent(parsed.password) : undefined);
  const database = process.env.DB_NAME || process.env.MYSQLDATABASE || (parsed?.pathname ? parsed.pathname.slice(1) : undefined) || (production ? undefined : 'cms_maintenance');
  const ssl = process.env.DB_SSL === 'true' ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined;
  return {
    host, port, user, password, database,
    supportBigNumbers: true,
    connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT_MS || 5000),
    ...(ssl && { ssl }),
  };
}

const knex = knexLib({
  client: 'mysql2',
  connection: resolveDbConfig(),
  pool: { min: 0, max: Math.min(32, Math.max(2, Number(process.env.DB_POOL_MAX) || 10)) },
  acquireConnectionTimeout: Number(process.env.DB_ACQUIRE_TIMEOUT_MS || 10000),
});
export default knex;
