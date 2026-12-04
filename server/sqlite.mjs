import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const migrationDir = new URL("../drizzle/", import.meta.url);

export function openDatabase(filename) {
  if (filename !== ":memory:") mkdirSync(dirname(filename), { recursive: true });
  const database = new DatabaseSync(filename);
  database.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  database.exec("CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)");
  for (const name of readdirSync(migrationDir).filter(name => name.endsWith(".sql")).sort()) {
    if (database.prepare("SELECT 1 FROM local_migrations WHERE name = ?").get(name)) continue;
    database.exec("BEGIN IMMEDIATE");
    try {
      database.exec(readFileSync(new URL(name, migrationDir), "utf8"));
      database.prepare("INSERT INTO local_migrations (name) VALUES (?)").run(name);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  const statement = (sql, values = []) => ({
    bind: (...params) => statement(sql, params),
    first: async () => database.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: database.prepare(sql).all(...values) }),
    run: async () => write(database.prepare(sql), values),
    executeBatch: () => {
      const query = database.prepare(sql);
      return query.columns().length ? { results: query.all(...values) } : write(query, values);
    },
  });

  return {
    prepare: statement,
    async batch(statements) {
      database.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map(query => query.executeBatch());
        database.exec("COMMIT");
        return results;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
    close: () => database.close(),
  };
}

function write(query, values) {
  const result = query.run(...values);
  return {
    success: true,
    results: [],
    meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) },
  };
}

export const defaultDatabase = fileURLToPath(new URL("../.data/campus.sqlite", import.meta.url));
