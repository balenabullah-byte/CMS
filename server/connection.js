import knexLib from 'knex';
import './environment.js';
const knex = knexLib({
  client: 'mysql2',
  connection: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'cms_maintenance',
    supportBigNumbers: true,
  },
  pool: { min: 0, max: Math.min(32,Math.max(2,Number(process.env.DB_POOL_MAX)||10)) },
});
export default knex;
