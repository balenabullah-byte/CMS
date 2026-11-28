import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import mysql from 'mysql2/promise';
import { resolveDbConfig } from '../connection.js';

export function adaptForMySql(sql) {
  return sql
    .replace(
      /CREATE\s+TRIGGER\s+IF\s+NOT\s+EXISTS\s+(`?\w+`?)/gi,
      'DROP TRIGGER IF EXISTS $1;\nCREATE TRIGGER $1'
    )
    .replace(/\bPERSISTENT\b/g, 'STORED')
    .replace(/\b(ADD\s+(?:COLUMN|INDEX|KEY|UNIQUE\s+KEY|FOREIGN\s+KEY|CONSTRAINT))\s+IF\s+NOT\s+EXISTS\b/gi, '$1');
}

export function splitStatements(schema) {
  const out = [];
  let delimiter = ';';
  let statement = '';
  for (const line of schema.split(/\r?\n/)) {
    if (line.startsWith('DELIMITER ')) {
      delimiter = line.slice(10).trim();
      continue;
    }
    statement += line + '\n';
    if (statement.trimEnd().endsWith(delimiter)) {
      const body = statement.trimEnd().slice(0, -delimiter.length).trim();
      if (body) out.push(body);
      statement = '';
    }
  }
  if (statement.trim()) throw new Error('Unterminated SQL statement in schema.sql');
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = resolveDbConfig();
  if (!config.host || !config.user || !config.database) {
    console.error('Database configuration missing. Set MYSQL_URL / MYSQL* or DB_* variables.');
    process.exit(1);
  }

  const connection = await mysql.createConnection(config);
  try {
    const [[meta]] = await connection.query('SELECT DATABASE() AS db, VERSION() AS version');
    const [tables] = await connection.query('SHOW FULL TABLES');
    const names = tables.map((row) => Object.values(row)[0]);

    if (names.length >= 24 && names.includes('preventive_maintenance_plans') && names.includes('maintenance_requests')) {
      console.log(`Database "${meta.db}" (${meta.version}) already has ${names.length} objects. Nothing changed.`);
    } else if (names.length > 0) {
      console.error(`Database "${meta.db}" has ${names.length} existing tables. Apply missing migrations manually instead of importing schema.sql.`);
      process.exitCode = 1;
    } else {
      const isMaria = /mariadb/i.test(meta.version);
      const raw = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
      const sql = isMaria ? raw : adaptForMySql(raw);
      for (const stmt of splitStatements(sql)) {
        if (!isMaria && /;\nCREATE\s+TRIGGER\b/i.test(stmt)) {
          for (const sub of stmt.split(';\n')) {
            if (sub.trim()) await connection.query(sub);
          }
        } else {
          await connection.query(stmt);
        }
      }
      const [after] = await connection.query('SHOW FULL TABLES');
      const [triggers] = await connection.query('SHOW TRIGGERS');
      console.log(`Database "${meta.db}" (${meta.version}) initialized: ${after.length} tables/views, ${triggers.length} triggers.`);
    }
  } finally {
    await connection.end();
  }
}
